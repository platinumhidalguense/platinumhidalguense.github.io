// GENERADO por scripts/construir_drive_lectura.cjs a partir de frontend/modulos/44-respaldo-recibos.js y frontend/modulos/68-lectura-contextual-recibos.js. No editar a mano.
/* eslint-disable */
const window={};
// ── frontend/modulos/44-respaldo-recibos.js
/* Lectura determinista de evidencia: sin fórmulas de nómina ni escrituras. */
(function(root){
 'use strict';
 const meses={ENE:1,FEB:2,MAR:3,ABR:4,MAY:5,JUN:6,JUL:7,AGO:8,SEP:9,OCT:10,NOV:11,DIC:12};
 const normalizar=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
 // Fecha de la regla vigente de concepto. Un original que quedó «Concepto pendiente de lectura» con una regla anterior se
 // relee una vez del original archivado al abrir su periodo (servicio de archivo por periodo).
 const REGLA_CONCEPTO='2026-12-15';
 function clasificarPercepciones(percepciones,tipoNomina=null){
  const ps=(percepciones||[]).filter(p=>Number(p.gravado||0)+Number(p.exento||0)>0),conceptos=ps.map(p=>normalizar(p.concepto));
  const aguinaldo=ps.some(p=>p.sat==='002'||/\bAGUINALDO\b/.test(normalizar(p.concepto)));
  const vacaciones=conceptos.some(t=>/\bVACACIONES\b/.test(t));
  const prima=ps.some(p=>p.sat==='021'||/PRIMA\s+VACACIONAL/.test(normalizar(p.concepto)));
  const separacion=ps.some(p=>['022','023','025'].includes(p.sat)||/\b(?:FINIQUITO|INDEMNIZACION|LIQUIDACION|PRIMA DE ANTIGUEDAD)\b/.test(normalizar(p.concepto)));
  const sueldo=ps.some(p=>p.sat==='001'&&!/\bVACACIONES\b/.test(normalizar(p.concepto)));
  // 15/12/2026: en diciembre el aguinaldo ya pagado en su fecha no vuelve en el finiquito (queda en $0), y el CFDI de la baja
  // trae sólo vacaciones y prima vacacional. Pagadas en nómina extraordinaria (TipoNomina E), las vacaciones son la
  // remuneración que sólo procede al terminar la relación (art. 79 LFT): eso es finiquito. En nómina ordinaria siguen siendo
  // vacaciones disfrutadas y no prueban baja.
  const retiro=tipoNomina==='E'&&vacaciones&&prima&&!separacion&&!aguinaldo;
  const fin=separacion||(aguinaldo&&vacaciones&&prima)||retiro;
  return {tipo:fin&&!sueldo?'FINIQUITO':!fin&&sueldo?'NOMINA':null,estado:fin&&sueldo?'MIXTO':fin?'FINIQUITO':sueldo?'NOMINA':'POR_CLASIFICAR',version:'CONCEPTOS_v1',percepciones:ps,
   ...(retiro?{fundamento:'TipoNomina E (extraordinaria) con vacaciones y prima vacacional pagadas: finiquito (art. 79 LFT)'}:{})};
 }
 // Diagnóstico legible del concepto no clasificado: tipo de nómina y percepciones con importe del propio XML.
 function detalleConcepto(tipoNomina,percepciones){
  const ps=(percepciones||[]).filter(p=>Number(p.gravado||0)+Number(p.exento||0)>0);
  return 'TipoNomina '+(tipoNomina||'sin dato')+' · '+(ps.length?ps.map(p=>(p.sat||'¿?')+' '+String(p.concepto||'').trim()+' '+(Number(p.gravado||0)+Number(p.exento||0)).toFixed(2)).join(' · '):'sin percepciones con importe');
 }
 function clasificarTexto(text){
  const t=normalizar(text);
  // Misma regla del XML: vacaciones y prima vacacional en una nómina que el propio PDF declara extraordinaria.
  const extraordinaria=/\bNOMINA\s+EXTRAORDINARIA\b|\bTIPO\s+(?:DE\s+)?NOMINA\s*:?\s*(?:E\b|EXTRAORDINARIA\b)/.test(t);
  const fin=/\b(?:FINIQUITO|LIQUIDACION)\b/.test(t)||(/\bVACACIONES\b/.test(t)&&/PRIMA\s+VACACIONAL/.test(t)&&(/\bAGUINALDO\b/.test(t)||extraordinaria));
  // «Sueldo diario» es un dato de la ficha, no una percepción de sueldo.
  const detalle=t.match(/\bPERCEPCIONES\b([\s\S]*?)\bDEDUCCIONES\b/)?.[1]||'';
  // En otro diseño NOI la fila sale concepto, importe, clave NOI y clave SAT.
  const columnas=/\b(?:SUELDO|SUELDOS|SALARIO)\s+\d+(?:,\d{3})*\.\d{2}\s+P0*1\s+0*1\b/.test(detalle);
  const sueldo=columnas||/\b(?:SUELDO|SALARIO)\s+(?:ORDINARIO|NORMAL)\b/.test(t)||/\bP?0*1\s+(?:SUELDO|SUELDOS|SALARIO)\b/.test(t);
  return {tipo:fin&&!sueldo?'FINIQUITO':sueldo&&!fin?'NOMINA':null,estado:fin&&sueldo?'MIXTO':fin?'FINIQUITO':sueldo?'NOMINA':'POR_CLASIFICAR',version:'CONCEPTOS_v1'};
 }
 // opciones.sinTimbreNetoCero: NOI no timbra ni genera PDF cuando el neto es 0; ese XML se acepta sólo como
 // constancia de periodo sin pago (sin UUID, sin verificación fiscal, sin efecto en pagos ni exenciones).
 function extraerXML(text,Parser,opciones={}){
  if(/<!DOCTYPE|<!ENTITY/i.test(text)||!text.includes('http://www.sat.gob.mx/nomina12'))throw Error('XML de nómina no válido o con entidades no permitidas');
  const doc=new Parser().parseFromString(text,'application/xml'),all=[];
  function walk(e){if(e.nodeType===1)all.push(e);for(const c of Array.from(e.childNodes||[]))walk(c);}walk(doc);
  const local=e=>String(e.localName||e.nodeName).split(':').pop(),one=name=>all.find(e=>local(e)===name),att=(e,k)=>e?.getAttribute(k)||null;
  if(one('parsererror'))throw Error('XML mal formado');
  const comp=doc.documentElement,nom=one('Nomina'),stamp=one('TimbreFiscalDigital');
  if(local(comp)!=='Comprobante'||att(comp,'TipoDeComprobante')!=='N'||!nom)throw Error('No es un CFDI de nómina timbrado');
  // Sellado por el emisor pero sin TimbreFiscalDigital: prenómina no timbrada. No acredita pagos ni exenciones.
  const sinTimbre=Error('XML de nómina sin timbre fiscal del SAT (sin UUID ni sello SAT): no es un recibo timbrado y no acredita pagos ni exenciones. Si ese periodo no tuvo pago, no se requiere recibo.');
  if(!stamp&&!opciones.sinTimbreNetoCero)throw sinTimbre;
  const rec=Array.from(comp.childNodes||[]).find(e=>e.nodeType===1&&local(e)==='Receptor'),emp=Array.from(comp.childNodes||[]).find(e=>e.nodeType===1&&local(e)==='Emisor'),nr=Array.from(nom.childNodes||[]).find(e=>e.nodeType===1&&local(e)==='Receptor');
  const amount=(e,k)=>{const raw=att(e,k)||'0';if(!/^\d+(?:\.\d{1,6})?$/.test(raw))throw Error('Importe XML inválido');return Number(raw);};
  const neto=amount(comp,'Total'),percepciones=amount(nom,'TotalPercepciones'),deducciones=amount(nom,'TotalDeducciones'),otros=amount(nom,'TotalOtrosPagos');
  if(!att(comp,'Total')||Math.round((percepciones+otros-deducciones)*100)!==Math.round(neto*100)||neto!==Math.round(neto*100)/100)throw Error('El desglose XML no cuadra con el neto');
  if(!stamp&&neto!==0)throw Error('XML de nómina sin timbre fiscal del SAT (sin UUID ni sello SAT): no acredita pagos ni exenciones. Sin timbre sólo se acepta cuando el neto es 0 (Total XML: '+neto.toFixed(2)+').');
  const uuid=stamp?String(att(stamp,'UUID')||'').toUpperCase():null,sello=stamp?att(stamp,'SelloSAT'):null;
  if(stamp&&(!/^[A-F0-9]{8}(?:-[A-F0-9]{4}){3}-[A-F0-9]{12}$/.test(uuid)||!sello||sello.length<40))throw Error('Faltan UUID o sello SAT del XML');
  const ps=all.filter(e=>local(e)==='Percepcion').map(e=>({sat:att(e,'TipoPercepcion'),concepto:att(e,'Concepto'),gravado:att(e,'ImporteGravado'),exento:att(e,'ImporteExento')}));
  const rfc=String(att(rec,'Rfc')||'').toUpperCase(),curp=String(att(nr,'Curp')||'').toUpperCase(),nss=att(nr,'NumSeguridadSocial'),rfc_emisor=String(att(emp,'Rfc')||'').toUpperCase();
  const tipoNomina=att(nom,'TipoNomina');
  let concepto=clasificarPercepciones(ps,tipoNomina);
  // Neto 0 sin importes de percepción: el tipo de nómina ordinaria del propio XML define el concepto. Aplica con o sin
  // timbre (09/12/2026, simulación semanal R-10): un CFDI timbrado legítimo en cero —p. ej. incapacidad EG toda la semana,
  // sin salario patronal— quedaba «Concepto pendiente de lectura» y no había ruta para registrarlo. Sólo neto exactamente 0.
  if(neto===0&&concepto.estado==='POR_CLASIFICAR'&&tipoNomina==='O')concepto={...concepto,tipo:'NOMINA',estado:'NOMINA',fundamento:'TipoNomina O (ordinaria) con neto 0'};
  // Sin concepto, el XML conserva su diagnóstico (tipo de nómina y percepciones) para explicarlo y para resolverlo con
  // otro original del mismo periodo (p. ej. la constancia en cero que NOI emite junto a un finiquito timbrado).
  if(concepto.estado==='POR_CLASIFICAR')concepto={...concepto,detalle:detalleConcepto(tipoNomina,ps)};
  return {recibos:1,rfc,curp,nss,rfc_emisor,identificadores:[rfc,curp,nss,rfc_emisor].filter(Boolean),cfdi_uuid:uuid,neto,percepciones,deducciones,otros_pagos:otros,tipo_nomina:tipoNomina,
   fecha_inicio_rel_laboral:att(nr,'FechaInicioRelLaboral'),numero_empleado_documento:att(nr,'NumEmpleado'),folio_interno:[att(comp,'Serie'),att(comp,'Folio')].filter(Boolean).join(' '),
   periodo_inicio:att(nom,'FechaInicialPago'),periodo_fin:att(nom,'FechaFinalPago'),fecha_pago:att(nom,'FechaPago'),concepto,evidencia_neto:'Total XML: '+neto.toFixed(2),
   ...(stamp?{evidencia_timbrado:'Folio fiscal: '+uuid+' | Sello Digital del SAT: '+sello}:{sin_timbre:true,evidencia_sin_timbre:'XML sin TimbreFiscalDigital · Total 0.00: constancia de periodo sin pago; no acredita pagos ni exenciones'})};
 }
 function fecha(d,m,y){const mo=/^\d+$/.test(m)?Number(m):meses[m.slice(0,3).toUpperCase()];let yy=Number(y);if(yy<100)yy+=2000;const dt=new Date(Date.UTC(yy,mo-1,Number(d)));return dt.getUTCFullYear()===yy&&dt.getUTCMonth()===mo-1&&dt.getUTCDate()===Number(d)?dt.toISOString().slice(0,10):null;}
 function parsear(text){
  const t=String(text||'').replace(/\u00a0/g,' ').replace(/\s+/g,' ').trim(),importe='([0-9]+(?:,[0-9]{3})*\\.[0-9]{2})(?![0-9])';
  const capturar=rx=>{const m=t.match(rx);return m?Number(m[1].replace(/,/g,'')):null;};
  const netos=[...t.matchAll(new RegExp('Neto\\s+pagado\\s*:?\\s*\\$?\\s*'+importe,'gi'))];
  const neto=netos.length===1?Number(netos[0][1].replace(/,/g,'')):null;
  const percepciones=capturar(new RegExp('Total\\s+(?:de\\s+)?percepciones\\s*:?\\s*\\$?\\s*'+importe,'i'));
  let otros=capturar(new RegExp('Total\\s+(?:de\\s+)?otros\\s+pagos\\s*:?\\s*\\$?\\s*'+importe,'i'));
  // En algunos NOI, PDF.js entrega la columna «Otros pagos» después del total.
  // Rescatar sólo ese diseño literal completo; nunca obtenerlo por diferencia.
  const desplazados=[...t.matchAll(new RegExp('Total\\s+(?:de\\s+)?otros\\s+pagos\\s*:\\s*ISR\\s+retenido\\s*:\\s*\\$?\\s*'+importe+'\\s+Total\\s*:\\s*\\$?\\s*'+importe+'\\s+\\$?\\s*'+importe+'\\s*\\+\\s*-\\s*=','gi'))];
  const desplazado=desplazados.length===1?desplazados[0]:null;
  if(otros==null&&desplazado)otros=Number(desplazado[3].replace(/,/g,''));
  let deducciones=capturar(new RegExp('Total\\s+(?:de\\s+)?deducciones\\s*:?\\s*\\$?\\s*'+importe,'i'));
  const sinISR=capturar(new RegExp('Total\\s+(?:de\\s+)?deducciones\\s+sin\\s+ISR\\s*:?\\s*\\$?\\s*'+importe,'i'));
  const isr=capturar(new RegExp('ISR\\s+retenido\\s*:?\\s*\\$?\\s*'+importe,'i'));
  // NOI imprime deducciones sin ISR en el resumen fiscal. Nunca tratarlas como total.
  if(deducciones==null&&sinISR!=null&&isr!=null)deducciones=(Math.round(sinISR*100)+Math.round(isr*100))/100;
  const errores=[];
  if(desplazados.length>1)errores.push('Hay más de un resumen de otros pagos; revisa el recibo individual');
  if(/Total\s+(?:de\s+)?otros\s+pagos/i.test(t)&&otros==null)errores.push('No se pudo asociar el importe literal de otros pagos');
  if(desplazado&&isr!=null&&Number(desplazado[1].replace(/,/g,''))!==isr)errores.push('El ISR del resumen desplazado se contradice');
  if(desplazado&&neto!=null&&Number(desplazado[2].replace(/,/g,''))!==neto)errores.push('El neto pagado no coincide con el total fiscal impreso');
  if(deducciones!=null&&sinISR!=null&&isr!=null&&Math.round(deducciones*100)!==Math.round(sinISR*100)+Math.round(isr*100))errores.push('Los dos desgloses de deducciones se contradicen');
  if(neto!=null&&percepciones!=null&&deducciones!=null&&Math.round(percepciones*100)+Math.round((otros||0)*100)-Math.round(deducciones*100)!==Math.round(neto*100))errores.push('Percepciones, otros pagos y deducciones no cuadran con el neto');
  const dt='(\\d{1,2})[ /-]+([A-Za-zÁÉÍÓÚáéíóú]{3,10}\\.?|\\d{1,2})[ /-]+(\\d{2,4})';
  const per=t.match(new RegExp('(?:Del\\s+|Per[ií]odo\\s*(?:del)?\\s*:?\\s*)?'+dt+'\\s+(?:al|a|hasta)\\s+'+dt,'i'));
  const iso=t.match(/(\d{4}-\d{2}-\d{2})\s+(?:al|a|hasta)\s+(\d{4}-\d{2}-\d{2})/i);
  const desde=per?fecha(per[1],per[2].replace('.',''),per[3]):iso?.[1]||null,hasta=per?fecha(per[4],per[5].replace('.',''),per[6]):iso?.[2]||null;
  const ids=[...new Set((t.toUpperCase().match(/\b[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}\b|\b[A-ZÑ]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d\b|\b\d{11}\b/g)||[]))];
  const concepto=clasificarTexto(t),tipo=concepto.tipo;
  const folio=t.match(/(?:Folio\s+fiscal(?:\s*\(?UUID\)?)?|UUID)\s*:?\s*([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\b/i);
  // pdf.js puede separar la etiqueta de su valor en el orden de extracción.
  // Sólo rescatar el folio si existe la etiqueta y hay UN único UUID distinto.
  const uuids=[...new Set((t.match(/\b[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\b/gi)||[]).map(x=>x.toUpperCase()))];
  const uuid=uuids.length===1&&/(?:Folio\s+fiscal|UUID)/i.test(t)?uuids[0]:null;
  const bloque=t.match(/Sello\s+digital\s+(?:del\s+)?SAT\s*:?\s*([\s\S]*?)(?=Cadena\s+Original|Este\s+documento|$)/i);
  const compacto=bloque?bloque[1].replace(/\s/g,''):'';
  const sello=/^[a-zA-Z0-9+/=]{40,4096}$/.test(compacto)?'Sello Digital del SAT: '+compacto:null;
  const emisor=ids.find(x=>/^[A-ZÑ&]{3}[0-9]{6}[A-Z0-9]{3}$/.test(x))||null;
  return {neto,tipo,errores,datos:{recibos:netos.length,nombre:null,numero:null,rfc:null,curp:null,nss:null,rfc_emisor:emisor,identificadores:ids,periodo_inicio:desde,periodo_fin:hasta,percepciones,deducciones,otros_pagos:otros??(/Total\s+(?:de\s+)?otros\s+pagos/i.test(t)?null:0),neto,evidencia_neto:netos[0]?.[0]||'',
    concepto,cfdi_uuid:uuid&&sello?uuid:null,evidencia_timbrado:uuid&&sello?(folio?.[0]||'Folio fiscal: '+uuid)+' | '+sello:null}};
 }
 root.PLATINUM_RESPALDO_RECIBO=Object.freeze({parsear,clasificarPercepciones,clasificarTexto,extraerXML,REGLA_CONCEPTO});
})(window);
// ── frontend/modulos/68-lectura-contextual-recibos.js
/* Adaptador del lector tradicional. Conserva evidencia por página y campo. */
(function(root){
 'use strict';
 const rfc='[A-ZÑ&]{3,4}\\d{6}[A-Z0-9]{3}', curp='[A-ZÑ]{4}\\d{6}[HM][A-Z]{5}[A-Z0-9]\\d';
 const folio='[A-F0-9]{8}(?:-[A-F0-9]{4}){3}-[A-F0-9]{12}';
 const campos={
  rfc_emisor:{etiqueta:/\bRFC\s+(?:DEL\s+)?EMISOR\b/i,valor:new RegExp('^'+rfc+'$','i')},
  rfc:{etiqueta:/\bRFC\s+(?:DEL\s+)?(?:RECEPTOR|TRABAJADOR|EMPLEADO)\b/i,valor:/^[A-ZÑ&]{4}\d{6}[A-Z0-9]{3}$/i},
  curp:{etiqueta:/\bCURP\b/i,valor:new RegExp('^'+curp+'$','i')},
  nss:{etiqueta:/\b(?:NSS|REGISTRO\s+IM\s*SS|R\s*\.?\s*IM\s*SS|N[ÚU]MERO\s+DE\s+SEGURIDAD\s+SOCIAL|N(?:O|[ÚU]M)\.?\s*(?:DE\s+)?SEGURIDAD\s+SOCIAL|SEGURIDAD\s+SOCIAL)\b/i,valor:/^\d{11}$/},
  cfdi_uuid:{etiqueta:/\b(?:FOLIO\s+FISCAL|UUID)\b/i,valor:new RegExp('^'+folio+'$','i')},
  neto:{etiqueta:/\bNETO\s+PAGADO\b/i,valor:/^\d+(?:,\d{3})*\.\d{2}$/},
  periodo:{etiqueta:/\b(?:PER[IÍ]ODO|DEL)\s+(?=\d)/i,valor:/^.{1,85}$/}
 };
 const sinAcento=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 const visible=s=>String(s||'').replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff\u00ad]/g,'').replace(/[\u00a0\u202f]/g,' ');
 const etiquetar=s=>visible(s).replace(/\bR\s*\.?\s*F\s*\.?\s*C\s*\.?(?=\s|:|$)/gi,'RFC').replace(/\bC\s*\.?\s*U\s*\.?\s*R\s*\.?\s*P\s*\.?(?=\s|:|$)/gi,'CURP');
 const limpio=s=>String(s||'').trim().replace(/^[:$\s]+/,'').trim();
 const etiquetaGeneral=/\b(?:RFC|R\.F\.C\.)\s*:?/i;
 const finValor=/\s+(?:(?:R\.F\.C\.|RFC|CURP|NSS|N[ÚU]MERO DE SEGURIDAD SOCIAL|REFERENCIA|FOLIO|CUENTA|CLABE|NETO|PERCEPCIONES|DEDUCCIONES|SELLO)\b|FECHA DE|D[IÍ]AS\s+(?:TRABAJADOS|PAGADOS)|N[ÚU]M\s*ERO\s+DE\s+N[ÓO]M\s*INA|NO\.?\s*N[ÓO]M\s*INA|(?:SUELDO|SALARIO)\s+DIARIO|REGISTRO\s+PATRONAL)/i;
 function lineas(items,pagina){
  const filas=[];
  for(const item of items){
   if(!item.str?.trim())continue;
   const [, , ,alto=0,x=0,y=0]=item.transform||[];
   let fila=filas.find(f=>Math.abs(f.y-y)<2);
   if(!fila){fila={pagina,y,alto:Math.abs(alto)||10,partes:[]};filas.push(fila);}
   fila.partes.push({x,ancho:item.width||0,texto:visible(item.str).trim(),texto_original:item.str});
  }
  return filas.sort((a,b)=>b.y-a.y).map(f=>{
   const partes=f.partes.sort((a,b)=>a.x-b.x),x=partes[0].x;
   return {pagina,x,y:f.y,alto:f.alto,ancho:Math.max(...partes.map(p=>p.x+p.ancho))-x,texto:etiquetar(partes.map(p=>p.texto).join(' ')),texto_original:partes.map(p=>p.texto_original).join(' '),partes};
  });
 }
 async function paginasPDF(pdf){
  const paginas=[];
  for(let pagina=1;pagina<=pdf.numPages;pagina++){
   const datos=await(await pdf.getPage(pagina)).getTextContent();
   paginas.push({pagina,texto:datos.items.map(x=>x.str||'').join(' '),lineas:lineas(datos.items,pagina)});
  }
  return paginas;
 }
 function fragmento(fila,marca,campo){
  const inicio=marca.index,despues=inicio+marca[0].length;let valor=limpio(fila.texto.slice(despues).split(finValor)[0]);
  const partes=fila.partes||[],iEtiqueta=partes.findIndex(p=>etiquetar(p.texto).toUpperCase().includes(marca[0].toUpperCase().trim()));
  // Formatos de dos columnas (JIRE): «CURP: valor ‖ No. Nómina: 43». El valor termina
  // donde empieza, a su derecha, la siguiente parte que es una etiqueta («Texto:»).
  if(iEtiqueta>=0)for(const p of partes.slice(iEtiqueta+1)){
   const t=etiquetar(p.texto).trim();
   if(/[A-ZÁÉÍÓÚÑ]{2}/i.test(t)&&/:\s*$/.test(t)){const k=valor.indexOf(t);if(k>=0)valor=limpio(valor.slice(0,k));break;}
  }
  valor=valor.slice(0,110);
  // Celda contigua a la etiqueta (cuando la etiqueta ocupa sola su parte): sirve si la columna derecha no cierra con «:».
  const soloEtiqueta=iEtiqueta>=0&&!limpio(etiquetar(partes[iEtiqueta].texto).toUpperCase().split(marca[0].toUpperCase().trim())[1]||'');
  const siguiente=soloEtiqueta&&partes[iEtiqueta+1]?limpio(partes[iEtiqueta+1].texto):null;
  const texto=(marca[0]+' '+valor).trim();
  const part=partes[iEtiqueta]||partes.find(p=>p.texto.toUpperCase().includes(marca[0].toUpperCase()));
  return {campo,pagina:fila.pagina,x:part?.x??fila.x,y:fila.y,ancho:fila.ancho,alto:fila.alto,etiqueta:marca[0],texto,valor,siguiente,texto_original:fila.texto_original||fila.texto};
 }
 function resolverLiteral(region,literal,lector){
  const valor=limpio(literal);
  if(!valor||region.valor!==valor)throw Error('La transcripción debe aparecer literalmente en la región del original.');
  const campo=region.campo;
  if(campo==='periodo'){
   const d=lector.parsear('Período '+valor).datos;
   if(!d.periodo_inicio||!d.periodo_fin)throw Error('Transcribe ambas fechas del periodo.');
   return {periodo_inicio:d.periodo_inicio,periodo_fin:d.periodo_fin};
  }
  const v=campo==='neto'?valor.replace(/\s/g,''):visible(valor).replace(/[\s.]/g,'').toUpperCase();
  if(!campos[campo]?.valor.test(v))throw Error('El valor transcrito no tiene el formato de '+campo+'.');
  return {[campo]:campo==='neto'?Number(v.replace(/,/g,'')):v};
 }
 /* ¿El valor impreso en la región cumple el formato del campo? Si no lo cumple, confirmarlo siempre fallaría. */
 function utilizable(region,lector){try{return !!region?.valor&&!!resolverLiteral(region,region.valor,lector);}catch(e){return false;}}
 /* Importe de un resumen por posición: la etiqueta y su importe pueden quedar en
    renglones de PDF.js separados por pocos puntos (JIRE: «Total otros pagos:» y
    «0.00» a 3 pt). Sólo se acepta un importe único a la derecha, dentro de media
    línea de altura; si hay dos posibles, no se asocia. */
 const IMPORTE=/^\$?\s*\d+(?:,\d{3})*\.\d{2}$/;
 function importesEspaciales(filas,etiqueta){
  const hallazgos=[];
  for(const f of filas)for(const p of f.partes||[]){
   if(!etiqueta.test(sinAcento(etiquetar(p.texto)).trim()))continue;
   const tope=Math.max(f.alto||10,8)*0.6,fin=p.x+(p.ancho||0);
   const cand=filas.filter(g=>g.pagina===f.pagina&&Math.abs(g.y-f.y)<=tope).flatMap(g=>(g.partes||[]).filter(q=>q.x>=fin-1&&IMPORTE.test(q.texto)).map(q=>({g,q,d:Math.abs(g.y-f.y)})));
   if(!cand.length)continue;
   const menor=Math.min(...cand.map(c=>c.d)),cerca=cand.filter(c=>c.d===menor).sort((a,b)=>a.q.x-b.q.x);
   if(cand.filter(c=>c.d<=menor+1).length>1&&new Set(cand.filter(c=>c.d<=menor+1).map(c=>c.q.texto)).size>1){hallazgos.push({ambiguo:true});continue;}
   const {g,q}=cerca[0],valor=Number(q.texto.replace(/[$,\s]/g,''));
   hallazgos.push({valor,evidencia:{campo:'resumen',pagina:f.pagina,x:p.x,y:f.y,ancho:(q.x+(q.ancho||0))-p.x,alto:f.alto,etiqueta:p.texto,valor:q.texto,texto:p.texto+' '+q.texto,y_valor:g.y,origen:'POSICION'}});
  }
  return hallazgos;
 }
 function importeEspacial(filas,etiqueta){
  const hallazgos=importesEspaciales(filas,etiqueta);
  return hallazgos.length===1&&!hallazgos[0].ambiguo?hallazgos[0]:null;
 }
 const cent=n=>Math.round(Number(n)*100);
 function leer(paginas,lector){
  const bloques=[],paginasConNeto=paginas.filter(p=>lector.parsear(p.texto).datos.recibos===1);
  // Una página con un resumen completo es un límite verificable sólo si
  // tiene fechas y otra página tiene un UUID o receptor distinto.
  if(paginas.length>1&&paginasConNeto.length===paginas.length){
   const partes=paginas.map(p=>leer([p],lector));
   const firmas=partes.map(x=>x.datos.cfdi_uuid||[x.datos.rfc,x.datos.periodo_inicio,x.datos.periodo_fin,x.datos.neto].join('|'));
   if(partes.every(x=>x.datos.rfc&&x.datos.periodo_inicio&&x.datos.periodo_fin&&x.datos.neto!=null)&&new Set(firmas).size===partes.length)
    return {datos:{recibos:partes.length},errores:['PDF_COMBINADO'],pendientes:[],bloques:partes.map((x,i)=>({pagina:paginas[i].pagina,datos:x.datos}))};
  }
  const base=lector.parsear(paginas.map(p=>visible(p.texto)).join(' ')),datos={...base.datos},pruebas={},pendientes=[],errores=[...base.errores];
  const filas=paginas.flatMap(p=>p.lineas), candidatos={};
  // «Total otros pagos» impreso sin importe contiguo en el texto: se busca por posición.
  const SIN_OTROS='No se pudo asociar el importe literal de otros pagos';
  if(errores.includes(SIN_OTROS)){
   const r=importeEspacial(filas,/^TOTAL\s+(?:DE\s+)?OTROS\s+PAGOS\s*:?$/i);
   if(r){
    datos.otros_pagos=r.valor;pruebas.otros_pagos=[{...r.evidencia,campo:'otros_pagos'}];errores.splice(errores.indexOf(SIN_OTROS),1);
    if(datos.neto!=null&&datos.percepciones!=null&&datos.deducciones!=null&&cent(datos.percepciones)+cent(r.valor)-cent(datos.deducciones)!==cent(datos.neto))
     errores.push('Percepciones, otros pagos y deducciones no cuadran con el neto');
   }
  }
  // Comprobación adicional: cada importe impreso junto a la etiqueta (cuerpo y resumen fiscal)
  // debe coincidir con el leído; uno que contradice queda visible, nunca se corrige.
  for(const [rx,campo,nombre] of [[/^TOTAL\s+PERCEPCIONES\s*:?$/i,'percepciones','percepciones'],[/^TOTAL\s*:$/i,'neto','total']]){
   if(datos[campo]==null)continue;
   const r=importesEspaciales(filas,rx).find(h=>!h.ambiguo&&cent(h.valor)!==cent(datos[campo]));
   if(r)errores.push('El '+nombre+' del resumen fiscal impreso ('+r.evidencia.valor+') contradice el del recibo');
  }
  let rol=null,paginaAnterior=null;
  for(const f of filas){
   if(paginaAnterior!==f.pagina){rol=null;paginaAnterior=f.pagina;}
   const encabezado=sinAcento(f.texto).match(/^(?:DATOS\s+(?:DEL|DE LA)\s+)?(EMISOR|PATRON|RECEPTOR|TRABAJADOR|EMPLEADO)\b/i);
   if(encabezado)rol=/EMISOR|PATRON/i.test(encabezado[1])?'rfc_emisor':'rfc';
   const etiquetas=Object.entries(campos).flatMap(([campo,{etiqueta}])=>
    [...f.texto.matchAll(new RegExp(etiqueta.source,etiqueta.flags+'g'))].map(m=>[campo,m]));
   const generica=f.texto.match(etiquetaGeneral);
   const vecinos=filas.filter(x=>x.pagina===f.pagina&&x.y<=f.y&&f.y-x.y<32).map(x=>x.texto).join(' ');
   const rolFila=rol||(/\b(?:CURP|NSS|SEGURIDAD SOCIAL)\b/i.test(vecinos)?'rfc':null);
   if(rolFila&&generica&&!etiquetas.some(([k])=>k==='rfc'||k==='rfc_emisor'))etiquetas.push([rolFila,generica]);
   for(const [campo,m] of etiquetas)(candidatos[campo]??=[]).push(fragmento(f,m,campo));
  }
  // 08/12/2026: «SEGURIDAD SOCIAL» sin «No./Número» también rotula la deducción de cuotas IMSS («D002 SEGURIDAD SOCIAL
  // 345.67», «Cuotas seguridad social (IMSS) 345.67»). Con esa etiqueta genérica, una región que trae un importe es la
  // deducción: no es NSS ni otra lectura que obligue a cotejar. Las etiquetas explícitas (NSS, R. IMSS, No. de Seguridad
  // Social) nunca se descartan: un valor extraño ahí sigue pendiente de cotejo.
  const generica=r=>/^SEGURIDAD\s+SOCIAL$/i.test(String(r.etiqueta||'').trim());
  const importe=r=>/(?:^|[\s$(])(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}(?![\d.])/.test(String(r.valor||''));
  for(const campo of ['rfc_emisor','rfc','curp','nss','cfdi_uuid','neto','periodo']){
   let regiones=candidatos[campo]||[];const coincidencias=[];
   if(campo==='nss'){
    // NSS seguido de otro dato en la misma fila («12345678901 7», «12345678901 Salario base 345.67»): vale el bloque de 11
    // dígitos; si no lo hay, la celda contigua a la etiqueta o el bloque inicial de dígitos (8–11). Se aplica antes del
    // filtro de importes para no descartar un NSS real que comparte fila con un importe.
    for(const r of regiones){const c=v=>String(v||'').replace(/[\s.\-\/]/g,''),v=String(r.valor||'');
     if(/^\d{11}$/.test(c(v)))continue;
     const once=/(?:^|\s)(\d{11})(?=\s|$)/.exec(v)?.[1],inicial=/^(\d[\d\s.\-\/]*\d)\s+[A-ZÁÉÍÓÚÑ]/i.exec(v)?.[1];
     if(once)r.valor=once;else if(r.siguiente&&/^\d{8,11}$/.test(c(r.siguiente)))r.valor=r.siguiente;else if(inicial&&/^\d{8,11}$/.test(c(inicial)))r.valor=inicial;}
    regiones=regiones.filter(r=>!(generica(r)&&importe(r)));
   }
   for(const r of regiones){
    try{
     // Reunir separadores observados no sustituye letras ni inventa caracteres.
     const compacto=campo==='neto'?r.valor.replace(/\s/g,''):visible(r.valor).replace(/[\s.]/g,'').toUpperCase();
     if(campo!=='periodo'&&!campos[campo].valor.test(compacto))continue;
     coincidencias.push({r,valor:resolverLiteral(r,r.valor,lector)});
    }catch{}
   }
   const distintos=new Set(coincidencias.map(x=>JSON.stringify(x.valor)));
   if(distintos.size>1){errores.push('Valores incompatibles en '+campo+' del mismo recibo');continue;}
   if(coincidencias.length&&regiones.some(r=>r.valor&&!/^(?:—|-|N\/A|NO APLICA)$/i.test(r.valor)&&!coincidencias.some(c=>c.r===r))){errores.push('Otra región del campo '+campo+' requiere cotejo del original');continue;}
   if(coincidencias.length){
    Object.assign(datos,coincidencias[0].valor);pruebas[campo]=coincidencias.map(x=>x.r);continue;
   }
   if(campo==='curp'||campo==='nss'){datos[campo]=null;if(!regiones.length||regiones.every(r=>!r.valor||/^(?:—|-|N\/A|NO APLICA)$/i.test(r.valor)))continue;
    // 08/12/2026: NSS impreso con separadores o con otra longitud (p. ej. CFDI timbrado con 9 dígitos): se conserva lo leído
    // como evidencia; el servidor lo coteja y, si no tiene 11 dígitos, no lo usa para identificar y lo informa.
    // Sólo con etiqueta explícita de NSS (no la deducción «Seguridad social») y sin otra región que lo contradiga.
    if(campo==='nss'){const explicita=r=>!generica(r),dig=r=>String(r.valor||'').replace(/[\s.\-\/]/g,'');
     const leidas=regiones.filter(r=>r.valor&&!/^(?:—|-|N\/A|NO APLICA)$/i.test(r.valor)),nss=[...new Set(leidas.map(dig))];
     if(nss.length===1&&/^\d{8,11}$/.test(nss[0])&&leidas.every(r=>explicita(r)&&!importe(r))){datos.nss=nss[0];if(nss[0].length!==11)datos.nss_formato_invalido=true;pruebas.nss=leidas;continue;}}}
   if((campo==='periodo'&&datos.periodo_inicio&&datos.periodo_fin)||(campo==='neto'&&datos.neto!=null)||(campo==='cfdi_uuid'&&datos.cfdi_uuid))continue;
   if(campo==='rfc'||campo==='rfc_emisor'){
    const anclas=[...(candidatos.rfc||[]),...(candidatos.curp||[]),...(candidatos.nss||[])];
    const encabezado=campo==='rfc_emisor'&&anclas.length?filas.filter(f=>anclas.some(a=>a.pagina===f.pagina)&&f.y>Math.max(...anclas.filter(a=>a.pagina===f.pagina).map(a=>a.y))+2).flatMap(f=>(lector.parsear(f.texto).datos.identificadores||[]).filter(x=>campos.rfc_emisor.valor.test(x)).map(x=>({f,x}))):[];
    const unicosHeader=new Set(encabezado.map(x=>x.x));
    if(!regiones.length&&unicosHeader.size===1){const {f,x}=encabezado[0];datos[campo]=x;pruebas[campo]=[{campo,pagina:f.pagina,x:f.x,y:f.y,ancho:f.ancho,alto:f.alto,etiqueta:'RFC del encabezado emisor',texto:x,texto_original:f.texto_original||f.texto}];continue;}
    const ocupados=new Set([campo==='rfc'?datos.rfc_emisor:datos.rfc].filter(Boolean));
    const filtrados=(datos.identificadores||[]).filter(x=>!ocupados.has(x)&&new RegExp('^[A-ZÑ&]{'+(campo==='rfc'?4:3)+'}\\d{6}[A-Z0-9]{3}$').test(x));
    datos[campo]=null;
    if(!regiones.length&&filtrados.length===1){
     const f=filas.find(f=>f.texto.toUpperCase().includes(filtrados[0]));
     if(f){datos[campo]=filtrados[0];pruebas[campo]=[{campo,pagina:f.pagina,x:f.x,y:f.y,ancho:f.ancho,alto:f.alto,etiqueta:'RFC por formato',texto:filtrados[0]}];continue;}
    }
   }
   if(campo!=='cfdi_uuid'||regiones.length)pendientes.push({campo,causa:regiones.length?'Valor ilegible o fuera del formato':'Campo no localizado',region:regiones.length===1&&regiones[0].valor?regiones[0]:null});
  }
  // Repetir el mismo renglón en un recibo no crea otro importe.
  if(base.datos.recibos>1&&datos.neto!=null&&pruebas.neto?.length===base.datos.recibos&&!errores.length)datos.recibos=1;
  if(datos.recibos===0&&datos.neto!=null)datos.recibos=1;
  if(datos.recibos>1)errores.push('No fue posible separar los recibos con certeza');
  datos.identificadores=[datos.rfc,datos.rfc_emisor,datos.curp,datos.nss].filter(Boolean);
  const nums=filas.flatMap(f=>[...f.texto.matchAll(/\bNO\.?\s*N[ÓO]MINA\s*:\s*(\d{1,6})\b/gi)].map(m=>({valor:m[1],pagina:f.pagina,texto_original:f.texto_original||f.texto})));
  if(new Set(nums.map(x=>x.valor)).size===1){datos.numero_nomina_impreso=nums[0].valor;pruebas.numero_nomina_impreso=nums;}
  return {datos,errores,pendientes,pruebas,bloques,paginas};
 }
 function regiones(lectura,campo){
  if(!campos[campo])return [];
  const patron=campo==='rfc'?/[A-ZÑ&]{4}[\s.]*\d(?:[\s.]*\d){5}(?:[\s.]*[A-Z0-9]){3}/gi:campo==='rfc_emisor'?/[A-ZÑ&]{3,4}[\s.]*\d(?:[\s.]*\d){5}(?:[\s.]*[A-Z0-9]){3}/gi:campo==='curp'?/[A-ZÑ]{4}\s*\d{6}\s*[HM]\s*[A-Z]{5}[A-Z0-9]\d/gi:campo==='nss'?/\b\d{11}\b/g:campo==='cfdi_uuid'?new RegExp(folio,'gi'):campo==='neto'?/\b\d+(?:,\d{3})*\.\d{2}\b/g:null;
  const etiquetas={rfc:'RFC',rfc_emisor:'RFC',curp:'CURP',nss:'NSS',cfdi_uuid:'UUID',neto:'NETO PAGADO'},salida=[];
  for(const fila of (lectura.paginas||[]).flatMap(p=>p.lineas)){
   for(const m of patron?[...fila.texto.matchAll(patron)]:[]){
    const valor=m[0],r={campo,pagina:fila.pagina,x:fila.x,y:fila.y,ancho:fila.ancho,alto:fila.alto,etiqueta:etiquetas[campo],valor,texto:etiquetas[campo]+' '+valor,texto_original:fila.texto_original||fila.texto,recuperacion:true};
    if(r.texto.length<=145)salida.push(r);
   }
  }
  return salida;
 }
 function recuperar(lectura,campo,region){
  const p=lectura.pendientes.find(x=>x.campo===campo);if(!p||p.region||lectura.errores.length)throw Error('El campo no admite recuperación.');
  const real=regiones(lectura,campo).find(r=>JSON.stringify(r)===JSON.stringify(region));if(!real)throw Error('La región no pertenece a esta página del original.');p.region=real;return lectura;
 }
 function incorporar(lectura,transcripcion,lector){
  const {region,literal}=transcripcion;
  // Una mejora del lector puede resolver automáticamente una transcripción anterior.
  // Sólo se reutiliza si valor y región siguen acreditados en estas mismas páginas.
  if(region&&!lectura.errores.length&&!lectura.pendientes.some(p=>p.campo===region.campo)){
   const evidencias=lectura.pruebas[region.campo]||[];
   if(evidencias.some(r=>r.pagina===region.pagina&&r.x===region.x&&r.y===region.y&&r.valor===region.valor)){
    const valor=resolverLiteral(region,literal,lector);
    if(Object.entries(valor).every(([k,v])=>lectura.datos[k]===v))return lectura;
   }
  }
  if(region?.recuperacion&&!lectura.pendientes.find(p=>p.campo===region.campo)?.region)recuperar(lectura,region.campo,region);
  const r=lectura.pendientes.find(p=>p.campo===region?.campo)?.region;
  if(!r||['pagina','campo','texto','x','y','ancho','alto'].some(k=>r[k]!==region[k])||lectura.errores.length)
   throw Error('El campo no es elegible o la región cambió.');
  Object.assign(lectura.datos,resolverLiteral(r,literal,lector));
  if(r.campo==='neto'&&lectura.datos.recibos===0)lectura.datos.recibos=1;
  lectura.datos.identificadores=[lectura.datos.rfc,lectura.datos.rfc_emisor,lectura.datos.curp,lectura.datos.nss].filter(Boolean);
  lectura.pruebas[r.campo]=[{...r,transcripcion:literal}];
  lectura.pendientes=lectura.pendientes.filter(p=>p.campo!==r.campo);
  return lectura;
 }
 root.PLATINUM_CAMPOS_RECIBO=Object.freeze({lineas,paginasPDF,leer,incorporar,regiones,recuperar,utilizable});
})(typeof window==='undefined'?globalThis:window);
export const lector=window.PLATINUM_RESPALDO_RECIBO;
export const contexto=window.PLATINUM_CAMPOS_RECIBO;
