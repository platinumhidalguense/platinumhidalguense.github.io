// Clasificación y extracción con procedencia para documentos de Drive (17/12/2026).
// - El contenido manda: el nombre y la ruta sólo aportan señales débiles y nunca bastan para clasificar.
// - Lectores existentes: CFDI de nómina con PLATINUM_RESPALDO_RECIBO.extraerXML (módulo 44) y recibos PDF con
//   PLATINUM_CAMPOS_RECIBO.leer (módulo 68: regiones con página y coordenadas), o .parsear (módulo 44) sin líneas.
// - Cada campo lleva archivo+versión (los añade el servidor), página/sección, fragmento, método, lector, confianza y validación.
// - Escaneos e imágenes quedan «REQUIERE_VLM»: la lectura visual (y Gemini como último recurso) es un paso autorizado aparte.
// - Los formatos conocidos por su estructura (NOI, SAT, BBVA, SUA, IDSE, SIROC, pólizas, FONACOT…) están en formatos.js y se
//   prueban antes que las reglas por palabra clave (22/12/2026).
// Sin red ni escrituras: funciones puras sobre los bytes que entrega el servidor.
import {crearFormatos,IMPRESO} from './formatos.js';

export const VERSION='drive-clasificador-2026-12-22';
export const CATEGORIAS=['CFDI_NOMINA_XML','RECIBO_NOMINA_PDF','NOMINA_REPORTE','COMPROBANTE_BANCARIO_INDIVIDUAL','COMPROBANTE_BANCARIO_GLOBAL','CHEQUE_EVIDENCIA',
 'SUA_ARCHIVO','CEDULA_CUOTAS_IMSS','PAGO_CUOTAS','INFONAVIT_AVISO','FONACOT_CEDULA','ACUSE_IDSE','INCAPACIDAD_ST','CONTRATO_LABORAL','IDENTIFICACION_PERSONAL',
 'FINIQUITO_DOCUMENTO','ACTA_ADMINISTRATIVA','CONTRATO_OBRA_REPSE','FACTURA_CFDI','ADMIN_OBRA_OTRO',
 'CFDI_RELACION','POLIZA_CONTABLE','BALANZA_COMPROBACION','PAGO_REFERENCIADO','SIROC_OBRA','CUMPLIMIENTO_FISCAL','PENDIENTE_CLASIFICACION'];
const N=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/\s+/g,' ');
const RFC_PERSONA=/\b([A-ZÑ&]{4}\d{6}[A-Z0-9]{3})\b/;
const CURP=/\b([A-Z][AEIOUX][A-Z]{2}\d{6}[HM][A-Z]{5}[A-Z0-9]\d)\b/;
const NSS=/\b(\d{11})\b/;
const RP=/\b([A-Z]\d{2}[- ]?\d{5}[- ]?\d{2}[- ]?\d)\b/;
const UUID=/\b([A-F0-9]{8}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{12})\b/;
const IMPORTE=/\$?\s*([0-9]{1,3}(?:,[0-9]{3})*\.[0-9]{2})(?![0-9])/;
const MESES={ENERO:1,FEBRERO:2,MARZO:3,ABRIL:4,MAYO:5,JUNIO:6,JULIO:7,AGOSTO:8,SEPTIEMBRE:9,SETIEMBRE:9,OCTUBRE:10,NOVIEMBRE:11,DICIEMBRE:12};

// Dígito verificador del NSS (Luhn) y forma de RFC/CURP.
export function nssValido(n){n=String(n||'');if(!/^\d{11}$/.test(n))return false;let s=0;for(let i=0;i<10;i++){let d=+n[i];if(i%2===1){d*=2;if(d>9)d-=9;}s+=d;}return (10-s%10)%10===+n[10];}
const valida={rfc:v=>RFC_PERSONA.test(v),curp:v=>CURP.test(v),nss:nssValido,registro_patronal:v=>/^[A-Z]\d{10}$/.test(v),cfdi_uuid:v=>UUID.test(String(v).toUpperCase())};

function fragmento(texto,i,largo){const a=Math.max(0,i-60),b=Math.min(texto.length,i+largo+60);return texto.slice(a,b).replace(/\s+/g,' ').trim().slice(0,240);}
function campo(nombre,valor,{pagina=null,seccion=null,frag=null,metodo,lector,confianza=0.8,coordenadas=null}={}){
 const base=nombre.replace(/\[\d+\]$/,'');
 const ok=valida[base]?valida[base](String(valor)):true;
 return {campo:nombre,valor,pagina,seccion,fragmento:frag,coordenadas,metodo,lector,confianza:ok?confianza:Math.min(confianza,0.4),
  validacion:valida[base]?(ok?'VALIDADO':'SIN_VALIDAR'):'NO_APLICA',validacion_detalle:valida[base]&&!ok?'Formato o dígito verificador no válido':null};
}
// Busca un patrón en las páginas (texto normalizado) y devuelve el campo con su página y fragmento.
function buscar(paginas,re,nombre,{grupo=1,transformar=x=>x,metodo='PDF_TEXTO',lector=VERSION,confianza=0.8}={}){
 for(const p of paginas){const t=N(p.texto),m=re.exec(t);if(m&&m[grupo]!=null){const v=transformar(m[grupo]);if(v==null||v==='')continue;
  return campo(nombre,v,{pagina:p.numero,seccion:'texto',frag:fragmento(t,m.index,m[0].length),metodo,lector,confianza});}}
 return null;
}
function buscarTodos(paginas,re,nombre,{max=200,metodo='PDF_TEXTO',transformar=x=>x}={}){
 const out=[],vistos=new Set();
 for(const p of paginas){const t=N(p.texto),g=new RegExp(re.source,'g');let m;
  while((m=g.exec(t))&&out.length<max){const v=transformar(m[1]);if(!v||vistos.has(v))continue;vistos.add(v);
   out.push(campo(`${nombre}[${out.length}]`,v,{pagina:p.numero,seccion:'texto',frag:fragmento(t,m.index,m[0].length),metodo,lector:VERSION,confianza:0.75}));}}
 return out;
}
const rpNorm=v=>String(v).replace(/[^A-Z0-9]/g,'');
const importe=v=>Number(String(v).replace(/,/g,''));
function periodoMes(paginas){
 for(const p of paginas){const t=N(p.texto);
  let m=/PERIODO(?: DE PAGO)?\s*:?\s*(\d{1,2})\s*[\/-]\s*(20\d{2})/.exec(t);
  if(!m){const k=new RegExp('\\b('+Object.keys(MESES).join('|')+')\\s+(?:DE\\s+)?(20\\d{2})\\b').exec(t);if(k)m=[k[0],String(MESES[k[1]]),k[2]];}
  if(m){const mes=+m[1],anio=+m[2];if(mes>=1&&mes<=12){const fin=new Date(Date.UTC(anio,mes,0)).getUTCDate();
   const f=(d)=>`${anio}-${String(mes).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
   return [campo('periodo_inicio',f(1),{pagina:p.numero,seccion:'texto',frag:fragmento(t,t.indexOf(m[0]),m[0].length),metodo:'PDF_TEXTO',lector:VERSION,confianza:0.8}),
    campo('periodo_fin',f(fin),{pagina:p.numero,seccion:'texto',frag:fragmento(t,t.indexOf(m[0]),m[0].length),metodo:'PDF_TEXTO',lector:VERSION,confianza:0.8})];}}}
 return [];
}

// Reglas por contenido de texto (PDF con capa de texto, Docs exportado, Word).
const REGLAS_TEXTO=[
 {categoria:'SUA_ARCHIVO',re:/SISTEMA UNICO DE AUTODETERMINACION|RESUMEN DE LIQUIDACION/,patronal:true},
 {categoria:'CEDULA_CUOTAS_IMSS',re:/CEDULA DE DETERMINACION DE CUOTAS|EMISION (MENSUAL|BIMESTRAL) ANTICIPADA/,patronal:true},
 {categoria:'PAGO_CUOTAS',re:/LINEA DE CAPTURA|SIPARE/,y:/IMSS|INFONAVIT|CUOTAS|SEGURO SOCIAL/,patronal:true},
 {categoria:'INFONAVIT_AVISO',re:/AVISO PARA RETENCION DE DESCUENTOS|AVISO DE SUSPENSION DE DESCUENTOS|MODIFICACION DE DESCUENTOS/,y:/INFONAVIT/},
 {categoria:'FONACOT_CEDULA',re:/FONACOT/,y:/CEDULA|PAGO|CREDITO|RETENCION/,patronal:true},
 {categoria:'ACUSE_IDSE',re:/\bIDSE\b|MOVIMIENTOS AFILIATORIOS/,y:/ACUSE|LOTE|IMSS/,patronal:true},
 {categoria:'INCAPACIDAD_ST',re:/CERTIFICADO DE INCAPACIDAD|\bST-?7\b|\bST-?2\b|AVISO DE ATENCION MEDICA/},
 {categoria:'CONTRATO_LABORAL',re:/CONTRATO INDIVIDUAL DE TRABAJO/},
 {categoria:'FINIQUITO_DOCUMENTO',re:/\bFINIQUITO\b|RENUNCIA VOLUNTARIA|CONVENIO DE TERMINACION/},
 {categoria:'ACTA_ADMINISTRATIVA',re:/ACTA ADMINISTRATIVA|NOM-035/},
 {categoria:'IDENTIFICACION_PERSONAL',re:/INSTITUTO NACIONAL ELECTORAL|CLAVE UNICA DE REGISTRO DE POBLACION|CONSTANCIA DE SITUACION FISCAL|ACTA DE NACIMIENTO|COMPROBANTE DE DOMICILIO/},
 {categoria:'CHEQUE_EVIDENCIA',re:/POLIZA DE CHEQUE|PAGUESE (POR ESTE CHEQUE )?A LA ORDEN DE/},
 {categoria:'CONTRATO_OBRA_REPSE',re:/\bREPSE\b|\bSIROC\b|CONTRATO DE OBRA|SERVICIOS ESPECIALIZADOS/,y:/CLAUSULA|CONTRATANTE|CONTRATISTA|OBJETO DEL CONTRATO|AVISO DE REGISTRO|SECRETARIA DEL TRABAJO|\bSTPS\b|REGISTRO PATRONAL|FOLIO/},
 {categoria:'ADMIN_OBRA_OTRO',re:/CATALOGO DE CONCEPTOS|BITACORA DE OBRA|ESTIMACION NO|PRESUPUESTO DE OBRA|PLANO ARQUITECTONICO/},
];
// Banca: la clave de rastreo cuenta sólo si trae al menos un dígito (evita tomar el encabezado de una tabla como clave).
const CLAVE_RASTREO=/CLAVE DE RASTREO\s*:?\s*(?=[A-Z0-9]*\d)([A-Z0-9]{6,30})/;
const BANCO_DEBIL=/COMPROBANTE DE (OPERACION|TRANSFERENCIA)|TRANSFERENCIA INTERBANCARIA|\bSPEI\b|CLAVE DE RASTREO/;
const DISPERSION=/\bDISPERSION\b|PAGO MASIVO|RELACION DE PAGOS|NUMERO DE OPERACIONES|TOTAL DE OPERACIONES/;
// CFDI impreso: nómina sólo con marcas propias; factura (ingreso, egreso o pago) con sus campos fiscales y sin marcas de nómina.
const MARCA_NOMINA=/RECIBO DE NOMINA|NOMINA ?12|PERCEPCIONES|DEDUCCIONES|DIAS PAGADOS|TIPO DE NOMINA|\bCN01\b/;
const MARCA_FACTURA=/USO (DEL )?CFDI|FORMA DE PAGO|METODO DE PAGO|TIPO DE COMPROBANTE|RECIBO ELECTRONICO DE PAGO|COMPLEMENTO DE PAGO|RECIBO DE HONORARIOS/;
const valores=(texto,re,ok=()=>true)=>{const g=new RegExp(re.source,'g'),out=new Set();let m;while((m=g.exec(texto)))if(ok(m[1]))out.add(m[1]);return out;};
// Lectura parcial (límite de páginas o de filas): los conteos y totales no representan el archivo completo.
// (los totales impresos por el propio documento en sus últimas páginas sí representan al archivo completo).
const AGREGADOS=new Set(['personas','operaciones','total_neto','uuids']);
function marcarParcial(r,motivo){
 if(!motivo||!r)return r;
 for(const c of r.campos||[])if(AGREGADOS.has(c.campo)&&!c[IMPRESO]){c.validacion='SIN_VALIDAR';c.validacion_detalle=motivo;c.confianza=Math.min(c.confianza,0.4);}
 r.motivo=(r.motivo?r.motivo+' · '+motivo:motivo).slice(0,280);r.clasificacion.senales.push(motivo);
 return r;
}

function porNombre(meta){
 const t=N((meta.ruta||'')+' '+(meta.nombre||''));
 const pistas=[[/\bCHEQUES?\b/,'CHEQUE_EVIDENCIA'],[/RECIBO|CFDI|NOMINA/,'RECIBO_NOMINA_PDF'],[/\bSUA\b/,'SUA_ARCHIVO'],[/\bCEDULA|(?<![A-Z0-9])(EMA|EBA)(?![A-Z0-9])/,'CEDULA_CUOTAS_IMSS'],[/SIPARE|PAGO IMSS/,'PAGO_CUOTAS'],
  [/IDSE|ACUSE/,'ACUSE_IDSE'],[/FONACOT/,'FONACOT_CEDULA'],[/INFONAVIT/,'INFONAVIT_AVISO'],[/COMPROBANTE|SPEI|TRANSFER/,'COMPROBANTE_BANCARIO_INDIVIDUAL'],
  [/CONTRATO/,'CONTRATO_LABORAL'],[/FINIQUITO/,'FINIQUITO_DOCUMENTO'],[/\bINE\b|CURP|ACTA DE NAC/,'IDENTIFICACION_PERSONAL']];
 const p=pistas.find(([re])=>re.test(t));return p?p[1]:null;
}
const resultado=(categoria,confianza,senales,campos,{lectura='LEIDO',motivo=null,sugerencia=null,metodo}={})=>({lectura,categoria,motivo,
 clasificacion:{confianza,senales,metodo,version:VERSION,...(sugerencia?{sugerencia}:{})},campos});

const formatos=crearFormatos({campo,resultado,VERSION});
// Topes de lectura de un paquete ZIP completo (no por pieza): páginas de PDF y milisegundos de procesador.
const MAX_PAGINAS=40,PAQUETE_MS=600;
const medir=()=>globalThis.performance?.now?.()??Date.now();

export function crearClasificador({lector,contexto=null,DOMParser,leerPdf,leerHoja,leerDocx,leerZip=null}){
 if(!lector?.extraerXML||!lector?.parsear)throw new Error('Falta el lector de recibos de PLATINUM');
 function xml(meta,texto){
  if(/<!DOCTYPE|<!ENTITY/i.test(texto))return resultado('PENDIENTE_CLASIFICACION',0,['XML con entidades: no se procesa'],[],{lectura:'NO_LEIBLE',motivo:'XML con DOCTYPE/ENTITY no permitido',metodo:'XML_CFDI'});
  const nomina=texto.includes('http://www.sat.gob.mx/nomina12')&&/TipoDeComprobante\s*=\s*"N"/.test(texto);
  const cfdi=/http:\/\/www\.sat\.gob\.mx\/cfd\/[34]/.test(texto)&&/<([a-z0-9]+:)?Comprobante\b/i.test(texto);
  if(nomina){
   let d;try{d=lector.extraerXML(texto,DOMParser);}
   catch(e){return resultado('CFDI_NOMINA_XML',0.9,['Espacio de nombres nomina12','TipoDeComprobante N'],[],{lectura:'NO_LEIBLE',motivo:String(e.message||e).slice(0,280),metodo:'XML_CFDI'});}
   const L='PLATINUM_RESPALDO_RECIBO.extraerXML',m='XML_CFDI';
   const S={cfdi_uuid:'tfd:TimbreFiscalDigital/@UUID',rfc:'cfdi:Receptor/@Rfc',curp:'nomina12:Receptor/@Curp',nss:'nomina12:Receptor/@NumSeguridadSocial',
    rfc_emisor:'cfdi:Emisor/@Rfc',neto:'cfdi:Comprobante/@Total',percepciones:'nomina12:Nomina/@TotalPercepciones',deducciones:'nomina12:Nomina/@TotalDeducciones',
    otros_pagos:'nomina12:Nomina/@TotalOtrosPagos',periodo_inicio:'nomina12:Nomina/@FechaInicialPago',periodo_fin:'nomina12:Nomina/@FechaFinalPago',
    fecha_pago:'nomina12:Nomina/@FechaPago',tipo_nomina:'nomina12:Nomina/@TipoNomina'};
   const campos=Object.entries(S).filter(([k])=>d[k]!=null&&d[k]!=='').map(([k,sec])=>campo(k,d[k],{seccion:sec,frag:k==='neto'?d.evidencia_neto:null,metodo:m,lector:L,confianza:1}));
   if(d.concepto?.tipo)campos.push(campo('concepto',d.concepto.tipo,{seccion:'nomina12:Percepciones',metodo:m,lector:L,confianza:0.95}));
   const rp=/<([a-z0-9]+:)?Emisor\b[^>]*\bRegistroPatronal\s*=\s*"([^"]+)"/i.exec(texto.slice(texto.indexOf('nomina12')));
   if(rp)campos.push(campo('registro_patronal',rpNorm(rp[2].toUpperCase()),{seccion:'nomina12:Emisor/@RegistroPatronal',metodo:m,lector:VERSION,confianza:1}));
   return resultado('CFDI_NOMINA_XML',1,['Espacio de nombres nomina12','TipoDeComprobante N',d.cfdi_uuid?'TimbreFiscalDigital':'Sin timbre (neto 0)'],campos,{metodo:m});
  }
  if(cfdi){
   const tipo=/TipoDeComprobante\s*=\s*"([IEPT])"/.exec(texto)?.[1];
   const at=(nodo,a)=>new RegExp('<([a-z0-9]+:)?'+nodo+'\\b[^>]*\\b'+a+'\\s*=\\s*"([^"]+)"','i').exec(texto)?.[2]||null;
   const campos=[];const add=(k,v,sec)=>{if(v)campos.push(campo(k,v,{seccion:sec,metodo:'XML_CFDI',lector:VERSION,confianza:1}));};
   add('cfdi_uuid',at('TimbreFiscalDigital','UUID')?.toUpperCase(),'tfd:TimbreFiscalDigital/@UUID');add('rfc_emisor',at('Emisor','Rfc')?.toUpperCase(),'cfdi:Emisor/@Rfc');add('rfc_receptor',at('Receptor','Rfc')?.toUpperCase(),'cfdi:Receptor/@Rfc');
   const tot=at('Comprobante','Total');if(tot&&/^\d+(\.\d+)?$/.test(tot))add('importe_total',Number(tot),'cfdi:Comprobante/@Total');
   add('fecha',at('Comprobante','Fecha')?.slice(0,10),'cfdi:Comprobante/@Fecha');
   return resultado('FACTURA_CFDI',0.95,['CFDI '+(tipo||'?')],campos,{metodo:'XML_CFDI'});
  }
  return resultado('PENDIENTE_CLASIFICACION',0,['XML sin estructura CFDI'],[],{metodo:'XML_CFDI',sugerencia:porNombre(meta)});
 }
 function recibo(paginas,metodo){
  const conLineas=contexto&&paginas.every(p=>Array.isArray(p.lineas));
  const r=conLineas?contexto.leer(paginas.map(p=>({pagina:p.numero,texto:p.texto,lineas:p.lineas})),lector):lector.parsear(paginas.map(p=>p.texto).join('\n'));
  const L=conLineas?'PLATINUM_CAMPOS_RECIBO.leer':'PLATINUM_RESPALDO_RECIBO.parsear',d=r?.datos||{},errores=(r?.errores||[]).filter(e=>e!=='PDF_COMBINADO');
  if(r?.errores?.includes('PDF_COMBINADO')||d.recibos>1){
   const n=r?.bloques?.length||d.recibos;
   return resultado('NOMINA_REPORTE',0.85,['Varios recibos timbrados en un archivo'],[campo('personas',n,{metodo,lector:L,confianza:0.9})],{metodo});
  }
  if(!d.cfdi_uuid&&d.neto==null)return null;
  const pruebas=r?.pruebas||{},pg=v=>paginas.find(p=>N(p.texto).includes(N(v)))?.numero||1;
  const region=k=>{const x=pruebas[k]?.[0];return x?{pagina:x.pagina,x:Math.round(x.x*100)/100,y:Math.round(x.y*100)/100,ancho:Math.round((x.ancho||0)*100)/100,alto:Math.round((x.alto||0)*100)/100}:null;};
  const frag=k=>{const x=pruebas[k]?.[0];return x?String(x.texto_original||x.texto||'').replace(/\s+/g,' ').slice(0,240):null;};
  const campos=[],add=(k,v,{seccion,prueba=k,confianza=0.9,f=null}={})=>{if(v==null||v==='')return;const c=region(prueba);
   campos.push(campo(k,v,{pagina:c?.pagina??pg(String(v).slice(0,20)),seccion,frag:frag(prueba)||f,coordenadas:c,metodo,lector:L,confianza:c?confianza:confianza-0.05}));};
  add('cfdi_uuid',d.cfdi_uuid,{seccion:'Folio fiscal',confianza:0.95,f:String(d.evidencia_timbrado||'').slice(0,120)});
  add('neto',d.neto,{seccion:'Neto pagado',f:String(d.evidencia_neto||'').slice(0,240)});
  add('periodo_inicio',d.periodo_inicio,{seccion:'Periodo',prueba:'periodo',confianza:0.85});
  add('periodo_fin',d.periodo_fin,{seccion:'Periodo',prueba:'periodo',confianza:0.85});
  if(d.concepto?.tipo)add('concepto',d.concepto.tipo,{seccion:'Percepciones',prueba:'-',confianza:0.85});
  add('rfc_emisor',d.rfc_emisor,{seccion:'Emisor',confianza:0.85});
  let {rfc,curp,nss}=d;
  if(!conLineas){const ids=(d.identificadores||[]).filter(x=>x!==d.rfc_emisor);
   rfc=ids.find(x=>RFC_PERSONA.test(x)&&x.length===13);curp=ids.find(x=>CURP.test(x));nss=ids.find(x=>/^\d{11}$/.test(x));}
  add('rfc',rfc,{seccion:'Receptor',confianza:0.85});add('curp',curp,{seccion:'Receptor',confianza:0.85});add('nss',nss,{seccion:'Receptor',confianza:0.85});
  if(errores.length){
   // Contradicciones del propio recibo: nada se usa para vincular; queda para cotejo visual autorizado.
   for(const c of campos){c.validacion='DISCREPANCIA';c.confianza=Math.min(c.confianza,0.4);c.validacion_detalle=errores.join('; ').slice(0,280);}
   return resultado('RECIBO_NOMINA_PDF',0.7,['Folio fiscal con sello digital del SAT','El lector encontró contradicciones'],campos,
    {lectura:'REQUIERE_VLM',motivo:('Requiere cotejo del original: '+errores.join('; ')).slice(0,280),metodo});
  }
  return resultado('RECIBO_NOMINA_PDF',0.95,['Folio fiscal con sello digital del SAT','Neto del recibo'],campos,{metodo});
 }
 function factura(paginas,metodo,todo){
  const campos=[],add=c=>{if(c)campos.push(c);};
  add(buscar(paginas,UUID,'cfdi_uuid',{metodo,confianza:0.9}));
  // Con líneas del PDF se busca en el orden de lectura (el texto de la página puede traer las etiquetas separadas de sus valores).
  const pl=paginas.map(p=>Array.isArray(p.lineas)&&p.lineas.length?{numero:p.numero,texto:p.lineas.map(l=>l.texto).join(' ')}:p),R='([A-ZÑ&]{3,4}\\d{6}[A-Z0-9]{3})\\b';
  const emisor=buscar(pl,new RegExp('RFC (?:DEL )?EMISOR\\s*:?\\s*'+R),'rfc_emisor',{metodo})||buscar(pl,new RegExp('\\bEMISOR\\b.{0,220}?\\bR\\.?F\\.?C\\.?\\s*:?\\s*'+R),'rfc_emisor',{metodo,confianza:0.75});
  const receptor=buscar(pl,new RegExp('RFC (?:DEL )?RECEPTOR\\s*:?\\s*'+R),'rfc_receptor',{metodo})||buscar(pl,new RegExp('\\bRECEPTOR\\b.{0,260}?\\bR\\.?F\\.?C\\.?\\s*:?\\s*'+R),'rfc_receptor',{metodo,confianza:0.75});
  // Emisor y receptor nunca son el mismo RFC: si la lectura los confunde, no se afirma ninguno.
  if(emisor&&receptor&&emisor.valor===receptor.valor){/* ambiguo */}else{add(emisor);add(receptor);}
  add(buscar(pl,/\bTOTAL\s*:?\s*\$?\s*([0-9]{1,3}(?:,[0-9]{3})+\.[0-9]{2}|[0-9]+\.[0-9]{2})(?![0-9])/,'importe_total',{transformar:importe,metodo,confianza:0.75}));
  add(buscar(pl,/\b(20\d{2}-\d{2}-\d{2})T\d{2}:\d{2}:\d{2}/,'fecha',{metodo,confianza:0.75}));
  const tipo=/RECIBO ELECTRONICO DE PAGO|COMPLEMENTO DE PAGO/.test(todo)?'P':/\bEGRESO\b|NOTA DE CREDITO/.test(todo)?'E':'I';
  return resultado('FACTURA_CFDI',0.85,['CFDI impreso con folio fiscal y sello del SAT','Sin marcas de nómina','CFDI '+tipo],campos,{metodo});
 }
 // Comprobante bancario: global o individual por valores DISTINTOS (claves de rastreo, personas), no por palabras repetidas.
 function banco(paginas,metodo,todo,senales,campos){
  const claves=valores(todo,CLAVE_RASTREO);
  const rfcs=valores(todo,RFC_PERSONA,v=>v.length===13),curps=valores(todo,CURP);
  const personas=Math.max(rfcs.size,curps.size),dispersion=DISPERSION.test(todo);
  if(claves.size>1||personas>1||dispersion){
   senales.push(claves.size>1?'Varias claves de rastreo':personas>1?'Varias personas en la operación':'Dispersión bancaria');
   if(claves.size>1)campos.push(campo('operaciones',claves.size,{metodo,lector:VERSION,confianza:0.8}));
   if(personas>1)campos.push(campo('personas',personas,{metodo,lector:VERSION,confianza:0.6}));
   const fe=buscar(paginas,/FECHA(?: DE (?:OPERACION|APLICACION))?\s*:?\s*(\d{2}[\/-]\d{2}[\/-]20\d{2})/,'fecha_operacion',{metodo,transformar:v=>{const [d,m,a]=v.split(/[\/-]/);return `${a}-${m}-${d}`;}});if(fe)campos.push(fe);
   return 'COMPROBANTE_BANCARIO_GLOBAL';
  }
  // Tabla de operaciones: encabezado «clave de rastreo» sin valores etiquetados y varios importes distintos.
  if(!claves.size&&/CLAVE DE RASTREO/.test(todo)&&valores(todo,IMPORTE).size>1){senales.push('Tabla de operaciones bancarias');return 'COMPROBANTE_BANCARIO_GLOBAL';}
  if(claves.size!==1)return null; // sin una clave de rastreo legible no se afirma que sea una operación individual
  senales.push('Una operación bancaria');
  const cr=buscar(paginas,CLAVE_RASTREO,'clave_rastreo',{metodo});if(cr)campos.push(cr);
  const im=buscar(paginas,new RegExp('(?:IMPORTE|MONTO|CANTIDAD)\\s*:?\\s*'+IMPORTE.source),'importe',{transformar:importe,metodo});if(im)campos.push(im);
  const cta=buscar(paginas,/CUENTA (?:DESTINO|BENEFICIARI[OA]|CLABE)\s*:?\s*[*X\d ]*?(\d{4})\b/,'cuenta_ult4',{metodo});if(cta)campos.push(cta);
  const fe=buscar(paginas,/FECHA(?: DE (?:OPERACION|APLICACION))?\s*:?\s*(\d{2}[\/-]\d{2}[\/-]20\d{2})/,'fecha_operacion',{metodo,transformar:v=>{const [d,m,a]=v.split(/[\/-]/);return `${a}-${m}-${d}`;}});if(fe)campos.push(fe);
  return 'COMPROBANTE_BANCARIO_INDIVIDUAL';
 }
 function texto(meta,paginas,metodo,parcial=null){return marcarParcial(textoCompleto(meta,paginas,metodo),parcial);}
 function textoCompleto(meta,paginas,metodo){
  const todo=N(paginas.map(p=>p.texto).join(' '));
  const senales=[],campos=[];
  // Formatos conocidos por su estructura: título propio más una segunda señal del contenido.
  const conocido=formatos.texto(paginas,metodo);if(conocido)return conocido;
  // CFDI impreso: recibo de nómina con los lectores existentes (módulo 68 con coordenadas; si no hay líneas, módulo 44),
  // o factura si trae los campos fiscales y ninguna marca de nómina.
  const timbrado=UUID.test(todo)&&/SELLO DIGITAL DEL SAT/.test(todo);
  if(timbrado&&MARCA_NOMINA.test(todo)){const r=recibo(paginas,metodo);if(r)return r;}
  else if(timbrado&&MARCA_FACTURA.test(todo))return factura(paginas,metodo,todo);
  else if(timbrado&&/\bNOMINA\b/.test(todo)){const r=recibo(paginas,metodo);if(r)return r;}
  // Orden de decisión: 1) lo que dice el título; 2) documentos patronales; 3) evidencia bancaria fuerte;
  // 4) una sola regla en el cuerpo; varias reglas incompatibles en el cuerpo quedan pendientes con sus candidatas.
  // Título: las primeras líneas reales de la primera página (líneas del PDF o párrafos del texto exportado).
  const p0=paginas[0]||{},lineas0=Array.isArray(p0.lineas)&&p0.lineas.length?p0.lineas.map(l=>l.texto):String(p0.texto||'').split(/\r?\n/);
  const primeras=lineas0.map(x=>N(String(x||'').trim())).filter(Boolean).slice(0,4);
  const aplica=(r,t)=>r.re.test(t)&&(!r.y||r.y.test(todo));
  // Se lee el encabezado línea por línea: decide la primera línea que coincide con alguna regla, y sólo si todas sus
  // coincidencias son de una misma categoría (un encabezado que mezcla categorías incompatibles no decide nada).
  let titulo=N(String(p0.texto||'')).slice(0,240),enTitulo=null;
  for(let k=1;k<=primeras.length;k++){
   const t=primeras.slice(0,k).join(' ').slice(0,240),del=REGLAS_TEXTO.filter(r=>aplica(r,t)).map(r=>({r,i:t.search(r.re)})).sort((x,y)=>x.i-y.i);
   if(!del.length)continue;
   titulo=t;enTitulo=new Set(del.map(x=>x.r.categoria)).size===1?del[0]:null;break;
  }
  const enCuerpo=REGLAS_TEXTO.filter(r=>aplica(r,todo));
  const bancoFuerte=CLAVE_RASTREO.test(todo)||(/\bSPEI\b/.test(todo)&&IMPORTE.test(todo))||(DISPERSION.test(todo)&&/CLABE|CUENTA|BENEFICIARIO/.test(todo));
  // Un comprobante bancario cuyo encabezado es bancario no se vuelve «finiquito» por su concepto.
  const posBanco=titulo.search(/COMPROBANTE DE (OPERACION|TRANSFERENCIA)|\bTRANSFERENCIA\b|\bSPEI\b|CLAVE DE RASTREO|\bDISPERSION\b/);
  const bancoPrimero=bancoFuerte&&posBanco>=0&&(!enTitulo||posBanco<enTitulo.i)&&!enCuerpo.some(r=>r.patronal);
  let regla=bancoPrimero?null:(enTitulo?.r||enCuerpo.find(r=>r.patronal)||null),cat=regla?.categoria||null;
  if(!cat&&bancoFuerte){
   cat=banco(paginas,metodo,todo,senales,campos);
   if(!cat){const sug='COMPROBANTE_BANCARIO_INDIVIDUAL';
    return resultado('PENDIENTE_CLASIFICACION',0,['Operación bancaria sin clave de rastreo legible'],[],{metodo,sugerencia:sug});}
  }
  if(!cat){
   const cats=[...new Set(enCuerpo.map(r=>r.categoria))];
   if(cats.length>1)return resultado('PENDIENTE_CLASIFICACION',0,['El contenido coincide con varias categorías: '+cats.join(', ')],[],{metodo,sugerencia:cats[0]});
   regla=enCuerpo[0]||null;cat=regla?.categoria||null;
  }
  if(!cat&&BANCO_DEBIL.test(todo)){
   cat=banco(paginas,metodo,todo,senales,campos);
   if(!cat)return resultado('PENDIENTE_CLASIFICACION',0,['Operación bancaria sin clave de rastreo legible'],[],{metodo,sugerencia:'COMPROBANTE_BANCARIO_INDIVIDUAL'});
  }
  if(!cat){
   const sug=porNombre(meta);
   return resultado('PENDIENTE_CLASIFICACION',0,sug?['Sólo el nombre o la ruta sugieren '+sug]:['Sin señales en el contenido'],[],{metodo,sugerencia:sug});
  }
  if(regla)senales.push('Contenido: '+regla.re.source.split('|')[0].replace(/\\b/g,''));
  if(regla?.patronal){
   const rp=buscar(paginas,/REGISTRO PATRONAL\s*:?\s*([A-Z]\d{2}[- ]?\d{5}[- ]?\d{2}[- ]?\d)/,'registro_patronal',{transformar:rpNorm,metodo})||buscar(paginas,RP,'registro_patronal',{transformar:rpNorm,metodo,confianza:0.6});
   if(rp)campos.push(rp);
   campos.push(...periodoMes(paginas));
   const tot=buscar(paginas,new RegExp('(?:TOTAL A PAGAR|TOTAL GENERAL|IMPORTE TOTAL|TOTAL)\\s*:?\\s*'+IMPORTE.source),'importe_total',{transformar:importe,metodo});if(tot)campos.push(tot);
   if(cat==='PAGO_CUOTAS'){const lc=buscar(paginas,/LINEA DE CAPTURA\s*:?\s*([A-Z0-9]{20,60})/,'linea_captura',{metodo});if(lc)campos.push(lc);}
   if(cat==='ACUSE_IDSE'){const lt=buscar(paginas,/LOTE\s*:?\s*(\d{4,20})/,'lote',{metodo});if(lt)campos.push(lt);campos.push(...buscarTodos(paginas,NSS,'nss',{metodo}).filter(x=>x.validacion==='VALIDADO'));}
   if(['SUA_ARCHIVO','CEDULA_CUOTAS_IMSS'].includes(cat)){const ns=buscarTodos(paginas,NSS,'nss',{metodo}).filter(x=>x.validacion==='VALIDADO');if(ns.length)campos.push(campo('personas',ns.length,{metodo,lector:VERSION,confianza:0.6}));}
  }else if(!['COMPROBANTE_BANCARIO_GLOBAL','ADMIN_OBRA_OTRO','CONTRATO_OBRA_REPSE','FACTURA_CFDI'].includes(cat)){
   // Documento de una persona: identificadores con su página y fragmento. Si el documento menciona más de un valor válido
   // de la misma clase (p. ej. la CURP del representante legal y la del trabajador), no se elige el primero: se guardan
   // todos como «curp[0]», «curp[1]»… y el vínculo queda como propuesta para que una persona autorizada elija la ficha.
   let varias=false;
   for(const [k,re] of [['curp',CURP],['rfc',RFC_PERSONA],['nss',NSS]]){
    const todos=buscarTodos(paginas,re,k,{metodo,max:20}).filter(c=>c.validacion==='VALIDADO');
    if(todos.length===1){const c=todos[0];c.campo=k;c.confianza=0.8;campos.push(c);}
    else if(todos.length>1){varias=true;campos.push(...todos);}
   }
   if(varias)senales.push('El documento menciona varias personas: el vínculo requiere confirmación');
   if(cat==='INFONAVIT_AVISO'){const cr=buscar(paginas,/(?:NUMERO DE CREDITO|CREDITO)\s*:?\s*(\d{10})/,'numero_credito',{metodo});if(cr)campos.push(cr);
    const rp=buscar(paginas,/REGISTRO PATRONAL\s*:?\s*([A-Z]\d{2}[- ]?\d{5}[- ]?\d{2}[- ]?\d)/,'registro_patronal',{transformar:rpNorm,metodo});if(rp)campos.push(rp);}
  }else if(cat==='CONTRATO_OBRA_REPSE'){
   const rp=buscar(paginas,/REGISTRO PATRONAL\s*:?\s*([A-Z]\d{2}[- ]?\d{5}[- ]?\d{2}[- ]?\d)/,'registro_patronal',{transformar:rpNorm,metodo});if(rp)campos.push(rp);
  }
  return resultado(cat,regla?0.85:0.8,senales,campos,{metodo});
 }
 const parcialHojas=libro=>{const recortada=libro.slice(0,10).some(h=>h.truncado||(h.filas||[]).length>2000),masHojas=(libro.total_hojas||libro.length)>10;
  const parcial=recortada||masHojas?'Lectura parcial: '+[recortada?'primeras 2000 filas por hoja':null,masHojas?'primeras 10 hojas':null].filter(Boolean).join(' y '):null;
  return parcial;};
 const parcialPdf=pdf=>pdf.truncado?`Lectura parcial: ${pdf.paginas.length} de ${pdf.total} páginas (primeras y últimas)`:null;
 const hojas=(meta,libro)=>marcarParcial(hojasCompleto(meta,libro),parcialHojas(libro));
 function hojasCompleto(meta,libro){
  const conocido=formatos.hojas(libro);if(conocido)return conocido;
  const senales=[];
  for(const h of libro.slice(0,10)){
   const filas=(h.filas||[]).slice(0,2000);
   const iEnc=filas.findIndex(f=>(f||[]).filter(x=>String(x??'').trim()).length>=3);
   if(iEnc<0)continue;
   const enc=filas[iEnc].map(N),tiene=re=>enc.findIndex(x=>re.test(x));
   const datos=filas.slice(iEnc+1).filter(f=>(f||[]).some(x=>String(x??'').trim()));
   const frag=enc.filter(Boolean).join(' | ').slice(0,240),sec=`Hoja «${String(h.nombre).slice(0,40)}», fila ${iEnc+1}`;
   const mk=(cat,senal,extra=[])=>resultado(cat,0.8,[senal],[campo('personas',datos.length,{seccion:sec,frag,metodo:'HOJA',lector:VERSION,confianza:0.7}),...extra],{metodo:'HOJA'});
   const iNeto=tiene(/^NETO|NETO A PAGAR|TOTAL NETO/);
   if(tiene(/NOMBRE|EMPLEADO|TRABAJADOR/)>=0&&iNeto>=0&&tiene(/PERCEP|DEDUC|SUELDO/)>=0){
    const total=datos.reduce((s,f)=>s+(Number(String(f[iNeto]??'').replace(/[$,]/g,''))||0),0);
    return mk('NOMINA_REPORTE','Encabezados de nómina (nombre, percepciones/deducciones, neto)',total>0?[campo('total_neto',Math.round(total*100)/100,{seccion:sec,metodo:'HOJA',lector:VERSION,confianza:0.7})]:[]);
   }
   if(tiene(/CLABE|CUENTA/)>=0&&tiene(/IMPORTE|MONTO/)>=0&&tiene(/BENEFICIARIO|NOMBRE|TITULAR/)>=0)return mk('COMPROBANTE_BANCARIO_GLOBAL','Encabezados de dispersión bancaria (cuenta, importe, beneficiario)');
   if(tiene(/^NSS|SEGURO SOCIAL/)>=0&&tiene(/SBC|S\.?D\.?I|SALARIO BASE/)>=0&&tiene(/DIAS/)>=0&&tiene(/CUOTA|IMSS|RCV|INFONAVIT/)>=0)return mk('SUA_ARCHIVO','Encabezados de determinación de cuotas (NSS, SBC, días, cuotas)');
   senales.push('Hoja sin encabezados reconocidos');
  }
  const sug=porNombre(meta);
  return resultado('PENDIENTE_CLASIFICACION',0,sug?[...senales,'Sólo el nombre o la ruta sugieren '+sug]:senales,[],{metodo:'HOJA',sugerencia:sug});
 }
 // Texto de ancho fijo del SUA/IDSE (txt, .SUA, bitácora): si no es un formato conocido, se lee como texto normal.
 const decodifica=b=>{const t=new TextDecoder().decode(b);return t.includes('\ufffd')?new TextDecoder('windows-1252').decode(b):t;};
 // ZIP de la emisión del IMSS u otros paquetes: se clasifica por lo que trae dentro, nunca por su nombre. Todas las piezas
 // reconocidas deben ser de la misma categoría y del mismo registro patronal; si no, queda pendiente.
 async function paquete(meta,bytes){
  // El límite de procesador es por archivo de Drive, no por pieza: entre todas se leen como máximo 40 páginas y unos 600 ms; lo que no
  // cabe se declara como no leído.
  const zip=await noLegible(()=>leerZip(bytes)),{piezas,total}=zip,leidas=[],t0=medir();let omitidas=zip.omitidas,paginas=MAX_PAGINAS;
  for(const p of piezas){
   const esPdf=/\.pdf$/i.test(p.nombre);
   if(medir()-t0>PAQUETE_MS||(esPdf&&paginas<=0)){omitidas++;continue;}
   let r=null;const b=await noLegible(()=>p.leer());
   try{
    if(/\.(txt|sua|log)$/i.test(p.nombre))r=formatos.plano(decodifica(b),'Dentro del ZIP: '+p.nombre.slice(-80),p.nombre);
    else if(esPdf){const pdf=await leerPdf(b,{maxPaginas:paginas});paginas-=pdf.paginas.length;r=marcarParcial(formatos.texto(pdf.paginas,'PDF_TEXTO'),parcialPdf(pdf));}
    else if(/\.xlsx?$/i.test(p.nombre)){const l=await leerHoja(b,'');r=marcarParcial(formatos.hojas(l),parcialHojas(l));}
   }catch{r=null;omitidas++;}
   if(r)leidas.push({p,r});
  }
  const cats=[...new Set(leidas.map(x=>x.r.categoria))],valor=k=>[...new Set(leidas.map(x=>x.r.campos.find(c=>c.campo===k)?.valor).filter(v=>v!=null))];
  const base=total+' archivo(s) dentro del ZIP';
  if(cats.length!==1||valor('registro_patronal').length>1)
   return resultado('PENDIENTE_CLASIFICACION',0,[base,cats.length>1?'El paquete mezcla categorías: '+cats.join(', '):cats.length?'El paquete mezcla registros patronales':'Sin formatos conocidos dentro'],[],{metodo:'METADATOS',sugerencia:cats[0]||porNombre(meta),motivo:omitidas?omitidas+' archivo(s) del paquete no se leyeron':null});
  // La pieza con más datos manda; de las demás se completan los campos que le falten si sólo tienen un valor posible.
  leidas.sort((a,b)=>b.r.campos.length-a.r.campos.length);
  const r=leidas[0].r,tiene=new Set(r.campos.map(c=>c.campo));
  for(const {r:q} of leidas.slice(1))for(const c of q.campos)if(!tiene.has(c.campo)&&['registro_patronal','rfc_emisor','periodo_inicio','periodo_fin','personas','emision'].includes(c.campo)&&valor(c.campo).length===1){tiene.add(c.campo);r.campos.push(c);}
  // Lo que cambia de una pieza a otra (periodo, emisión, importe, folio, personas) no es del paquete: sólo se conserva si es único. El
  // periodo también vale si el de una pieza abarca al de todas (p. ej. la emisión bimestral y las dos mensuales).
  const ini=valor('periodo_inicio').sort(),fin=valor('periodo_fin').sort(),abarca=leidas.some(({r:q})=>{const v=k=>q.campos.find(c=>c.campo===k)?.valor;return v('periodo_inicio')===ini[0]&&v('periodo_fin')===fin.at(-1);});
  const varios=new Set(['emision','bimestre','importe_total','total_neto','folio','folio_sua','personas','linea_captura','fecha','fecha_operacion'].filter(k=>valor(k).length>1)),periodos=ini.length>1||fin.length>1;
  if(periodos&&!abarca){varios.add('periodo_inicio');varios.add('periodo_fin');}
  r.campos=r.campos.filter(c=>!varios.has(c.campo));
  if(periodos&&abarca)for(const c of r.campos){if(c.campo==='periodo_inicio')c.valor=ini[0];if(c.campo==='periodo_fin')c.valor=fin.at(-1);}
  for(const c of r.campos){c.pagina=null;c.seccion=('Dentro del ZIP: '+leidas[0].p.nombre).slice(0,120);}
  r.clasificacion.senales=[base,...r.clasificacion.senales,...(periodos?['El paquete trae varios periodos']:[])];
  const parciales=leidas.map(x=>x.r.motivo).filter(Boolean);
  r.motivo=[omitidas?omitidas+' archivo(s) del paquete no se leyeron':null,parciales[0]||null].filter(Boolean).join(' · ').slice(0,280)||null;
  return r;
 }
 // Un error definitivo de contenido (p. ej. ZIP que se infla por encima del límite) se informa como resultado «no legible»
 // con su motivo: no se reintenta ni consume intentos de la cola.
 class NoLegible extends Error{}
 async function noLegible(f){try{return await f();}catch(e){if(e?.definitivo)throw Object.assign(new NoLegible(String(e.message).slice(0,280)),{definitivo:true});throw e;}}
 async function clasificar(args){
  try{return await clasificarContenido(args);}
  catch(e){if(e instanceof NoLegible)return resultado('PENDIENTE_CLASIFICACION',0,['Contenido rechazado por los límites de lectura'],[],{lectura:'NO_LEIBLE',motivo:e.message,metodo:'METADATOS'});throw e;}
 }
 return Object.freeze({clasificar});
 async function clasificarContenido({meta,bytes,mime}){
  const m=String(mime||meta.mime||'').toLowerCase(),ext=String(meta.extension||'').toLowerCase();
  if(!bytes||!bytes.byteLength)return resultado('PENDIENTE_CLASIFICACION',0,['Sin contenido'],[],{lectura:'NO_LEIBLE',motivo:'Archivo vacío',metodo:'METADATOS'});
  // Ojo: los MIME de Office («openxmlformats») contienen «xml»; sólo XML real va al lector de CFDI.
  if(/^(text|application)\/xml$/.test(m)||(ext==='xml'&&!/openxmlformats/.test(m)))return xml(meta,new TextDecoder().decode(bytes));
  if(m==='application/pdf'||ext==='pdf'){
   const pdf=await noLegible(()=>leerPdf(bytes));
   if(!pdf.paginas.some(p=>N(p.texto).replace(/[^A-Z0-9]/g,'').length>=40))
    return resultado('PENDIENTE_CLASIFICACION',0,['PDF sin capa de texto (escaneo)'],[],{lectura:'REQUIERE_VLM',motivo:'PDF escaneado: requiere lectura visual autorizada (VLM/OCR)',metodo:'PDF_TEXTO',sugerencia:porNombre(meta)});
   return texto(meta,pdf.paginas,'PDF_TEXTO',parcialPdf(pdf));
  }
  if(/spreadsheetml|ms-excel|text\/csv/.test(m)||['xlsx','xls','csv'].includes(ext))return hojas(meta,await noLegible(()=>leerHoja(bytes,m)));
  if(m.startsWith('text/plain')||['txt','sua','log'].includes(ext)){
   const t=decodifica(bytes).slice(0,4_000_000),r=formatos.plano(t,null,meta.nombre);
   return r||texto(meta,[{numero:1,texto:t.slice(0,400000)}],'TEXTO_EXPORTADO');
  }
  if(leerZip&&(ext==='zip'||/^application\/(zip|x-zip(-compressed)?)$/.test(m)))return paquete(meta,bytes);
  if(/wordprocessingml/.test(m)||ext==='docx')return texto(meta,[{numero:1,texto:(await noLegible(()=>leerDocx(bytes))).slice(0,400000)}],'TEXTO_EXPORTADO');
  if(m.startsWith('image/'))return resultado('PENDIENTE_CLASIFICACION',0,['Imagen'],[],{lectura:'REQUIERE_VLM',motivo:'Imagen: requiere lectura visual autorizada (VLM/OCR)',metodo:'METADATOS',sugerencia:porNombre(meta)});
  return resultado('PENDIENTE_CLASIFICACION',0,['Formato sin lector: '+(ext||m||'desconocido')],[],{lectura:'NO_LEIBLE',motivo:'Formato sin lector en PLATINUM',metodo:'METADATOS',sugerencia:porNombre(meta)});
 }
}
