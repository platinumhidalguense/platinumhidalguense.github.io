/* Orquestación documental sin fotografía; lectores y evidencia fiscal compartidos. */
(function(root){
 'use strict';
 function crear(dep){
  let generacion=0,estado=null,ocupado=false,cerrado=false,secuenciaLote=0;
  const valido=g=>!cerrado&&g===generacion&&dep.vigente();
  const emitir=()=>{if(!cerrado&&dep.vigente())dep.cambio(estado,ocupado);};
  // 08/12/2026: una falla transitoria del servidor (tiempo de espera 57014, red, 502/503/504) no es un resultado de lectura.
  // Se reintenta con espera creciente y, si persiste, el archivo queda pendiente de relectura automática sin perder nada.
  const transitorio=e=>e?.code==='57014'||/statement timeout|canceling statement|failed to fetch|networkerror|load failed|bad gateway|service unavailable|gateway time-?out|tiempo de espera/i.test(String(e?.message||''));
  const esperar=i=>{const e=dep.espera||root.PLATINUM_ESPERA_REINTENTO;return e?e(i):new Promise(r=>setTimeout(r,[1500,4000][i]||4000));};
  async function conReintento(fn,g=generacion,intentos=3){for(let i=0;;i++){try{return await fn();}catch(e){if(!transitorio(e)||i>=intentos-1||!valido(g))throw e;await esperar(i);if(!valido(g))throw e;}}}
  async function rpc(accion,datos={}){
   const {data,error}=await dep.rpc('control_archivo_recibos',{p_accion:accion,p_datos:{modo_archivo:'INDEPENDIENTE',obra_id:estado.obra_id,contexto:estado.contexto,...datos}});
   if(error){const e=Error(error.message||'No se completó el archivo.');e.code=error.code;throw e;}return data;
  }
  async function ejecutar(fn){if(ocupado)throw Error('Espera a que termine la operación actual.');ocupado=true;emitir();try{return await fn();}finally{ocupado=false;emitir();}}
  async function abrir(obra_id,contexto){
   if(ocupado)throw Error('Termina la carga antes de cambiar de periodo.');
   const g=++generacion;estado={obra_id,contexto,archivos:[],cierres:[],escritura:false};emitir();
   const r=await rpc('CONTEXTO');if(!valido(g))return;
   Object.assign(estado,r);emitir();return estado;
  }
  // 15/12/2026: concepto respaldado por otro original del mismo periodo, nunca inventado.
  // · PDF sin concepto legible: el del XML timbrado con el mismo UUID (válido o registrado) y la misma identidad, periodo y neto.
  // · XML sin timbre en cero de nómina extraordinaria sin percepciones: NOI lo emite junto al finiquito timbrado de la misma
  //   persona y periodo; con ese finiquito a la vista se archiva como constancia de periodo sin pago (sin efecto fiscal).
  //   Aislado sigue «Concepto pendiente de lectura».
  const CONCEPTOS=['NOMINA','FINIQUITO','MIXTO'],formatoDe=x=>x?.datos?.formato||x?.formato;
  const firme=x=>!!x.documento_id||x.estado==='VALIDO'||x.datos?.resultado?.estado==='VALIDO';
  const mismo=(a,b,k,estricto)=>{const x=String(a?.[k]??'').toUpperCase(),y=String(b?.[k]??'').toUpperCase();return estricto?!!x&&x===y:!x||!y||x===y;};
  function conceptoContexto(f){
   const d=f?.datos||{};if(CONCEPTOS.includes(d.concepto))return null;
   const xml=(estado?.archivos||[]).filter(x=>x!==f&&(!f.id||x.id!==f.id)&&formatoDe(x)==='XML'&&x.datos);
   if(formatoDe(f)==='PDF'&&d.uuid){
    // Un XML marcado por el servidor (concepto del pago por revalidar) no respalda hasta revalidarse.
    const xs=xml.filter(x=>mismo(d,x.datos,'uuid',true)&&CONCEPTOS.includes(x.datos.concepto)&&firme(x)&&!(x.concepto_por_pago===true&&!x.recuperado)&&['rfc','emisor','desde','hasta'].every(k=>mismo(d,x.datos,k))
     &&(d.neto==null||x.datos.neto==null||Number(d.neto)===Number(x.datos.neto)));
    if(new Set(xs.map(x=>x.datos.concepto)).size===1)return {concepto:xs[0].datos.concepto,concepto_fundamento:'Concepto del XML timbrado con el mismo UUID',
     concepto_fuente:{metodo:'XML_RESPALDO',archivo_id:xs[0].id||null,uuid:String(d.uuid).toUpperCase()}};
   }
   if(formatoDe(f)==='XML'&&d.sin_timbre===true&&d.neto!=null&&Number(d.neto)===0&&d.tipo_nomina==='E'&&d.sin_percepciones===true){
    const fin=xml.find(x=>x.datos.uuid&&!x.datos.sin_timbre&&['FINIQUITO','MIXTO'].includes(x.datos.concepto)&&['rfc','emisor','desde','hasta'].every(k=>mismo(d,x.datos,k,true)));
    if(fin)return {concepto:'NOMINA',concepto_fundamento:'XML sin timbre en cero (nómina extraordinaria sin percepciones) que NOI emite junto al finiquito timbrado de la misma persona y periodo: constancia de periodo sin pago, sin efecto fiscal',
     concepto_fuente:{metodo:'ACOMPANA_FINIQUITO',archivo_id:fin.id||null,uuid:String(fin.datos.uuid).toUpperCase(),folio_interno:fin.datos.folio_interno||null}};
   }
   return null;
  }
  // Un PDF con varios recibos no se archiva como uno solo: se dice cuántos trae, de quién es cada página y qué hacer.
  const textoCombinado=bs=>'Este PDF trae '+bs.length+' recibos ('+bs.slice(0,6).map(x=>'página '+x.pagina+': '+(x.datos.rfc||'sin RFC')+', $'+Number(x.datos.neto).toLocaleString('es-MX',{minimumFractionDigits:2})).join('; ')+(bs.length>6?'…':'')+'). Guarda cada recibo en su propio archivo y súbelos juntos, o sube sus XML';
  async function lecturaGuardar(f,g){
    if(!valido(g))return;
    // 08/12/2026: NSS y CURP son identificadores de apoyo. Con el RFC leído del propio original (capa de texto del PDF, XML
    // o transcripción confirmada por una persona), uno ilegible no invalida la lectura: queda como aviso y el servidor coteja
    // la identidad con la ficha. Un RFC que sólo propuso la lectura visual u OCR no basta: sin apoyo legible sigue bloqueado.
    const ld=f.lectura?.datos||{};
    const confiable=campo=>{const e=(f.lectura?.evidencia_hibrida||[]).filter(x=>x.campo===campo).at(-1);
     return !e||['XML_RESPALDO','TRANSCRIPCION_CONFIRMADA'].includes(e.metodo)||e.confirmado===true||e.resultado==='CONFIRMADO_POR_USUARIO';};
    const rfcValido=/^[A-ZÑ&]{4}\d{6}[A-Z0-9]{3}$/.test(String(ld.rfc||'').toUpperCase()),rfcLeido=rfcValido&&confiable('rfc');
    const secundario=x=>rfcLeido&&['nss','curp'].includes(x.campo),pend=(f.lectura?.pendientes||[]).filter(x=>x.campo!=='cfdi_uuid');
    const combinado=(f.lectura?.errores||[]).includes('PDF_COMBINADO'),errores=[...(f.lectura?.errores||[]).map(e=>e==='PDF_COMBINADO'?textoCombinado(f.lectura.bloques||[]):e),...pend.filter(x=>!secundario(x)).map(x=>x.campo+': '+x.causa)];
    // Un RFC sin confirmar de la lectura visual/OCR sólo identifica si lo respalda una CURP o un NSS de 11 dígitos que el
    // servidor coteja contra la misma ficha; solo, podría asignar el recibo a otra persona.
    if(rfcValido&&!rfcLeido&&!/^[A-ZÑ]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d$/.test(String(ld.curp||''))&&!/^\d{11}$/.test(String(ld.nss||'')))
     errores.push('rfc: propuesto sólo por la lectura visual, sin CURP ni NSS que lo respalden; confírmalo con el original');
    const cotejo=['RFC',ld.curp&&!pend.some(x=>x.campo==='curp')?'CURP':null,/^\d{11}$/.test(String(ld.nss||''))&&!pend.some(x=>x.campo==='nss')?'NSS':null].filter(Boolean).join(' y ');
    const avisosLectura=pend.filter(secundario).map(x=>x.campo.toUpperCase()+' ilegible en el original ('+x.causa+'); no bloquea: la identidad se coteja por '+cotejo+'.');
    if(!combinado&&f.lectura?.datos?.recibos!==1)errores.push('No se identificó un recibo individual');
    const d=f.lectura?.datos;
    if(d?.percepciones!=null&&d?.deducciones!=null&&Math.round((d.percepciones+(d.otros_pagos||0)-d.deducciones)*100)!==Math.round(d.neto*100))errores.push('La suma de conceptos no coincide con el neto');
    const respaldo=conceptoContexto(f);if(respaldo)f.datos={...f.datos,...respaldo};
    const propuesta={...f.datos,transcripciones:f.transcripciones||[],evidencia_hibrida:f.lectura?.evidencia_hibrida||[],avisos_hibridos:f.lectura?.avisos_hibridos||[],...(avisosLectura.length?{avisos_lectura:avisosLectura}:{}),...(errores.length?{neto:null,errores}:{})};
    const v=await rpc('LECTURA',{archivo_id:f.id,lectura:propuesta,...(f.contexto?{contexto:f.contexto}:{})});Object.assign(f,v);f.lectura_interrumpida=false;
    f.datos=sinRespaldoRechazado(v?.concepto_resuelto?{...f.datos,...v.concepto_resuelto}:sinConceptoPago(f.datos),v);
    if(avisosLectura.length&&!f.datos?.avisos_lectura)f.datos={...(f.datos||{}),avisos_lectura:avisosLectura};
    if(errores.length)f.motivo=errores.join(' · ');
   emitir();return f;
  }
  async function leer(f,g){
   try{await dep.leer(f);for(const x of f.transcripciones||[])dep.incorporar(f,x);
    if(root.PLATINUM_LECTURA_HIBRIDA&&dep.vision){await root.PLATINUM_LECTURA_HIBRIDA.recuperar(f,{archivos:estado.archivos,vigente:()=>valido(g),vision:dep.vision,progreso:texto=>{f.asistencia={texto};emitir();}});dep.actualizar?.(f);}
    return await conReintento(()=>lecturaGuardar(f,g));}
   catch(e){if(!valido(g))return f;
    if(transitorio(e)){f.estado='PENDIENTE';f.lectura_interrumpida=true;f.motivo='Lectura interrumpida por el servidor. El original y su lectura se conservan; se reintenta automáticamente al recuperar el periodo.';emitir();return f;}
    f.estado='REVISAR';f.motivo=e.message;
    try{const v=await rpc('LECTURA',{archivo_id:f.id,lectura:{error:e.message},...(f.contexto?{contexto:f.contexto}:{})});if(v?.lectura_conservada){Object.assign(f,v);f.motivo=v.aviso;}}catch(e2){f.motivo=e.message+' · '+e2.message;}
    emitir();return f;}
  }
  // 22/12/2026: tres originales a la vez (como la verificación y el registro), con avance total y posibilidad de detener. Todos
  // los XML van antes que los PDF: cada PDF puede apoyarse en su XML. «Detener» termina los que ya empezaron; el resto no se sube.
  let detener=false;
  function detenerCarga(){if(!ocupado||detener)return;detener=true;for(const x of [estado?.carga,estado?.recuperacion])if(x?.en_curso)x.deteniendo=true;emitir();}
  async function enParalelo(lista,g,tarea){
   const cola=[...lista];
   await Promise.all(Array.from({length:Math.min(CONCURRENCIA,cola.length)},async()=>{while(cola.length&&!detener&&valido(g))await tarea(cola.shift());}));
  }
  const cuenta=f=>f.estado==='FALLO'?'fallidos':['VALIDO','ARCHIVADO','VERIFICADO'].includes(f.estado)?'listos':'revisar';
  async function recibir(file,g,huellas){
   const f={file,estado:'RECIBIENDO',datos:{}};estado.archivos.push(f);emitir();
   try{
    const formato=file.name.split('.').pop().toUpperCase();
    if(!['PDF','XML'].includes(formato)||file.size<1||file.size>25*1024*1024)throw Error('Selecciona PDF/XML individuales de hasta 25 MB.');
    const huella=await dep.hash(new Uint8Array(await file.arrayBuffer()));if(!valido(g))return f;
    // El mismo archivo elegido dos veces en la selección se procesa una sola vez.
    if(huellas.has(huella)){estado.archivos.splice(estado.archivos.indexOf(f),1);f.repetido=true;return f;}huellas.add(huella);
    const letras=Array.from(file.name),nombre=letras.length>180?letras.slice(0,175).join('').trim()+'.'+formato.toLowerCase():file.name; // el servidor limita el largo
    const a=await conReintento(()=>rpc('INICIAR',{archivo:{nombre,tamano:file.size,formato,huella}}),g).catch(e=>{if(transitorio(e))e.message='El servidor no respondió al iniciar. Vuelve a seleccionar este archivo; no se duplicará.';throw e;});Object.assign(f,a);
    {const i=estado.archivos.findIndex(x=>x!==f&&x.id&&x.id===a.id);if(i>=0)estado.archivos.splice(i,1);}f.transcripciones=a.datos?.transcripciones||[];
    if(!valido(g))return f;
    if(!a.ya_subido){
     const r=await dep.storage.from('expedientes').upload(a.ruta,file,{upsert:false,contentType:formato==='XML'?'application/xml':'application/pdf'});
     if(r.error){const check=await rpc('ABRIR',{archivo_id:a.id});if(!check.ya_subido)throw Error(r.error.message);}
    }
    await conReintento(()=>rpc('RECIBIDO',{archivo_id:a.id}),g);if(!valido(g))return f;
    if(a.documento_id){f.estado='ARCHIVADO';f.motivo='Original registrado; puedes comprobar su evidencia fiscal.';}else await leer(f,g);
   }catch(e){f.estado='FALLO';f.motivo=e.message;}
   return f;
  }
  async function subir(files){return ejecutar(async()=>{
   const g=generacion,todos=[...files],esXml=f=>/\.xml$/i.test(f.name),huellas=new Set(),hechos=[];detener=false;
   const c=estado.carga={total:todos.length,procesados:0,listos:0,revisar:0,fallidos:0,repetidos:0,en_curso:true};emitir();
   const contar=()=>{Object.assign(c,{listos:0,revisar:0,fallidos:0});for(const f of hechos)c[cuenta(f)]++;};
   try{
    for(const grupo of [todos.filter(esXml),todos.filter(f=>!esXml(f))])
     await enParalelo(grupo,g,async file=>{const f=await recibir(file,g,huellas);c.procesados++;if(f.repetido)c.repetidos++;else hechos.push(f);contar();emitir();});
    // Los que coincidieron con una pausa del lector visual se vuelven a leer al terminar la pausa (hasta dos veces).
    for(let vuelta=0;vuelta<2&&!detener&&valido(g);vuelta++){
     const pausados=hechos.filter(f=>f.vision_pausada&&f.file&&!f.documento_id&&f.estado!=='VALIDO');if(!pausados.length)break;
     c.esperando=pausados.length;emitir();
     const hasta=Date.now()+(root.PLATINUM_LECTURA_HIBRIDA?.pausaRestante?.()||0);
     while(Date.now()<hasta&&!detener&&valido(g))await new Promise(r=>setTimeout(r,Math.min(1000,Math.max(1,hasta-Date.now()))));
     await enParalelo(pausados,g,async f=>{await leer(f,g);c.esperando=Math.max(0,c.esperando-1);contar();emitir();});
     c.esperando=0;
    }
    if(valido(g))await resolverDependientes(g);
   }finally{contar();c.en_curso=false;c.sin_subir=c.total-c.procesados;c.detenida=detener&&c.sin_subir>0;c.deteniendo=false;detener=false;emitir();}
   return c;
  });}
  async function reanudar(id){return ejecutar(async()=>{const g=generacion;await releer(id,g);await resolverDependientes(g);});}
  async function releer(id,g){
   const f=estado.archivos.find(x=>x.id===id);if(!f)throw Error('Selecciona un archivo del periodo.');
   const a=await rpc('ABRIR',{archivo_id:id,...(f.contexto?{contexto:f.contexto}:{})});if(!valido(g))return;
   const {data,error}=await dep.storage.from('expedientes').download(a.ruta);if(error)throw Error(error.message);
   if(!valido(g))return;f.file=dep.archivo(data,a.datos.nombre);f.id=a.id;f.contexto=a.contexto;f.transcripciones=a.datos?.transcripciones||[];
   if(await dep.hash(new Uint8Array(await f.file.arrayBuffer()))!==a.huella)throw Error('La huella no corresponde al original.');
   if(!a.documento_id)await leer(f,g);else Object.assign(f,a,{estado:'ARCHIVADO'});
  }
  // Recuperación automática del periodo (una vez por archivo y sesión):
  // 1) XML ya registrados cuya evidencia fiscal nunca se verificó (p. ej. lector del servidor caído): se verifican;
  //    sin esa evidencia, el PDF del mismo UUID queda en «evidencia pendiente» y no puede registrarse.
  // 2) XML sin timbre leídos antes de aceptar el neto 0 de NOI: se releen del original archivado.
  // 3) Originales sin registrar cuyo resultado dependía de esa evidencia: se revalidan con su lectura guardada.
  const evidenciaPendiente=r=>r?.estado==='CONFLICTO'&&(r.fiscal_pendiente||/evidencia (?:aún|fiscal)/i.test(r.motivo||''));
  const sinTimbrePrevio=f=>!f.documento_id&&f.id&&(f.formato||f.datos?.formato)==='XML'&&!f.datos?.uuid&&!f.datos?.sin_timbre&&/sin timbre|Neto pendiente/i.test(f.datos?.resultado?.motivo||f.motivo||'');
  // 08/12/2026: lecturas detenidas sólo por NSS/CURP de apoyo (con RFC leído) se releen; las que el servidor marcó como
  // contradictorias por un NSS que no tiene 11 dígitos se revalidan con su lectura guardada.
  const soloApoyo=f=>!f.documento_id&&f.id&&Array.isArray(f.datos?.errores)&&f.datos.errores.length>0&&f.datos.errores.every(e=>/^(?:nss|curp):/i.test(String(e)))&&/^[A-ZÑ&]{4}\d{6}[A-Z0-9]{3}$/.test(String(f.datos?.rfc||'').toUpperCase());
  const nssIncompleto=f=>!f.documento_id&&f.id&&/Identificadores contradictorios/.test(f.datos?.resultado?.motivo||'')&&/^\d{1,10}$|^\d{12,}$/.test(String(f.datos?.nss||'').replace(/\D/g,''));
  const lecturaInterrumpida=f=>!f.documento_id&&f.id&&(f.lectura_interrumpida||(!f.datos?.desde&&transitorio({message:f.datos?.error||f.datos?.resultado?.motivo||''}))
   ||(f.estado==='CONFLICTO'&&!f.datos?.resultado&&!f.datos?.desde&&!f.datos?.error));
  // 15/12/2026: originales detenidos sólo por el concepto. Leídos con una regla anterior se releen una vez del original
  // (XML timbrados primero, luego constancias sin timbre y al final PDF, para que cada uno vea el respaldo del anterior);
  // leídos con la vigente y ya respaldados por otro original del periodo se revalidan sin descargar.
  const reglaConcepto=()=>root.PLATINUM_RESPALDO_RECIBO?.REGLA_CONCEPTO||null;
  const conceptoSinLeer=f=>!f.documento_id&&!!f.id&&/Concepto pendiente de lectura/.test(f.datos?.resultado?.motivo||f.motivo||'');
  const conceptoPrevio=f=>conceptoSinLeer(f)&&!!reglaConcepto()&&f.datos?.concepto_regla!==reglaConcepto();
  const conceptoRespaldado=f=>conceptoSinLeer(f)&&!conceptoPrevio(f)&&!!conceptoContexto(f);
  // 22/12/2026: XML detenidos sólo por un concepto que el original no declara (p. ej. finiquito que NOI timbró como nómina
  // ordinaria con sólo vacaciones y prima vacacional) con pago de su semana por el neto exacto según el servidor (conciliación
  // NOI o cheque físico no cancelado): se revalidan con su lectura guardada, sin descargar; quedan resueltos o con su motivo
  // real. Su PDF toma después el concepto del XML (respaldo XML_RESPALDO).
  // También los XML cuyo concepto tomado del pago ya no da el pago vigente (corregido o retirado): quedan al día.
  const conceptoPorPago=f=>!f.documento_id&&!!f.id&&f.concepto_por_pago===true&&((conceptoSinLeer(f)&&!conceptoPrevio(f))||f.datos?.concepto_fuente?.metodo==='PAGO_DE_LA_SEMANA');
  // El concepto tomado del pago no es una lectura del original: el servidor lo vuelve a resolver en cada lectura; si ya no lo
  // resuelve, la lectura local vuelve a quedar sin concepto (igual que la guardada).
  const sinConceptoPago=d=>{if(d?.concepto_fuente?.metodo!=='PAGO_DE_LA_SEMANA')return d;const {concepto_fuente,concepto_fundamento,...x}=d;
   const leido=concepto_fuente.concepto_leido;return {...x,concepto:leido&&!CONCEPTOS.includes(leido)?leido:'POR_CLASIFICAR'};};
  // PDF cuyo concepto tomó de su XML (XML_RESPALDO) cuando ese XML está por revalidarse (marcado) o ya trae otro concepto
  // (su concepto salió del pago de su semana y el pago cambió): no está listo; se revalida después de su XML.
  const xmlRespaldo=f=>formatoDe(f)==='PDF'&&f.datos?.concepto_fuente?.metodo==='XML_RESPALDO'&&f.datos.concepto_fuente.archivo_id
   ?(estado?.archivos||[]).find(x=>x.id===f.datos.concepto_fuente.archivo_id)||null:null;
  const respaldoVencido=f=>{if(f.documento_id||!f.id)return false;const x=xmlRespaldo(f);
   return !!x&&((x.concepto_por_pago===true&&!x.recuperado)||x.datos?.concepto!==f.datos.concepto);};
  // El PDF sigue a su XML cuando el concepto de éste salió del pago de su semana: sin el XML registrado (o con otro concepto)
  // no se registra con un concepto que el servidor ya no sostiene.
  const ESPERA_XML='Su XML (concepto por el pago de su semana) no está registrado o cambió de concepto; confírmalo primero';
  const esperaXml=f=>{const x=xmlRespaldo(f);return !!x&&!x.documento_id&&(respaldoVencido(f)||x.datos?.concepto_fuente?.metodo==='PAGO_DE_LA_SEMANA');};
  const sinRespaldo=d=>{const {concepto_fuente,concepto_fundamento,...x}=d;return {...x,concepto:'POR_CLASIFICAR'};};
  // El servidor sólo acepta el concepto tomado del XML mientras un XML del mismo UUID lo sostiene; si no, guarda sin concepto.
  const sinRespaldoRechazado=(d,v)=>d?.concepto_fuente?.metodo==='XML_RESPALDO'&&/^Concepto pendiente de lectura/.test(v?.motivo||'')?sinRespaldo(d):d;
  // Originales cuya lectura visual coincidió con una pausa del servicio: se releen al recuperar el periodo.
  const visionPausada=f=>!f.documento_id&&!!f.id&&f.estado!=='VALIDO'&&f.datos?.resultado?.estado!=='VALIDO'
   &&(f.vision_pausada===true||(f.datos?.avisos_hibridos||[]).some(x=>/^Gemini está temporalmente en pausa/.test(String(x))));
  const ordenLectura=f=>formatoDe(f)==='XML'?(f.datos?.uuid?0:1):2;
  function pendientesRecuperacion(){
   const a=estado?.archivos||[];
   return{fiscal:a.filter(f=>f.fiscal_pendiente&&f.documento_id&&!f.recuperado),
    relectura:a.filter(f=>(sinTimbrePrevio(f)||lecturaInterrumpida(f)||soloApoyo(f)||conceptoPrevio(f)||visionPausada(f))&&!f.recuperado).sort((x,y)=>ordenLectura(x)-ordenLectura(y)),
    revalidar:a.filter(f=>!f.documento_id&&f.id&&(evidenciaPendiente(f.datos?.resultado)||nssIncompleto(f)||conceptoRespaldado(f)||conceptoPorPago(f)||respaldoVencido(f))&&!f.recuperado)
     .sort((x,y)=>ordenLectura(x)-ordenLectura(y))};
  }
  // Revalida con su lectura guardada (sin descargar el original); si otro original del periodo ya respalda su concepto, lo incorpora.
  async function revalidar(f,g){
   const vencido=respaldoVencido(f),{resultado,...guardada}=f.datos||{},lectura=vencido?sinRespaldo(guardada):guardada;
   const respaldo=vencido?conceptoContexto({...f,datos:lectura}):conceptoSinLeer(f)?conceptoContexto(f):null;
   const v=await conReintento(()=>rpc('LECTURA',{archivo_id:f.id,lectura:{...lectura,...(respaldo||{})},...(f.contexto?{contexto:f.contexto}:{})}),g);
   // El servidor devuelve el concepto que resolvió por el pago de la semana: la lectura local queda igual a la guardada.
   f.datos=sinRespaldoRechazado({...(v?.concepto_resuelto?lectura:sinConceptoPago(lectura)),...(respaldo||{}),...(v?.concepto_resuelto||{}),resultado:v},v);if(v?.trabajador_id)f.trabajador_id=v.trabajador_id;
   if(f.estado==='REVISAR'&&v?.estado){f.estado=v.estado;f.motivo=v.motivo||'';}
   return v;
  }
  // Tras leer o releer: originales del periodo cuyo concepto dependía de éste (PDF del mismo UUID, constancia del finiquito).
  async function resolverDependientes(g){
   for(const f of (estado?.archivos||[]).filter(conceptoRespaldado)){
    if(!valido(g))return;
    try{await revalidar(f,g);}catch(e){if(!valido(g))return;f.motivo=e.message;}
    emitir();
   }
  }
  async function recuperar(g){
   const p=pendientesRecuperacion(),total=p.fiscal.length+p.relectura.length+p.revalidar.length;
   if(!total||!estado.escritura)return estado.recuperacion||null;
   detener=false;const r=estado.recuperacion={total,procesados:0,verificados:0,releidos:0,revalidados:0,pendientes:[],en_curso:true};emitir();
   const anotar=(f,m)=>{r.pendientes.push({id:f.id,nombre:nombreDe(f),motivo:m});};
   try{
    const cola=[...p.fiscal];
    const trabajador=async()=>{for(let f;(f=cola.shift());){
     if(!valido(g)||detener)return;f.recuperado=true;
     try{await verificar(f);if(f.estado==='VERIFICADO'){f.fiscal_pendiente=false;r.verificados++;}else anotar(f,f.motivo||'Evidencia fiscal sin verificar ('+(f.estado||'sin estado')+')');}
     catch(e){anotar(f,e.message);}
     r.procesados++;emitir();
    }};
    await Promise.all(Array.from({length:Math.min(CONCURRENCIA,cola.length)},trabajador));
    for(const f of p.relectura){if(!valido(g)||detener)break;f.recuperado=true;try{await conReintento(()=>releer(f.id,g),g);if(f.estado==='VALIDO')r.releidos++;else anotar(f,f.motivo||'Relectura pendiente de revisión');}catch(e){anotar(f,e.message);}r.procesados++;emitir();}
    // Originales que quedaron respaldados por lo que se acaba de releer (p. ej. el PDF tras su XML).
    const extra=(estado.archivos||[]).filter(f=>conceptoRespaldado(f)&&!f.recuperado&&!p.revalidar.includes(f));r.total+=extra.length;
    // Hasta punto fijo: lo revalidado puede respaldar a otros originales (el PDF tras su XML resuelto por el pago de su semana,
    // la constancia en cero tras su finiquito), también los que se releyeron antes en esta recuperación. Cada original se
    // revalida una sola vez por recuperación.
    const hechos=new Set();
    for(let cola=[...p.revalidar,...extra];cola.length&&valido(g)&&!detener;){
     for(const f of cola){
      if(!valido(g)||detener)break;f.recuperado=true;hechos.add(f);
      // Lo anotado al releerlo en esta misma recuperación queda sustituido por esta revalidación.
      r.pendientes=r.pendientes.filter(x=>x.id!==f.id);
      try{
       const v=await revalidar(f,g);
       if(v?.estado==='VALIDO')r.revalidados++;else anotar(f,v?.motivo||'Revisión pendiente');
      }catch(e){anotar(f,e.message);}
      r.procesados++;emitir();
     }
     cola=(estado.archivos||[]).filter(f=>(conceptoRespaldado(f)||respaldoVencido(f))&&!hechos.has(f));r.total+=cola.length;
    }
   }finally{r.en_curso=false;r.detenida=detener&&r.procesados<r.total;r.deteniendo=false;detener=false;emitir();}
   return r;
  }
  // Registro documental de un original: misma llamada y validaciones de servidor para la confirmación individual y la global.
  async function registrar(f){const r=await rpc('REGISTRAR',{archivo_id:f.id,confirmado:true,concepto:f.datos?.concepto||null,...(f.contexto?{contexto:f.contexto}:{})});Object.assign(f,r);
   // Concepto resuelto (o cambiado) por el pago de su semana al registrar: la lectura local queda igual a la guardada.
   if(r?.concepto_resuelto)f.datos={...f.datos,...r.concepto_resuelto};
   // La ficha del trabajador vuelve a consultar su expediente canónico (incluye este registro).
   if(f.documento_id)root.PLATINUM_FICHA?.documentosCambiaron?.([f.trabajador_id,r?.trabajador_id]);return r;}
  async function confirmar(id){return ejecutar(async()=>{
   const f=estado.archivos.find(x=>x.id===id);if(!f)throw Error('Archivo no disponible.');
   if(!f.documento_id&&esperaXml(f))throw Error(ESPERA_XML+'.');
   await registrar(f);
   // XML sin timbre con neto 0: constancia sin efecto fiscal; no hay timbre que verificar.
   if(f.documento_id&&!f.datos?.sin_timbre)await verificar(f);emitir();return f;
  });}
  // Confirmación global: sólo registros listos; PDF y XML del mismo UUID forman un grupo (XML primero → una sola representación del CFDI).
  const CONCURRENCIA=3,txt=x=>String(x??'').trim(),uuidDe=f=>txt(f.datos?.uuid||f.uuid_fiscal).toUpperCase()||null;
  const nombreDe=f=>f.datos?.nombre||f.file?.name||'Original';
  function clasificar(f){
   if(f.documento_id)return{categoria:'REGISTRADO',motivo:'Registro documental existente'};
   const r=f.datos?.resultado,motivo=f.motivo||r?.motivo||f.datos?.motivo;
   if(f.estado==='FALLO')return{categoria:'ERROR',motivo:motivo||'No se completó'};
   if(!f.id||['RECIBIENDO','PENDIENTE'].includes(f.estado))return{categoria:'LECTURA',motivo:motivo||'Lectura pendiente'};
   if(respaldoVencido(f))return{categoria:'LECTURA',motivo:'Su concepto venía de su XML, que se está revalidando o cambió; usa «Recuperar lecturas»'};
   if(f.estado==='VALIDO'||(f.estado==='CONFLICTO'&&r?.estado==='VALIDO'))return{categoria:'LISTO'};
   if((f.lectura?.pendientes||[]).length||(f.estado==='CONFLICTO'&&!r))return{categoria:'LECTURA',motivo:motivo||'Lectura pendiente'};
   return{categoria:'DISCREPANCIA',motivo:motivo||'Revisión pendiente'};
  }
  const firma=f=>['trabajador_id','neto','desde','hasta','concepto'].map(k=>txt(k==='trabajador_id'?f.trabajador_id||f.datos?.resultado?.trabajador_id:f.datos?.[k])).join('|');
  // 29/12/2026: el mismo folio fiscal en otra persona, u otro folio de la misma persona, fechas y concepto (posible doble
  // timbrado), contando lo ya registrado. No entra al lote; se confirma uno por uno leyendo el aviso (sustitución o pago aparte).
  // PDF y XML del mismo folio siguen siendo un solo comprobante.
  const personaDe=f=>txt(f.trabajador_id||f.datos?.resultado?.trabajador_id);
  const mismoPago=f=>[personaDe(f),...['desde','hasta','concepto'].map(k=>txt(f.datos?.[k]))].join('|');
  function choques(){
   const folio=new Map(),pago=new Map(),poner=(m,k,f)=>m.has(k)?m.get(k).push(f):m.set(k,[f]),mapa=new Map();
   const con=(estado?.archivos||[]).filter(f=>uuidDe(f)&&personaDe(f)&&['REGISTRADO','LISTO'].includes(clasificar(f).categoria));
   for(const f of con){poner(folio,uuidDe(f),f);poner(pago,mismoPago(f),f);}
   const cual=x=>`«${nombreDe(x)}» (${x.documento_id?'ya registrado':'sin confirmar'}, folio que empieza con ${uuidDe(x).slice(0,8)})`;
   for(const f of con)if(f.id&&!f.documento_id){
    const otra=folio.get(uuidDe(f)).find(x=>personaDe(x)!==personaDe(f)),doble=pago.get(mismoPago(f)).filter(x=>uuidDe(x)!==uuidDe(f)).sort((a,b)=>!!b.documento_id-!!a.documento_id)[0];
    if(otra)mapa.set(f.id,`El mismo folio fiscal está en el original de otra persona: ${cual(otra)}. Un folio pertenece a una sola persona`);
    else if(doble)mapa.set(f.id,`Esta persona tiene otro timbrado con las mismas fechas y concepto: ${cual(doble)}. Revisa si se timbró dos veces`);
   }
   return mapa;
  }
  function resumen(excluir=[]){
   const dobles=choques(),fuera=new Set(excluir),excluidos={LECTURA:[],DISCREPANCIA:[],ERROR:[],DUPLICADO:[]},grupos=new Map(),listos=[];let registrados=0,omitidos=0;
   for(const f of estado?.archivos||[]){
    const c=clasificar(f);if(c.categoria==='REGISTRADO'){registrados++;continue;}
    if(c.categoria!=='LISTO'){excluidos[c.categoria].push({id:f.id||null,nombre:nombreDe(f),motivo:c.motivo});continue;}
    if(dobles.has(f.id)){excluidos.DUPLICADO.push({id:f.id,nombre:nombreDe(f),motivo:dobles.get(f.id)+'; si es correcto, confírmalo con el botón de su renglón'});continue;}
    if(fuera.has(f.id)){omitidos++;continue;}
    const u=uuidDe(f),k=u||'ID:'+f.id;if(!grupos.has(k))grupos.set(k,[]);grupos.get(k).push(f);
   }
   const lista=[];
   for(const [k,g] of grupos){
    if(g.length>1&&new Set(g.map(firma)).size>1){for(const f of g)excluidos.DUPLICADO.push({id:f.id,nombre:nombreDe(f),motivo:'Mismo UUID con identidad, periodo, concepto o importe distintos; revisa cada original'});continue;}
    const vistos=new Set(),grupo=[];
    for(const f of [...g].sort((a,b)=>(a.formato==='XML'?0:1)-(b.formato==='XML'?0:1))){
     const fmt=f.formato||nombreDe(f).split('.').pop().toUpperCase();
     if(vistos.has(fmt)){excluidos.DUPLICADO.push({id:f.id,nombre:nombreDe(f),motivo:'Otro '+fmt+' del mismo UUID ya está en el lote; se conserva el primero'});continue;}
     vistos.add(fmt);grupo.push(f.id);listos.push(f.id);
    }
    lista.push(grupo);
   }
   return{listos,grupos:lista,cfdi:lista.length,excluidos,registrados,omitidos};
  }
  const totales=l=>{const t={CONFIRMADO:0,YA_EXISTENTE:0,FALLIDO:0,PENDIENTE:0,total:0,procesados:0};for(const x of Object.values(l.filas)){t.total++;t[x.estado==='PROCESANDO'?'PENDIENTE':x.estado]++;if(!['PENDIENTE','PROCESANDO'].includes(x.estado))t.procesados++;}return t;};
  const sinPermiso=e=>e?.code==='42501'||/permiso|cuenta operativa|sesi[oó]n/i.test(e?.message||'');
  let loteEnCurso=null;
  function confirmarLote(excluir=[]){return loteEnCurso||=lote(()=>resumen(excluir),false).finally(()=>{loteEnCurso=null;});}
  function reintentarFallidos(){return loteEnCurso||=lote(null,true).finally(()=>{loteEnCurso=null;});}
  function lote(plan,soloFallidos){return ejecutar(async()=>{
   const g=generacion,usuario=dep.usuario?.()??null;
   if(soloFallidos&&!estado.lote)throw Error('No hay un lote previo para reintentar.');
   if(!soloFallidos){await recuperar(g);if(!valido(g))throw Error('La sesión o el periodo cambió; vuelve a cargar el contexto.');}
   const l=soloFallidos?estado.lote:(estado.lote={id:'L'+(++secuenciaLote),filas:{},excluidos:null,detenido:null});
   const ids=soloFallidos?Object.keys(l.filas).filter(id=>l.filas[id].estado==='FALLIDO'):null;
   const p=soloFallidos?null:plan();
   if(p){l.excluidos=p.excluidos;l.cfdi=p.cfdi;for(const id of p.listos)l.filas[id]={estado:'PENDIENTE',nombre:nombreDe(estado.archivos.find(f=>f.id===id))};}
   for(const id of ids||[])l.filas[id]={...l.filas[id],estado:'PENDIENTE',motivo:null};
   l.detenido=null;l.en_curso=true;l.totales=totales(l);emitir();
   const detener=m=>{if(!l.detenido)l.detenido=m;};
   const vigente=()=>{if(!valido(g))detener('La sesión o el periodo cambió; el lote se detuvo sin mezclar resultados.');else if(usuario!=null&&dep.usuario?.()!==usuario)detener('La sesión cambió; el lote se detuvo.');return !l.detenido;};
   try{
    // Revalida contexto, permisos y versiones antes de confirmar.
    const srv=await rpc('CONTEXTO');if(!vigente())return l;
    if(!srv.escritura)detener('Tu cuenta ya no tiene permiso de escritura en este centro.');
    else if(JSON.stringify(srv.contexto)!==JSON.stringify(estado.contexto))detener('El periodo del servidor cambió; vuelve a cargar el contexto.');
    if(l.detenido)return l;
    const remoto=new Map((srv.archivos||[]).map(a=>[a.id,a]));
    const contextos=new Map(estado.archivos.filter(f=>f.contexto&&JSON.stringify(f.contexto)!==JSON.stringify(estado.contexto)).map(f=>[JSON.stringify(f.contexto),f.contexto]));
    for(const contexto of contextos.values()){
     const otro=await rpc('CONTEXTO',{contexto});if(!vigente())return l;
     if(!otro.escritura){detener('No tienes permiso de escritura en uno de los periodos detectados.');return l;}
     for(const a of otro.archivos||[])remoto.set(a.id,a);
    }
    const grupos=(p?p.grupos:[ids]).map(gr=>gr.filter(id=>l.filas[id]?.estado==='PENDIENTE'));
    for(const gr of grupos)for(const id of [...gr]){
     const a=remoto.get(id),f=estado.archivos.find(x=>x.id===id),fila=l.filas[id];
     const cambio=a&&['uuid','neto','desde','hasta','concepto'].some(k=>f.datos?.[k]!=null&&a.datos?.[k]!=null&&txt(f.datos[k])!==txt(a.datos[k]));
     if(!a)Object.assign(fila,{estado:'PENDIENTE',motivo:'El original ya no pertenece a este periodo; vuelve a cargar el contexto.'});
     else if(a.documento_id){Object.assign(f,{documento_id:a.documento_id,estado:'ARCHIVADO'});Object.assign(fila,{estado:'YA_EXISTENTE',motivo:'Registrado en otra sesión'});}
     else if(cambio||a.datos?.resultado?.estado!=='VALIDO')Object.assign(fila,{estado:'PENDIENTE',motivo:'La lectura cambió o ya no está lista: '+(a.datos?.resultado?.motivo||'vuelve a revisarla')});
     else continue;
     gr.splice(gr.indexOf(id),1);
    }
    l.totales=totales(l);emitir();
    const cola=grupos.filter(gr=>gr.length);
    const procesar=async id=>{
     const f=estado.archivos.find(x=>x.id===id),fila=l.filas[id];fila.estado='PROCESANDO';emitir();
     if(esperaXml(f)){Object.assign(fila,{estado:'PENDIENTE',motivo:ESPERA_XML});return;}
     try{
      let intentos=0;const r=await conReintento(()=>{intentos++;return registrar(f);},g);
      if(!f.documento_id)Object.assign(fila,{estado:'PENDIENTE',motivo:r.motivo||'El servidor no lo consideró listo ('+(r.estado||'sin estado')+')'});
      // Tras un reintento, «ya registrado» es el registro de este mismo lote cuya respuesta se perdió.
      else if(!r.vinculacion&&intentos>1)Object.assign(fila,{estado:'CONFIRMADO',motivo:'Respuesta recuperada del servidor'});
      else Object.assign(fila,{estado:r.vinculacion?'CONFIRMADO':'YA_EXISTENTE',motivo:null});
     }catch(e){
      if(sinPermiso(e)){Object.assign(fila,{estado:'PENDIENTE',motivo:e.message});detener(e.message);return;}
      // Respuesta perdida: comprueba si el registro sí ocurrió antes de marcar fallo (REGISTRAR es idempotente).
      let a=null;if(valido(g))try{a=await rpc('ABRIR',{archivo_id:id,...(f.contexto?{contexto:f.contexto}:{})});}catch{}
      if(a?.documento_id){Object.assign(f,{documento_id:a.documento_id,estado:'ARCHIVADO'});Object.assign(fila,{estado:'CONFIRMADO',motivo:'Respuesta recuperada del servidor'});}
      else{Object.assign(fila,{estado:'FALLIDO',motivo:e.message});return;}
     }
     if(f.documento_id&&!f.datos?.sin_timbre&&valido(g))try{await verificar(f);}catch(e){fila.aviso='Evidencia fiscal pendiente: '+e.message;}
    };
    const trabajador=async()=>{for(let gr;(gr=cola.shift());)for(const id of gr){if(!vigente()){for(const x of gr)if(l.filas[x].estado==='PENDIENTE')l.filas[x].motivo=l.detenido;break;}await procesar(id);l.totales=totales(l);emitir();}};
    await Promise.all(Array.from({length:Math.min(CONCURRENCIA,cola.length)},trabajador));
    if(l.detenido)for(const x of Object.values(l.filas))if(x.estado==='PENDIENTE'&&!x.motivo)x.motivo=l.detenido;
    return l;
   }finally{l.en_curso=false;l.totales=totales(l);}
  });}
  async function verificar(f){
   const p={obra_id:estado.obra_id,documento_id:f.documento_id};
   const llamada=async accion=>{const r=await dep.rpc('control_revision_recibo',{p_accion:accion,p_datos:p});if(r.error)throw Error(r.error.message);return r.data;};
   const preparado=await llamada('PREPARAR');
   if(preparado.estado==='LISTO'){
    const resultado=await dep.verificar({lote_id:preparado.lote_id,token:preparado.token,individual:true,huella:f.huella,transcripciones:f.transcripciones||f.datos?.transcripciones||[]});
    const final=await llamada('ESTADO');Object.assign(f,final);
    if(resultado.error&&final.estado!=='VERIFICADO')f.motivo=final.motivo||resultado.error.message;
   }else Object.assign(f,preparado);
   return f;
  }
  // Original subido en un periodo que no contiene sus fechas: el servidor lo reubica al periodo del
  // calendario del centro que sí las contiene (sin volver a subirlo y sólo si aún no está registrado).
  async function reubicar(id){return ejecutar(async()=>{
   if(!estado.archivos.some(x=>x.id===id))throw Error('Selecciona un archivo del periodo.');
   const f=estado.archivos.find(x=>x.id===id);return rpc('REUBICAR',{archivo_id:id,...(f.contexto?{contexto:f.contexto}:{})});
  });}
  async function vincular(id,cierre_id,confirmado=false){return ejecutar(async()=>{const f=estado.archivos.find(x=>x.id===id);return rpc(confirmado?'VINCULAR':'PROPONER_VINCULOS',{archivo_id:id,cierre_id,confirmado,...(f?.contexto?{contexto:f.contexto}:{})});});}
  async function completar(id,k,literal,ia=false){return ejecutar(async()=>{
   const g=generacion,f=estado.archivos.find(x=>x.id===id),region=f?.lectura?.pendientes?.[k]?.region;
   if(!region)throw Error('Relee el original para aislar el campo pendiente.');
   if(ia){
    literal=await root.PLATINUM_LECTURA_ASISTIDA.leer({usuario:dep.usuario?.()||'',obra_id:estado.obra_id,huella:f.huella,region},dep.fragmento,progreso=>{f.asistencia=progreso;emitir();});
   }
   if(!valido(g))return;const evidencia={region,literal};dep.incorporar(f,evidencia);(f.transcripciones??=[]).push(evidencia);await lecturaGuardar(f,g);
  });}
  async function resolverVisual(id,datos=null){return ejecutar(async()=>{
   const f=estado.archivos.find(f=>f.id===id);if(!f?.region_recuperacion_id||!f.lectura)throw Error('Relee el original para recuperar su región');
   const {data,error}=await dep.rpc('control_region_recibo',{p_accion:datos?'TRANSCRIBIR':'CONFIRMAR',p_datos:{id:f.region_recuperacion_id,confirmado:true,...(datos?{datos}:{})}});
   if(error)throw Error(error.message);
   const r=root.PLATINUM_LECTURA_HIBRIDA.aplicarVisual(f.lectura,data.datos,{metodo:data.metodo,region_id:data.id,original_huella:f.huella,imagen_huella:data.imagen_sha,pagina:data.pagina,region:data.region,confirmado:true,resultado:'CONFIRMADO_POR_USUARIO'},root.PLATINUM_RESPALDO_RECIBO);
   if(r.conflicto)throw Error(r.conflicto);dep.actualizar?.(f);return lecturaGuardar(f,generacion);
  });}
  return Object.freeze({abrir,subir,detener:detenerCarga,reanudar,recuperar:()=>ejecutar(()=>recuperar(generacion)),pendientesRecuperacion:()=>{const p=pendientesRecuperacion();return p.fiscal.length+p.relectura.length+p.revalidar.length;},reubicar,confirmar,resumen,choques,confirmarLote,reintentarFallidos,vincular,completar,resolverVisual,verificar:id=>ejecutar(()=>verificar(estado.archivos.find(f=>f.id===id))),estado:()=>estado,ocupado:()=>ocupado,cerrar:()=>{cerrado=true;generacion++;for(const f of estado?.archivos||[])if(f.imagen_url)URL.revokeObjectURL(f.imagen_url);}});
 }
 root.PLATINUM_RECIBOS_CONTEXTO=Object.freeze({crear});
})(window);
