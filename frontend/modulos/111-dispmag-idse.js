/* DISPMAG para IDSE (2026-12-23): el TXT que se sube en IDSE → «Cargar archivo DISPMAG». Un archivo por tipo de movimiento
   —08 alta o reingreso, 02 baja, 07 modificación de salario— y por registro patronal. Sustituye al Excel de altas y bajas
   (100), que IDSE no acepta. Qué movimientos hubo y en qué semana lo calcula PLATINUM_IDSE (100).
   Formato: registros de 168 posiciones del IMSS («Estructura de los movimientos afiliatorios», DISPMAG), con las reglas de
   las plantillas de la empresa (nombres sin acentos pero con Ñ, punto, guión y apóstrofo; UMF y guía vacías = espacios; pie
   con 00001) y cotejado con los archivos .DAT que genera NOI 11. Renglones con CRLF y un byte por carácter (Windows-1252).
   Sólo lectura: no cambia fichas, salarios ni estados IMSS. Lo único que guarda, en este navegador y por registro patronal,
   son los datos que la ficha no tiene (tipo de trabajador, de salario, jornada, UMF y guía). */
(function(root){
 'use strict';
 /* ---------------- Formato (puro: sin DOM ni red) ---------------- */
 const LARGO=168,PIE='00001',CON_ACUSE='Ya tiene acuse';
 const TIPOS=Object.freeze({
  ALTAS:Object.freeze({codigo:'08',evento:'ALTA',acuses:['ALTA','REINGRESO']}),
  BAJAS:Object.freeze({codigo:'02',evento:'BAJA',acuses:['BAJA']}),
  MODIFICACIONES:Object.freeze({codigo:'07',evento:'MODIFICACION',acuses:['MODIFICACION SALARIAL']})
 });
 /* Filtros de la pantalla. Alta y reingreso son el mismo movimiento para IDSE (08): se ven y descargan juntos o por separado. */
 const FILTROS=Object.freeze({
  ALTAS_REINGRESOS:Object.freeze({tipo:'ALTAS',texto:'Altas y reingresos',uno:'alta o reingreso',varios:'altas y reingresos'}),
  ALTAS:Object.freeze({tipo:'ALTAS',subtipo:'ALTA',texto:'Sólo altas',uno:'alta',varios:'altas'}),
  REINGRESOS:Object.freeze({tipo:'ALTAS',subtipo:'REINGRESO',texto:'Sólo reingresos',uno:'reingreso',varios:'reingresos'}),
  BAJAS:Object.freeze({tipo:'BAJAS',texto:'Bajas',uno:'baja',varios:'bajas'}),
  MODIFICACIONES:Object.freeze({tipo:'MODIFICACIONES',texto:'Salario',uno:'modificación de salario',varios:'modificaciones de salario'}),
  AJUSTE:Object.freeze({tipo:'MODIFICACIONES',texto:'Ajuste de salarios',uno:'modificación de salario',varios:'modificaciones de salario'})
 });
 const TRABAJADOR=[['1','Permanente'],['2','Eventual'],['3','Eventual de la construcción'],['4','Eventual del campo']];
 const SALARIO=[['0','Fijo'],['1','Variable'],['2','Mixto']];
 const JORNADA=[['0','Semana normal'],['1','1 día'],['2','2 días'],['3','3 días'],['4','4 días'],['5','5 días'],['6','Menos de 8 horas']];
 const CAUSAS=[['1','Término de contrato'],['2','Separación voluntaria'],['3','Abandono de empleo'],['4','Defunción'],['5','Clausura'],['6','Otra'],['7','Ausentismo'],['8','Rescisión de contrato'],['9','Jubilación'],['A','Pensión']];
 // Motivos de baja de la plataforma (29) con causa equivalente en el IMSS. «Mutuo acuerdo» no la tiene: se elige.
 const CAUSA_DE_MOTIVO={'RENUNCIA VOLUNTARIA':'2','TERMINO DE CONTRATO U OBRA':'1','ABANDONO DE TRABAJO':'3','DESPIDO JUSTIFICADO (ART. 47 LFT)':'8','DEFUNCION':'4','OTRO':'6'};
 const digitos=v=>String(v??'').replace(/\D/g,'');
 const izq=(v,n)=>String(v??'').slice(0,n).padEnd(n,' ');
 const der=(v,n)=>String(v??'').padStart(n,'0');
 const blanco=n=>' '.repeat(n);
 const ddmmaaaa=iso=>iso.slice(8,10)+iso.slice(5,7)+iso.slice(0,4);
 function nombreImss(v){
  return String(v??'').normalize('NFC').replace(/[’‘´`]/g,"'").replace(/[–—]/g,'-').replace(/[Ññ]/g,'\u0001').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase()
   .replace(/\u0001/g,'Ñ').replace(/[^A-ZÑ0-9 .'-]/g,' ').replace(/\s+/g,' ').trim();
 }
 /* Un movimiento. Baja: salario, tipo y jornada en ceros y sin CURP; sólo el alta lleva UMF. */
 function registro(tipo,d){
  const t=TIPOS[tipo];if(!t)throw Error('Tipo de movimiento no válido.');
  const baja=tipo==='BAJAS';
  const l=izq(d.registro,11)+der(d.nss,11)+izq(d.paterno,27)+izq(d.materno,27)+izq(d.nombres,27)
   +(baja?'0'.repeat(15):der(Math.round(d.sdi*100),6)+blanco(6)+d.trabajador+d.salario+d.jornada)
   +ddmmaaaa(d.fecha)+(tipo==='ALTAS'&&d.umf?der(d.umf,3):blanco(3))+blanco(2)+t.codigo
   +(d.guia?der(d.guia,5):blanco(5))+izq(d.clave,10)+(baja?d.causa+blanco(18):' '+izq(d.curp,18))+'9';
  if(l.length!==LARGO)throw Error('El renglón de '+[d.paterno,d.nombres].join(' ')+' mide '+l.length+' posiciones en vez de '+LARGO+'.');
  return l;
 }
 const pie=n=>'*'.repeat(13)+blanco(43)+der(n,6)+blanco(71)+PIE+blanco(29)+'9';
 const contenido=(tipo,datos)=>[...datos.map(d=>registro(tipo,d)),pie(datos.length)].join('\r\n')+'\r\n';
 function bytes(texto){
  const b=new Uint8Array(texto.length);
  for(let i=0;i<texto.length;i++){const c=texto.charCodeAt(i);if(c>255)throw Error('Carácter no admitido en el archivo: '+texto[i]);b[i]=c;}
  return b;
 }
 const N=()=>root.PLATINUM_IDSE;
 const textoError=e=>root.textoError?.(e)??String(e?.message??e??'');
 function nombreTxt(filtro,rp,obra,semana,vigencia){return ['DISPMAG',filtro,rp,N().limpiar(obra?.nombre),...(vigencia?[vigencia]:[String(semana.ejercicio),N().rotuloArchivo(semana)])].filter(Boolean).join('_')+'.txt';}
 /* Límites del SDI con los valores fiscales de la plataforma: tope de 25 UMA y mínimo con prestaciones de ley (factor 1.0493).
    limitesDe: los de la fecha del movimiento; faltan dice qué valor de ese año todavía no se captura (se usa el último). */
 function limites(f){const c=v=>Math.round(v*100)/100;return {tope:c(Number(f.uma)*25),minimo:c(Number(f.sm)*1.0493)};}
 function limitesDe(fecha){
  const f=FISC(fecha),v=k=>vigenciaFiscal(k,fecha)?.valor;
  return {...limites({uma:v('UMA')??f.uma,sm:v('SM_GENERAL')??f.sm}),anio:f.anio,faltan:[['SM_GENERAL','salario mínimo'],['UMA','UMA']].filter(([k])=>v(k)==null).map(x=>x[1])};
 }
 const festivo=f=>{try{return root.PLATINUM_JORNADA.descansosObligatorios(f.slice(0,4)).some(d=>d.fecha===f);}catch(e){return false;}};
 function diaHabilSiguiente(iso){const d=new Date(iso+'T00:00:00Z');do d.setUTCDate(d.getUTCDate()+1);while([0,6].includes(d.getUTCDay())||festivo(d.toISOString().slice(0,10)));return d.toISOString().slice(0,10);}
 const pesos=n=>'$'+Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
 /* Revisa un movimiento con las opciones del archivo y lo editado en su renglón. lim: límites del SDI, o cómo obtenerlos por fecha. errores: no entra al TXT. avisos: entra.
    fuera: motivo por el que se propone sin marcar. episodios: altas y bajas de la persona, por fecha. salidas: con qué SDI y fecha salió
    en los TXT del ajuste (116), porque el acuse archivado no dice de qué importe fue. */
 function fueraDeEpisodio(fecha,episodios){
  const u=episodios.filter(e=>e.fecha<=fecha).pop(),texto=N().fechaTexto;
  return u?u.tipo==='BAJA'&&u.fecha<fecha?'Posterior a su baja del '+texto(u.fecha):'':episodios[0]?.tipo==='ALTA'?'Anterior a su ingreso del '+texto(episodios[0].fecha):'';
 }
 function revisar(tipo,m,{op={},ed={},hoy,lim,acuses=[],otrasFechas=new Set(),episodios=[],salidas=[]}){
  const {fechaValida,fechaTexto,importeSDI}=N(),errores=[],avisos=[],t=TIPOS[tipo];
  let paterno=nombreImss(m.primer_apellido),materno=nombreImss(m.segundo_apellido);
  if(!paterno&&materno){paterno=materno;materno='';} // el IMSS pide el apellido único en «paterno»
  const d={registro:m.registro||'',nss:digitos(m.nss),paterno,materno,nombres:nombreImss(m.nombres),fecha:ed.fecha??(tipo==='MODIFICACIONES'&&op.fecha||m.fecha||''),
   guia:digitos(op.guia),clave:String(m.numero??''),sdi:importeSDI(m.sdi),curp:String(m.curp||'').toUpperCase().replace(/[^A-Z0-9]/g,''),
   trabajador:ed.trabajador??op.trabajador??'',salario:op.salario??'0',jornada:op.jornada??'0',umf:digitos(ed.umf??op.umf),causa:ed.causa??CAUSA_DE_MOTIVO[String(m.motivo_baja||'').trim().toUpperCase()]??''};
  if(!/^[A-Z0-9]{11}$/.test(d.registro))errores.push(d.registro?'Registro patronal sin 11 caracteres':'Falta el registro patronal');
  if(!/^\d{11}$/.test(d.nss))errores.push(d.nss?'NSS sin 11 dígitos':'Falta el NSS');
  else if(typeof nssDigitoOk==='function'&&!nssDigitoOk(d.nss))avisos.push('Revisa el NSS: su dígito verificador no corresponde');
  if(!d.paterno)errores.push('Falta el apellido');if(!d.nombres)errores.push('Falta el nombre');
  if([d.paterno,d.materno,d.nombres].some(x=>x.length>27))avisos.push('Nombre recortado a 27 letras');
  const fechaOk=fechaValida(d.fecha)&&d.fecha>='2000-01-01'&&d.fecha<='2100-12-31';
  if(typeof lim==='function')lim=lim(fechaOk?d.fecha:hoy);
  if(!fechaOk)errores.push(!fechaValida(d.fecha)?'Falta la fecha':'Revisa el año de la fecha'); // «26» se captura como 0026
  if(tipo==='BAJAS'){if(!CAUSAS.some(c=>c[0]===d.causa))errores.push('Elige la causa');}
  else{
   if(!d.sdi)errores.push('Falta el SDI');
   else if(d.sdi>lim.tope){avisos.push('Va con el tope de '+pesos(lim.tope)+': su ficha tiene '+pesos(d.sdi));d.sdi=lim.tope;}
   else if(d.sdi<lim.minimo&&d.jornada==='0')avisos.push('SDI menor al mínimo de '+pesos(lim.minimo));
   if(!TRABAJADOR.some(c=>c[0]===d.trabajador))errores.push('Elige el tipo de trabajador');
   if(d.curp&&!/^[A-Z0-9]{18}$/.test(d.curp))errores.push('CURP sin 18 caracteres');
  }
  // Los campos aceptan espacios («14 400»): se revisa lo que quedó, no lo que se tecleó.
  if(d.guia.length>5)errores.push('La guía lleva hasta 5 dígitos');if(tipo==='ALTAS'&&d.umf.length>3)errores.push('La UMF lleva hasta 3 dígitos');
  let fuera='';
  {let suyos=acuses.filter(a=>t.acuses.includes(String(a.subtipo||'').trim().toUpperCase())).map(a=>({f:String(a.fecha_doc||'').slice(0,10),archivado:a.created_at})).filter(a=>fechaValida(a.f)&&!(m.llego&&a.f<m.llego))
    .map(a=>{const h=salidas.findLast(h=>h.fecha===a.f&&Date.parse(h.t)<=Date.parse(a.archivado)),suyo=!!h&&Math.abs(h.sdi-d.sdi)<.015;return {...a,suyo,ajeno:h&&!suyo?h:null};});
   // Un acuse con fecha posterior a la del aumento, de otro importe o sin saberse de cuál: en el IMSS rige ése, aunque el aumento ya tenga el suyo.
   const ultimo=suyos.map(a=>a.f).sort().pop()||'',tapa=m.vigente&&ultimo>m.fecha&&!m.fechas?.includes(ultimo)&&!suyos.some(a=>a.f===ultimo&&a.suyo)?ultimo:'';
   if(tapa&&d.fecha>tapa)suyos=suyos.filter(a=>a.f>tapa);
   // Acuse con otra fecha que puede ser de este movimiento: cercano, o archivado después de capturarlo (el aumento rige desde
   // otro día; hasta el 23/12/2026 la constancia de un solo movimiento se archivaba con la fecha en que se subió).
   const ajenos=!fechaOk?[]:suyos.filter(a=>!otrasFechas.has(a.f)&&!a.ajeno),cuando=m.escrito||m.capturado,despues=ajenos.find(a=>cuando&&Date.parse(a.archivado)>Date.parse(cuando)&&!(m.programado&&a.f<m.fecha&&!m.fechas?.includes(a.f)));
   const suFecha=suyos.filter(a=>a.f===d.fecha||a.f===m.fecha),propios=suFecha.filter(a=>!a.ajeno),acuse=suFecha.find(a=>a.ajeno&&a.f===d.fecha),ajeno=acuse?.ajeno; // aunque se le haya cambiado la fecha
   // El salario del ajuste se volvió a cambiar después de archivar ese acuse: el acuse no dice de qué importe fue.
   const anterior=!!m.escrito&&propios.length>0&&propios.every(a=>Date.parse(a.archivado)<Date.parse(m.escrito));
   const otro=despues||ajenos.find(a=>Math.abs(Date.parse(a.f)-Date.parse(d.fecha))<=7*864e5),episodio=fechaOk&&tipo==='MODIFICACIONES'?fueraDeEpisodio(d.fecha,episodios):'';
   if(tapa&&fechaOk&&d.fecha<=tapa)fuera='Tiene un acuse del '+fechaTexto(tapa)+', posterior a esta fecha: en el IMSS rige ése. Compáralo y, si es de otro importe, márcala con una fecha posterior';
   else if(propios.length&&!anterior||m.en_ajuste==='ACUSE')fuera=CON_ACUSE;
   else if(!fechaOk)fuera=''; // primero se corrige la fecha
   else if(suyos.some(a=>a.suyo&&!suFecha.includes(a)))fuera='Ya se presentó con este SDI desde el '+fechaTexto(suyos.find(a=>a.suyo&&!suFecha.includes(a)).f)+': márcala sólo si también va con esta fecha';
   // Archivado después de cambiar el salario: pudo salir en otro TXT que no quedó anotado.
   else if(ajeno&&cuando&&Date.parse(acuse.archivado)>Date.parse(cuando))fuera='Su acuse del '+fechaTexto(d.fecha)+' puede ser de '+pesos(ajeno.sdi)+' o de '+pesos(d.sdi)+': compáralo y, si falta el nuevo, márcala con otra fecha';
   else if(ajeno)fuera='Se presentó con '+pesos(ajeno.sdi)+' y ahora son '+pesos(d.sdi)+': compara su acuse y, si falta, márcala con otra fecha';
   else if(tipo==='MODIFICACIONES'&&despues)fuera='Hay un acuse del '+fechaTexto(despues.f)+' archivado después de este cambio: márcala sólo si es de otro';
   else if(propios.some(a=>a.f===d.fecha))fuera='Su acuse del '+fechaTexto(d.fecha)+' es de antes de cambiar este salario y puede ser de otro importe: compáralo y, si falta, márcala con otra fecha';
   else if(episodio)fuera=episodio;
   else if(m.llego&&d.fecha<=m.llego)fuera='Llegó a este registro patronal el '+fechaTexto(m.llego)+': su alta aquí va con el salario nuevo. Márcala sólo si se presentó con el anterior, y con una fecha posterior';
   else if(m.posterior&&d.fecha<=m.posterior)fuera='Su salario también cambió el '+fechaTexto(m.posterior)+': con esta fecha, en el IMSS quedaría vigente el de ese día. Márcala con una fecha posterior';
   else if(m.en_ingreso)fuera='Corrige el SDI de un alta reciente: márcala sólo si el alta se presentó con el anterior';
   else if(m.sdi_previo&&Math.abs(d.sdi-Math.min(m.sdi_previo,lim.tope))<0.015)fuera=m.sdi_previo>=lim.tope?'Ya cotizaba con el tope':'Sólo cambia un centavo';
   else if(m.en_ajuste)fuera=m.en_ajuste==='SUSTITUIDO'?'Lo sustituye su aumento de «Ajuste de salarios»':m.en_ajuste==='OTRO'?'Se volvió a cambiar desde la misma fecha: va el último cambio':'Va en «Ajuste de salarios»';
   else if(tipo!=='ALTAS'&&d.fecha>hoy&&!m.programado)fuera='Fecha futura: IDSE la acepta a partir de ese día';
   else if(otro)avisos.push('Tiene acuse con otra fecha: '+fechaTexto(otro.f));
   if(!fuera&&!otro&&acuses.some(a=>t.acuses.includes(String(a.subtipo||'').trim().toUpperCase())&&!fechaValida(String(a.fecha_doc||'').slice(0,10))&&cuando&&Date.parse(a.created_at)>Date.parse(cuando)))avisos.push('Tiene un acuse sin fecha: revisa si es de este movimiento');
   if(fechaOk&&!fuera&&m.programado&&d.fecha>hoy&&d.fecha!==m.fecha)avisos.push('Súbela a partir del '+fechaTexto(d.fecha));
   if(fechaOk&&tipo==='ALTAS'&&d.fecha>diaHabilSiguiente(hoy))avisos.push('IDSE acepta altas con un día hábil de anticipación');
  }
  const incluir=ed.incluir??!fuera;
  return {m,datos:d,errores,avisos,fuera,incluir,entra:incluir&&!errores.length,lim};
 }
 /* Dos renglones de la misma persona y fecha en un archivo (p. ej. agregada dos veces): ninguno entra hasta dejar uno. */
 function sinRepetidos(revisados){
  const g=new Map();for(const r of revisados)if(r.entra){const k=[r.datos.registro,r.datos.nss,r.datos.fecha].join('|');g.set(k,[...(g.get(k)||[]),r]);}
  for(const rs of g.values())if(rs.length>1)for(const r of rs){r.errores.push('Repetida con esa fecha: deja marcada sólo una');r.entra=false;}
  return revisados;
 }
 /* Archivos de lo marcado y completo: uno por registro patronal, en el orden de la tabla. */
 function archivos(revisados){
  const g=new Map();for(const r of revisados)if(r.entra){const k=r.datos.registro;if(!g.has(k))g.set(k,[]);g.get(k).push(r.datos);}
  return [...g].map(([rp,datos])=>({rp,datos}));
 }

 /* ---------------- Vista ---------------- */
 const POR_PAGINA=100,CLAVE='platinum_dispmag';
 const obraActual=()=>typeof OBRA!=='undefined'?OBRA:null;
 const catalogoObras=()=>typeof OBRAS!=='undefined'&&Array.isArray(OBRAS)?OBRAS:[];
 const aviso=(m,c)=>{if(typeof toast==='function')toast(m,c);};
 /* abierto: centro de la plataforma al abrir (contexto de lectura). obra: centro elegido en la pantalla; puede ser otro.
    fechas: primer día de la semana elegida, que se busca en cada centro. sesion: opciones por registro patronal, por si el
    navegador no permite guardarlas. */
 const st={ajuste:null,turno:0,abierto:null,obra:null,fechas:null,sinFechas:false,datos:null,semanas:[],resultado:null,acuses:new Map(),semana:null,filtro:'ALTAS_REINGRESOS',tipo:'ALTAS',pagina:0,filas:[],op:{},ed:new Map(),agregados:[],sesion:new Map()};
 const el=id=>document.getElementById(id);
 const escH=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const plural=(n,a,b)=>n+' '+(n===1?a:b);
 const nombreDe=m=>[m.primer_apellido,m.segundo_apellido,m.nombres].filter(Boolean).join(' ')||'Sin nombre';
 const opciones=(xs,v,vacio)=>(vacio?`<option value=""${v?'':' selected'}>${vacio}</option>`:'')+xs.map(([c,t])=>`<option value="${c}"${c===v?' selected':''}>${c} · ${t}</option>`).join('');
 const rpCentro=()=>String(st.obra?.registro_patronal||'').trim().toUpperCase();
 const empresaDe=o=>typeof razonSocialEmpresa==='function'&&typeof empresaDeObra==='function'?razonSocialEmpresa(empresaDeObra(o)):o?.empresa_codigo||'';
 function guardadas(){try{return JSON.parse(localStorage.getItem(CLAVE)||'{}')||{};}catch{return {};}}
 function guardar(){const {fecha,...o}=st.op;st.sesion.set(rpCentro(),o);try{localStorage.setItem(CLAVE,JSON.stringify({...guardadas(),[rpCentro()]:o}));}catch{/* sin almacenamiento: vale para esta sesión */}}
 function vigente(t,c){const P=root.PLATINUM_PERSONAL;return t===st.turno&&el('idse-root')?.dataset.turno===String(t)&&(!P||P.vigente(c))&&obraActual()?.id===st.abierto;}
 function hoyCentro(){return root.PLATINUM_PERIODOS?.fechaLocal?root.PLATINUM_PERIODOS.fechaLocal(new Date()):today();}
 /* Centros activos por razón social; el centro abierto siempre está. */
 function centrosHtml(){
  const g=new Map(),abierta=obraActual();
  for(const o of [...catalogoObras().filter(o=>o.activa!==false||o.id===abierta.id),...(catalogoObras().some(o=>o.id===abierta.id)?[]:[abierta])]){const k=empresaDe(o);if(!g.has(k))g.set(k,[]);g.get(k).push(o);}
  return [...g].map(([k,os])=>`<optgroup label="${escH(k)}">${os.sort((a,b)=>String(a.nombre).localeCompare(String(b.nombre),'es')).map(o=>`<option value="${escH(o.id)}"${o.id===st.obra.id?' selected':''}>${escH(o.nombre)}</option>`).join('')}</optgroup>`).join('');
 }
 const esCorto=k=>k==='umf'||k==='guia';
 /* filtro, centro y fecha (null = la semana de hoy) llegan de la ventana de archivos; sin ellos conserva lo último elegido. */
 function abrir(filtro,centro,desde){
  const obra=obraActual();if(!obra){aviso('Selecciona un centro de trabajo.','err');return;}
  if(!N()){aviso('No cargó el cálculo de movimientos. Recarga la plataforma.','err');return;}
  if(st.abierto!==obra.id||!st.obra)Object.assign(st,{obra,fechas:null});
  else st.obra=catalogoObras().find(o=>o.id===st.obra.id)||obra;
  st.abierto=obra.id;if(centro)st.obra=centro;if(desde!==undefined)st.fechas=desde;
  if(FILTROS[filtro])Object.assign(st,{filtro,tipo:FILTROS[filtro].tipo});
  const A=root.PLATINUM_ARCHIVOS,movimiento=`<fieldset class="idse-filtro-tipo"><legend>Movimiento</legend>${Object.entries(FILTROS).map(([k,x])=>`<label${k==='AJUSTE'?' id="idse-ajuste" hidden':''}><input type="radio" name="idse-tipo" value="${k}"${st.filtro===k?' checked':''}> ${x.texto} <span class="idse-cuenta" data-idse-cuenta="${k}"></span></label>`).join('')}</fieldset>`;
  modal(`<div class="m-head"><h2 id="idse-titulo">DISPMAG para IDSE</h2><span class="idse-contexto" id="idse-contexto"></span><button type="button" class="x" aria-label="Cerrar" onclick="closeModal()">×</button></div>
   <div class="m-body" id="idse-root">
    ${A?'<div data-sin-guardar>'+A.barra('IDSE',null,movimiento)+'</div>':''}
    <div class="idse-filtros idse-filtros-dispmag" data-sin-guardar>
     <div class="idse-filtro-semana"><label for="idse-centro">Centro</label><select id="idse-centro">${centrosHtml()}</select></div>
     <div class="idse-filtro-semana"><label for="idse-semana">Semana</label><select id="idse-semana" disabled><option>Consultando calendario…</option></select></div>
     <div class="idse-generar" id="idse-txt"><button type="button" class="btn dark" disabled>Descargar TXT</button></div>
     ${A?'':movimiento}
    </div>
    <div class="idse-opciones" id="idse-opciones" data-sin-guardar></div>
    <p id="idse-estado" class="idse-estado" role="status" aria-live="polite"></p>
    <div id="idse-avisos" class="idse-avisos"></div>
    <div class="tbl-card idse-tabla" id="idse-tabla" tabindex="0" aria-labelledby="idse-estado"></div>
    <nav id="idse-pagina" class="idse-pagina" aria-label="Páginas de movimientos" hidden></nav>
    <details id="idse-agregar" class="idse-excepciones" hidden><summary>Agregar a otra persona</summary><div></div></details>
    <details id="idse-excepciones" class="idse-excepciones" hidden><summary></summary><div></div></details>
    <details class="idse-excepciones"><summary>Cómo subirlo a IDSE</summary><ol class="fhint">
     <li>Descarga el TXT y no lo edites: cada renglón mide exactamente 168 posiciones.</li>
     <li>En IDSE: <b>Movimientos afiliatorios › Cargar archivo DISPMAG</b>. Es un archivo por tipo de movimiento y registro patronal.</li>
     <li>Cuando IDSE entregue la constancia, súbela en <b>Importar acuses IMSS</b>: esos movimientos aparecerán aquí como «Ya tiene acuse» y sin marcar.</li></ol></details>
   </div>
   <div class="m-foot"><button type="button" class="btn" id="idse-recargar" disabled>Actualizar</button><button type="button" class="btn" onclick="closeModal()">Cerrar</button></div>`,'lg idse-modal');
  el('idse-centro').onchange=e=>{const o=catalogoObras().find(x=>x.id===e.target.value);if(!o)return;st.obra=o;return cargar();};
  el('idse-semana').onchange=e=>{const s=st.semanas.find(x=>x.id===e.target.value);if(!s)return;Object.assign(st,{semana:s,fechas:s.desde,sinFechas:false});st.op.fecha='';cambiar();};
  for(const r of document.querySelectorAll('input[name="idse-tipo"]'))r.onchange=e=>{if(e.target.checked){const k=e.target.value;if(k==='AJUSTE'||esAjuste())st.op.fecha='';st.filtro=k;st.tipo=FILTROS[k].tipo;cambiar();}};
  // UMF y guía se aplican al escribir: así, al salir del campo no se rehace nada a mitad del clic en «Descargar» o en una casilla.
  const opcion=e=>{
   const k=e.target.dataset?.idseOp;if(!k)return;
   const v=esCorto(k)?digitos(e.target.value):e.target.value;if(e.target.value!==v)e.target.value=v;
   if(st.op[k]===v)return;st.op[k]=v;
   if(k==='fecha')for(const r of st.filas)anotar(r.m,{fecha:undefined}); // «para todas»: también las editadas una por una
   guardar();revisarFilas();pintar();
  };
  el('idse-opciones').onchange=opcion;el('idse-opciones').oninput=e=>{if(esCorto(e.target.dataset?.idseOp))opcion(e);};
  el('idse-tabla').onchange=editar;el('idse-tabla').oninput=e=>{if(e.target.dataset?.idseCampo==='umf')editar(e);};
  el('idse-recargar').onclick=()=>cargar();
  // Devuelve la carga interna: quien abre puede esperar a que la herramienta sea utilizable.
  return cargar();
 }
 /* Lee el centro elegido. Al cambiar de centro se elige la semana que contiene las mismas fechas: cada centro numera las
    suyas con su propio calendario, así que el número puede ser otro. */
 async function cargar(){
  const I=N(),obra=st.obra,t=++st.turno,c=root.PLATINUM_PERSONAL?.contexto();
  Object.assign(st,{ajuste:null,datos:null,semanas:[],resultado:null,acuses:new Map(),semana:null,sinFechas:false,pagina:0,filas:[],ed:new Map(),agregados:[]});
  st.op={salario:'0',jornada:'0',trabajador:'',umf:'',guia:'',...guardadas()[rpCentro()],...st.sesion.get(rpCentro()),fecha:''};
  el('idse-root').dataset.turno=String(t);
  el('idse-contexto').textContent=[empresaDe(obra),rpCentro()?'Registro patronal '+rpCentro():'Sin registro patronal'].filter(Boolean).join(' · ');
  el('idse-semana').disabled=el('idse-recargar').disabled=true;el('idse-semana').innerHTML='<option>Consultando calendario…</option>';
  for(const id of ['idse-opciones','idse-avisos','idse-tabla','idse-pagina'])el(id).innerHTML='';
  for(const id of ['idse-pagina','idse-agregar','idse-excepciones'])el(id).hidden=true;
  for(const x of document.querySelectorAll('[data-idse-cuenta]'))x.textContent='';
  el('idse-txt').innerHTML='<button type="button" class="btn dark" disabled>Descargar TXT</button>';
  el('idse-estado').setAttribute('role','status');el('idse-estado').textContent='Consultando movimientos del centro…';
  try{
   const datos=await I.leerCentro(obra,c,t,txt=>{if(vigente(t,c))el('idse-estado').textContent=txt;});
   if(!vigente(t,c))return;
   const estricto=!!root.PLATINUM_PERIODOS?.estricto(obra);
   const base=typeof semanaBaseObra==='function'?semanaBaseObra(obra):(obra.semana_base||obra.fecha_inicio||'2026-03-30');
   const semanas=I.semanasCentro({periodos:datos.periodos,estricto,base:estricto?null:String(base).slice(0,10),hasta:new Date(Date.parse(hoyCentro())+91*864e5).toISOString().slice(0,10)}); // la numeración sigue corriendo (54, 55…)
   if(!semanas.length)throw Error(estricto?'El centro no tiene periodos NOI documentados. Incorpóralos en Recibos PDF y XML → Calendario NOI.':'No se pudo construir el calendario del centro.');
   const plan=await root.PLATINUM_AJUSTE?.paraIdse(obra.id);if(!vigente(t,c))return;
   const resultado=I.construir({aplicados:plan?.aplicados,obraId:obra.id,filas:datos.filas,fichas:datos.fichas,obras:catalogoObras().length?catalogoObras():[obra],semanas,observaciones:datos.observaciones});
   el('idse-estado').textContent='Comprobando qué movimientos ya tienen acuse…';
   const ids=[...resultado.movimientos,...resultado.excepciones].map(m=>m.trabajador_id).concat(datos.fichas.filter(w=>w.obra_id===obra.id).map(w=>w.id));
   const acuses=await I.leerAcuses(ids,'idse:'+obra.id+':'+t);
   if(!vigente(t,c))return;
   for(const a of acuses){if(!st.acuses.has(a.trabajador_id))st.acuses.set(a.trabajador_id,[]);st.acuses.get(a.trabajador_id).push(a);}
   const ajuste=delPlan(plan?.ajuste,obra,datos,resultado);
   // Quien llegó de otro registro patronal cuando el aumento ya regía: va en su alta aquí, no en una modificación anterior a ella.
   for(const m of resultado.movimientos)if(m.ajuste&&llegada(resultado,m.trabajador_id)>=m.fecha)m.llego=llegada(resultado,m.trabajador_id);
   for(const x of resultado.excepciones)if(LLEGADAS.includes(x.motivo))x.sdi=[...resultado.movimientos,...(ajuste?.movimientos||[])].findLast(m=>m.trabajador_id===x.trabajador_id&&m.tipo==='MODIFICACION'&&m.llego)?.sdi??x.sdi;
   // Aumento que se puso y se quitó la misma semana: sólo sale si ya se había presentado, ya no está en el ajuste y no volvió a cambiar.
   resultado.movimientos=resultado.movimientos.filter((m,_,ms)=>!m.deshecho||!ajuste?.movimientos.some(a=>a.trabajador_id===m.trabajador_id)&&!ms.some(x=>x.tipo===m.tipo&&x.trabajador_id===m.trabajador_id&&x.capturado>m.capturado)&&((plan?.idse?.[m.trabajador_id]||[]).some(h=>Math.abs(h.sdi-m.sdi_previo)<.015)||(st.acuses.get(m.trabajador_id)||[]).some(a=>TIPOS.MODIFICACIONES.acuses.includes(String(a.subtipo||'').trim().toUpperCase())&&String(a.fecha_doc||'').slice(0,10)===m.deshecho)));
   Object.assign(st,{datos,resultado,semanas,ajuste,salidas:plan?.idse||{}});
   if(el('idse-ajuste'))el('idse-ajuste').hidden=!ajuste;
   if(st.filtro==='AJUSTE'&&!ajuste)elegirFiltro('MODIFICACIONES');
   st.semana=st.fechas&&I.semanaDe(semanas,st.fechas).semana||null;st.sinFechas=!!st.fechas&&!st.semana;
   if(!st.semana)st.semana=I.semanaInicial(semanas,hoyCentro());
   if(!st.fechas)st.fechas=st.semana.desde;
   const sel=el('idse-semana');
   sel.innerHTML=semanas.slice().reverse().map(s=>`<option value="${escH(s.id)}"${s.id===st.semana.id?' selected':''}>${escH(I.etiquetaSemana(s))}</option>`).join('');
   sel.disabled=el('idse-recargar').disabled=false;
   cambiar();
  }catch(e){
   if(!vigente(t,c))return;
   el('idse-estado').textContent='No se pudo consultar: '+textoError(e);el('idse-estado').setAttribute('role','alert');el('idse-recargar').disabled=false;
  }
 }
 /* Último día en que se dio de alta en el registro patronal de este centro por venir de otro: con cambio de centro o con baja y reingreso
    que conserva su antigüedad. */
 const LLEGADAS=['CAMBIO_CENTRO_ENTRADA','ALTA_CONSERVA_ANTIGUEDAD'],llegada=(r,id)=>r.excepciones.filter(m=>m.trabajador_id===id&&LLEGADAS.includes(m.motivo)).map(m=>m.fecha_indicada||(m.capturado?fechaMexico(new Date(m.capturado)):'')).sort().pop()||'';
 /* Modificaciones del «Ajuste de salarios» (116) de este centro: rigen desde una misma fecha y no dependen de la semana. */
 function delPlan(a,obra,datos,resultado){
  if(!a)return null;
  const I=N(),fichas=new Map(datos.fichas.map(w=>[w.id,w]));
  return {vigencia:a.vigencia,fuera:a.fuera,movimientos:I.ordenar(a.movimientos.filter(x=>fichas.has(x.trabajador_id)).map(x=>{
   // llego: vino de otro registro patronal después de que rige; en éste aún no estaba dada de alta.
   const suyo=m=>m.trabajador_id===x.trabajador_id,corregido=x.de_ficha&&resultado.movimientos.findLast(m=>suyo(m)&&m.tipo==='MODIFICACION'&&Math.abs((m.sdi||0)-x.sdi)<.015),llego=llegada(resultado,x.trabajador_id);
   return {...I.identidadDe(fichas.get(x.trabajador_id),[],obra.id,rpCentro()),trabajador_id:x.trabajador_id,tipo:'MODIFICACION',subtipo:'MODIFICACION',evento:'ajuste',fecha:a.vigencia,programado:true,sdi:I.importeSDI(x.sdi),sdi_previo:I.importeSDI(x.sdi_previo),
    // El SDI corregido en la ficha es de cuando se corrigió: un acuse anterior es de otro importe.
    escrito:corregido?.escrito||corregido?.capturado||x.escrito||null,fechas:a.fechas,...(llego>=a.vigencia?{llego}:{})};
  }))};
 }
 const esAjuste=()=>st.filtro==='AJUSTE',periodoTexto=()=>esAjuste()?'desde el '+N().fechaTexto(st.ajuste.vigencia):N().etiquetaSemana(st.semana);
 function elegirFiltro(k){Object.assign(st,{filtro:k,tipo:FILTROS[k].tipo});for(const r of document.querySelectorAll('input[name="idse-tipo"]'))r.checked=r.value===k;}
 function cambiar(){
  if(!st.resultado||!st.semana)return;
  st.pagina=0;el('idse-semana').disabled=esAjuste();
  for(const k of Object.keys(FILTROS))document.querySelector(`[data-idse-cuenta="${k}"]`).textContent=k==='AJUSTE'?st.ajuste?.movimientos.length??'':N().seleccion(st.resultado,st.semana.id,FILTROS[k].tipo).filter(m=>delFiltro(m,k)).length;
  pintarOpciones();revisarFilas();pintar();pintarAgregar();pintarExcepciones();
 }
 const delFiltro=(m,k=st.filtro)=>m.tipo===TIPOS[FILTROS[k].tipo].evento&&(!FILTROS[k].subtipo||m.subtipo===FILTROS[k].subtipo);
 const claveDe=m=>[m.tipo,m.trabajador_id,m.evento].join('|');
 /* Un cambio del ajuste que ya se aplicó a la ficha también queda en el historial de esa semana: se presenta una sola vez. Otro
    aumento desde la misma fecha sustituye al anterior. El mismo SDI por otro lado sólo es ese cambio si no hay ya una fila que sí lo sea. */
 const mismoSdi=(m,a)=>Math.abs((m.sdi||0)-(a.sdi||0))<.015;
 const mismoCambio=(m,a)=>m.tipo==='MODIFICACION'&&m.trabajador_id===a.trabajador_id&&(!!m.ajuste&&m.fecha===a.fecha||mismoSdi(m,a)&&(!!m.ajuste||!st.resultado.movimientos.some(x=>x.ajuste&&x.trabajador_id===a.trabajador_id&&x.fecha===a.fecha&&mismoSdi(x,a))));
 const movimientosVisibles=()=>esAjuste()?st.ajuste.movimientos:[...N().seleccion(st.resultado,st.semana.id,st.tipo),...st.agregados.filter(m=>m.semana_id===st.semana.id)].filter(m=>delFiltro(m));
 function revisarFilas(){
  const porDia=new Map(),lim=f=>{if(!porDia.has(f))porDia.set(f,limitesDe(f));return porDia.get(f);},hoy=hoyCentro(),fechas=new Map();
  // Fechas de otros movimientos del mismo tipo de la persona: su acuse no es de este.
  const suma=(tipo,id,f)=>{const k=tipo+'|'+id;if(!fechas.has(k))fechas.set(k,new Set());fechas.get(k).add(f);};
  const plan=st.ajuste?.movimientos||[];for(const m of [...st.resultado.movimientos,...plan])suma(m.tipo,m.trabajador_id,m.fecha);
  for(const [id,es] of st.resultado.episodios)for(const e of es)suma(e.tipo,id,e.fecha);
  // Con qué salió, para esta fila: si después cambió a otro SDI y volvió, o llegó de otro registro patronal, es otro movimiento.
  const salidas=m=>(st.salidas[m.trabajador_id]||[]).filter(h=>m.programado||!(llegada(st.resultado,m.trabajador_id)>h.fecha)&&!st.resultado.movimientos.some(x=>x.tipo==='MODIFICACION'&&x.trabajador_id===m.trabajador_id&&!mismoSdi(x,h)&&Date.parse(x.capturado)>Date.parse(h.t)&&!(x.capturado>=m.capturado)));
  // Cuándo quedó en su ficha. El del ajuste que aún no se aplica: todavía no.
  const puesto=m=>{if(m.evento!=='ajuste')return Date.parse(m.capturado);const ts=st.resultado.movimientos.filter(x=>mismoCambio(x,m)&&mismoSdi(x,m)).map(x=>Date.parse(x.capturado));return ts.length?Math.max(...ts):Infinity;};
  const ver=m=>{
   // Las fechas del mismo cambio en el historial no son de otro movimiento: un acuse con ellas es de éste.
   const suyas=new Set((m.evento==='ajuste'?st.resultado.movimientos.filter(x=>mismoCambio(x,m)):plan.filter(x=>mismoCambio(m,x))).map(x=>x.fecha));
   // Otro cambio de salario desde un día posterior, capturado antes de decidir éste: con la fecha del ajuste quedaría vigente el otro.
   const posterior=m.programado?st.resultado.movimientos.filter(x=>x.tipo==='MODIFICACION'&&x.trabajador_id===m.trabajador_id&&!x.en_ingreso&&!suyas.has(x.fecha)&&x.fecha>m.fecha&&Date.parse(x.capturado)<Date.parse(m.escrito)).map(x=>x.fecha).sort().pop():null;
   // Es lo que hoy tiene (o tendrá) su ficha: después de ponerlo no volvió a cambiar a otro SDI.
   const vigente=!!m.programado&&!st.resultado.movimientos.some(x=>x.tipo==='MODIFICACION'&&x.trabajador_id===m.trabajador_id&&!mismoSdi(x,m)&&Date.parse(x.capturado)>puesto(m));
   return revisar(st.tipo,{...m,...(posterior?{posterior}:{}),vigente},{op:st.op,ed:st.ed.get(claveDe(m)),hoy,lim,salidas:st.tipo==='MODIFICACIONES'?salidas(m):[],acuses:st.acuses.get(m.trabajador_id),otrasFechas:new Set([...fechas.get(m.tipo+'|'+m.trabajador_id)||[]].filter(f=>f!==m.fecha&&!suyas.has(f))),episodios:st.resultado.episodios.get(m.trabajador_id)});
  };
  // Un cambio capturado antes de poner el aumento en su ficha: desde esa misma fecha, o hecho cuando ya se había decidido, el aumento lo sustituye.
  const sustituye=m=>m.ajuste||esAjuste()?null:[...plan,...st.resultado.movimientos.filter(x=>x.ajuste)].find(a=>a.trabajador_id===m.trabajador_id&&a.tipo===m.tipo&&a.fecha<=m.fecha&&Date.parse(m.capturado)<puesto(a)&&(a.fecha===m.fecha||Date.parse(m.capturado)>=Date.parse(a.escrito))&&(r=>r.incluir||r.fuera===CON_ACUSE)(ver(a)));
  // En «Modificaciones», lo que ya va (o ya tiene acuse) en el ajuste no se propone otra vez; lo que allá quedó fuera, sí.
  const conAjuste=m=>{
   if(esAjuste())return m;const a=plan.find(x=>mismoCambio(m,x)),r=a&&ver(a);
   if(r?.fuera===CON_ACUSE)return {...m,en_ajuste:'ACUSE'};if(r?.incluir)return {...m,en_ajuste:'VA'};if(!a&&sustituye(m))return {...m,en_ajuste:'SUSTITUIDO'};
   return m.ajuste&&st.resultado.movimientos.some(x=>x.ajuste&&x.trabajador_id===m.trabajador_id&&x.fecha===m.fecha&&x.capturado>m.capturado)?{...m,en_ajuste:'OTRO'}:m;
  };
  st.filas=sinRepetidos(movimientosVisibles().map(m=>ver(conAjuste(m))));
 }
 function pintarOpciones(){
  const o=st.op,mod=st.tipo==='MODIFICACIONES',campo=(k,t,html)=>`<div><label for="idse-op-${k}">${t}</label>${html}</div>`;
  const corto=(k,t,n,ph)=>campo(k,t,`<input id="idse-op-${k}" data-idse-op="${k}" inputmode="numeric" maxlength="${n+3}" value="${escH(o[k])}" placeholder="${ph}">`);
  const lista=(k,t,xs,vacio)=>campo(k,t,`<select id="idse-op-${k}" data-idse-op="${k}">${opciones(xs,o[k],vacio)}</select>`);
  el('idse-opciones').innerHTML=(st.tipo==='BAJAS'?'':lista('trabajador','Tipo de trabajador',TRABAJADOR,'Elige…')+lista('salario','Tipo de salario',SALARIO)+lista('jornada','Jornada',JORNADA))
   +(mod?campo('fecha','Fecha para todas',`<input type="date" id="idse-op-fecha" data-idse-op="fecha" value="${escH(o.fecha)}">`):'')
   +(st.tipo==='ALTAS'?corto('umf','UMF',3,'En blanco'):'')+corto('guia','Guía',5,'En blanco');
 }
 const COLUMNAS={
  ALTAS:['No.','NSS','Trabajador','CURP','SDI','Fecha','Tipo de trabajador','UMF','Revisión'],
  BAJAS:['No.','NSS','Trabajador','Fecha de baja','Causa','Revisión'],
  MODIFICACIONES:['No.','NSS','Trabajador','CURP','SDI anterior','SDI nuevo','Fecha','Tipo de trabajador','Revisión']
 };
 const claseFila=r=>r.entra?'':r.incluir?'idse-mal':'idse-fuera';
 function textoRevision(r){
  if(!r.incluir)return r.fuera||'Sin marcar';
  return [r.fuera,...r.errores,...r.avisos].filter(Boolean).join(' · ')||'Lista';
 }
 function filaHtml(r,i){
  const m=r.m,d=r.datos,quien=escH(nombreDe(m)),dato=(v,c)=>v?`<td${c?' class="'+c+'"':''}>${escH(v)}</td>`:'<td class="idse-falta"><span class="idse-oculto">Sin dato</span></td>';
  const control=(campo,html)=>'<td class="idse-control">'+html.replace('§',()=>`data-idse-i="${i}" data-idse-campo="${campo}" aria-label="${escH({trabajador:'Tipo de trabajador',umf:'UMF',causa:'Causa de baja',fecha:'Fecha'}[campo])} de ${quien}"`)+'</td>';
  const fecha=m.agregado||st.tipo==='MODIFICACIONES'?control('fecha',`<input type="date" § value="${escH(d.fecha)}">`):'<td class="idse-fecha">'+escH(N().fechaTexto(d.fecha))+'</td>';
  const importe=v=>dato(v?Number(v).toFixed(2):'','idse-num'),curp=m.curp?dato(m.curp,'idse-clave'):'<td class="idse-vacio">—</td>';
  const trabajador=()=>control('trabajador',`<select §>${opciones(TRABAJADOR,d.trabajador,'Elige…')}</select>`);
  return `<tr data-idse-fila="${i}" class="${claseFila(r)}"><td class="idse-marca"><input type="checkbox" data-idse-i="${i}" data-idse-campo="incluir" aria-label="Incluir a ${quien}"${r.incluir?' checked':''}></td><td>${escH(m.numero??'—')}</td>${dato(m.nss,'idse-clave')}<td>${quien}${m.subtipo==='REINGRESO'?' <small class="idse-reingreso">Reingreso</small>':''}</td>`
   +(st.tipo==='BAJAS'?fecha+control('causa',`<select §>${opciones(CAUSAS,d.causa,'Elige…')}</select>`)
    :st.tipo==='ALTAS'?curp+importe(d.sdi)+fecha+trabajador()+control('umf',`<input § class="idse-corto" inputmode="numeric" maxlength="3" value="${escH(d.umf)}">`)
    :curp+(m.sdi_previo?importe(m.sdi_previo):'<td class="idse-vacio">—</td>')+importe(d.sdi)+fecha+trabajador())
   +`<td class="idse-rev">${escH(textoRevision(r))}</td></tr>`;
 }
 function pintar(){
  const n=st.filas.length,f=FILTROS[st.filtro],total=Math.max(1,Math.ceil(n/POR_PAGINA));st.pagina=Math.min(st.pagina,total-1);
  const desde=st.pagina*POR_PAGINA,pag=st.filas.slice(desde,desde+POR_PAGINA),cols=COLUMNAS[st.tipo];
  el('idse-tabla').innerHTML=`<table class="idse"><caption class="idse-oculto">${escH(f.varios+' · '+periodoTexto())}</caption><thead><tr><th scope="col" class="idse-marca"><input type="checkbox" id="idse-todas" aria-label="Marcar o desmarcar todas"></th>${cols.map(c=>`<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>`
   +(pag.length?pag.map((r,i)=>filaHtml(r,desde+i)).join(''):`<tr><td colspan="${cols.length+1}"><div class="empty">${esAjuste()?'Nadie sube de salario en el ajuste de este centro.':st.tipo==='MODIFICACIONES'?'No se capturaron cambios de SDI en esta semana. Los aumentos se preparan en NOI › Salarios. También puedes agregar personas abajo.':'No hay '+f.varios+' con fecha de esta semana.'}</div></td></tr>`)+'</tbody></table>';
  el('idse-tabla').scrollTop=0;
  const nav=el('idse-pagina');nav.hidden=total===1;
  nav.innerHTML=total===1?'':`<button type="button" class="btn" data-idse-pag="-1"${st.pagina?'':' disabled'}>Anterior</button><span aria-live="polite">Filas ${desde+1}–${Math.min(n,desde+POR_PAGINA)} de ${n} · página ${st.pagina+1} de ${total}</span><button type="button" class="btn" data-idse-pag="1"${st.pagina<total-1?'':' disabled'}>Siguiente</button>`;
  nav.querySelectorAll('[data-idse-pag]').forEach(b=>b.onclick=()=>{st.pagina+=Number(b.dataset.idsePag);pintar();el('idse-tabla').focus();});
  resumir();
 }
 /* Conteo, avisos y botones de descarga: se rehacen con cada cambio sin tocar la tabla (no se pierde el foco). */
 function resumir(){
  const f=st.filas,t=FILTROS[st.filtro],cuenta=x=>f.filter(x).length;
  const entran=cuenta(r=>r.entra),mal=cuenta(r=>r.incluir&&!r.entra),repetidas=cuenta(r=>r.entra&&r.fuera===CON_ACUSE),fuera=new Map();
  for(const r of f)if(!r.incluir){const k=r.fuera===CON_ACUSE?'ya con acuse':'sin marcar';fuera.set(k,(fuera.get(k)||0)+1);}
  el('idse-estado').textContent=plural(f.length,t.uno,t.varios)+' · '+periodoTexto()+(f.length?' · En el TXT: '+entran+[...fuera].map(([k,v])=>' · '+v+' '+k).join(''):'');
  const av=[];
  if(st.tipo!=='BAJAS'&&!st.op.trabajador&&f.some(r=>r.incluir&&!r.datos.trabajador))av.push('Elige arriba el <strong>tipo de trabajador</strong>: es el que traen tus acuses de IDSE. Se recuerda para este registro patronal.');
  const sinValor=st.tipo==='BAJAS'?null:f.find(r=>r.lim?.faltan?.length);
  if(sinValor)av.push('Falta capturar '+(sinValor.lim.faltan.length>1?'el salario mínimo y la UMA':sinValor.lim.faltan[0]==='UMA'?'la UMA':'el salario mínimo')+' de '+sinValor.lim.anio+' en <strong>Sistema → Valores fiscales</strong>: el tope y el mínimo del SDI se revisan con el último registrado.');
  if(esAjuste()&&f.length&&st.ajuste.vigencia>hoyCentro())av.push('IDSE las acepta a partir del <strong>'+N().fechaTexto(st.ajuste.vigencia)+'</strong>: descarga el TXT cuando quieras y súbelo ese día.');
  if(esAjuste()&&entran&&st.ajuste.vigencia<retSumarDias(hoyCentro(),-31))av.push('Van con fecha <strong>'+N().fechaTexto(st.ajuste.vigencia)+'</strong>. Si rigen desde otro día, corrígelo en <strong>NOI › Salarios</strong>.');
  if(esAjuste()&&st.ajuste.fuera)av.push(plural(st.ajuste.fuera,'persona del ajuste no va porque tiene','personas del ajuste no van porque tienen')+' algo por corregir en <strong>NOI › Salarios</strong>.');
  if(st.sinFechas&&!esAjuste())av.push('Este centro no tiene un periodo con las fechas que elegiste ('+escH(N().fechaTexto(st.fechas))+'): se muestra otro.');
  if(repetidas)av.push(`<strong>${plural(repetidas,'movimiento marcado ya tiene acuse','movimientos marcados ya tienen acuse')}</strong>: se presentaría otra vez.`);
  if(mal)av.push(`<strong>${plural(mal,'movimiento marcado no entra','movimientos marcados no entran')} al TXT</strong>: corrige lo que indica su columna «Revisión».`);
  el('idse-avisos').innerHTML=av.map(x=>'<p class="idse-aviso" role="note">'+x+'</p>').join('');
  const as=archivos(f),caja=el('idse-txt');
  caja.innerHTML=as.length?as.map(a=>`<button type="button" class="btn dark" data-idse-rp="${escH(a.rp)}">Descargar TXT${as.length>1?' · '+escH(a.rp):''} (${a.datos.length})</button>`).join(''):'<button type="button" class="btn dark" disabled>Descargar TXT</button>';
  caja.querySelectorAll('[data-idse-rp]').forEach(b=>b.onclick=()=>descargar(b.dataset.idseRp));
  const todas=el('idse-todas'),marcadas=cuenta(r=>r.incluir);
  if(todas){todas.checked=!!marcadas&&marcadas===f.length;todas.indeterminate=!!marcadas&&marcadas<f.length;todas.disabled=!f.length;}
 }
 function anotar(m,cambio){const k=claveDe(m);st.ed.set(k,{...st.ed.get(k),...cambio});}
 function editar(e){
  const x=e.target;
  if(x.id==='idse-todas'){for(const r of st.filas)anotar(r.m,{incluir:x.checked});revisarFilas();pintar();el('idse-todas').focus();return;}
  const i=Number(x.dataset?.idseI),campo=x.dataset?.idseCampo,r=st.filas[i];if(!campo||!r)return;
  if(campo==='umf'){const v=digitos(x.value);if(x.value!==v)x.value=v;if(v===r.datos.umf)return;}
  anotar(r.m,{[campo]:campo==='incluir'?x.checked:x.value});
  revisarFilas();
  for(const tr of el('idse-tabla').querySelectorAll('[data-idse-fila]')){ // las repetidas dependen de otras filas
   const n=st.filas[Number(tr.dataset.idseFila)];
   tr.className=claseFila(n);tr.querySelector('.idse-rev').textContent=textoRevision(n);tr.querySelector('[data-idse-campo="incluir"]').checked=n.incluir;
  }
  resumir();
 }
 function agregar(ms){
  const claves=new Set(ms.map(claveDe));st.agregados=st.agregados.filter(m=>!claves.has(claveDe(m))); // de otra semana: se mueve a ésta
  st.agregados.push(...ms.map(m=>({...m,agregado:true,semana_id:st.semana.id})));
  revisarFilas();st.pagina=Math.max(0,Math.ceil(st.filas.length/POR_PAGINA)-1);pintar();pintarAgregar();pintarExcepciones();el('idse-tabla').focus();
 }
 /* Modificaciones: cualquier persona de alta, con el SDI de su ficha (p. ej. si el cambio se capturó en otra semana). */
 function pintarAgregar(){
  const caja=el('idse-agregar'),I=N();caja.hidden=st.tipo!=='MODIFICACIONES'||esAjuste();if(caja.hidden)return;
  const ya=new Set(st.filas.map(r=>r.m.trabajador_id)),mia=m=>m.tipo==='MODIFICACION'&&m.semana_id===st.semana.id,propios=st.agregados.filter(mia).length;
  const libres=I.ordenar(st.datos.fichas.filter(w=>w.obra_id===st.obra.id&&!w.eliminado&&w.estatus!=='BAJA'&&!ya.has(w.id))
   .map(w=>({trabajador_id:w.id,tipo:'MODIFICACION',subtipo:'MODIFICACION',evento:'x'+st.semana.id,fecha:null,activo:w.estatus==='ACTIVO',sdi:I.importeSDI(w.sdi),...I.identidadDe(w,[],st.obra.id,rpCentro())}))),activos=libres.filter(m=>m.activo);
  caja.querySelector('div').innerHTML=`<p class="fhint">Va con el SDI que tiene hoy su ficha y la fecha que indiques.</p><div class="idse-agregar"><select id="idse-persona" aria-label="Persona"><option value="">Elige…</option><option value="*">Todo el personal activo (${activos.length})</option>${libres.map((m,i)=>`<option value="${i}">${escH(nombreDe(m)+(m.numero!=null?' · '+m.numero:''))}</option>`).join('')}</select><button type="button" class="btn" id="idse-agregar-ya">Agregar</button>${propios?`<button type="button" class="btn" id="idse-quitar">Quitar agregados (${propios})</button>`:''}</div>`;
  el('idse-agregar-ya').onclick=()=>{const v=el('idse-persona').value;if(v==='*')agregar(activos);else if(v!==''&&libres[Number(v)])agregar([libres[Number(v)]]);};
  if(propios)el('idse-quitar').onclick=()=>{for(const m of st.agregados)if(mia(m))st.ed.set(claveDe(m),{});st.agregados=st.agregados.filter(m=>!mia(m));revisarFilas();pintar();pintarAgregar();pintarExcepciones();};
 }
 function pintarExcepciones(){
  const I=N(),ya=new Set(st.agregados.filter(m=>m.semana_id===st.semana.id).map(claveDe)),papelera=st.resultado.papelera,det=el('idse-excepciones');
  const xs=I.ordenar(st.resultado.excepciones.filter(x=>delFiltro(x))).map(x=>({...x,evento:'e'+(x.evento||x.motivo+x.historial_id)})).filter(x=>!ya.has(claveDe(x)));
  det.hidden=esAjuste()||!xs.length&&!papelera;if(det.hidden)return;
  const omitidos=papelera?plural(papelera,'expediente del centro está en papelera y no se muestra','expedientes del centro están en papelera y no se muestran'):'';
  if(!xs.length){det.querySelector('summary').textContent=omitidos;det.querySelector('div').innerHTML='<p class="fhint">Si alguno tuvo movimientos en esta semana, restáuralo desde la papelera.</p>';return;}
  const grupos=new Map();for(const x of xs)grupos.set(x.motivo,(grupos.get(x.motivo)||0)+1);
  det.querySelector('summary').textContent=FILTROS[st.filtro].texto+' sin semana asignada: '+xs.length+' ('+[...grupos].map(([k,n])=>n+' '+(I.MOTIVOS_CORTOS[k]||k)).join(' · ')+')'+(omitidos?' · '+omitidos:'');
  det.querySelector('div').innerHTML='<p class="fhint">Corrige el dato en la ficha o, si el movimiento sí se presenta, agrégalo al archivo e indica su fecha.</p><div class="tbl-card idse-tabla-exc"><table class="idse"><thead><tr><th scope="col">Persona</th><th scope="col">NSS</th><th scope="col">Fecha registrada</th><th scope="col">Motivo</th><th scope="col"><span class="idse-oculto">Agregar</span></th></tr></thead><tbody>'
   +xs.map((x,i)=>'<tr><td>'+escH(nombreDe(x))+'</td><td class="idse-clave">'+escH(x.nss||'—')+'</td><td>'+escH(I.fechaTexto(x.fecha)||x.fecha||(x.fecha_previa?'Conserva '+I.fechaTexto(x.fecha_previa):'—'))+'</td><td>'+escH(I.MOTIVOS[x.motivo]||x.motivo)+(x.centro_relacionado?' ('+escH(x.centro_relacionado)+')':'')+'. '
    +(x.fecha_indicada?'Fecha en observaciones: '+escH(I.fechaTexto(x.fecha_indicada))+'. ':'')+(x.baja_relacionada?'Baja previa: '+escH(I.fechaTexto(x.baja_relacionada)||x.baja_relacionada)+'. ':'')+(x.capturado?'<small>Captura: '+escH(fechaMexico(String(x.capturado)))+'</small>':'')
    +`</td><td><button type="button" class="btn" data-idse-exc="${i}" aria-label="Agregar a ${escH(nombreDe(x))}">Agregar</button></td></tr>`).join('')+'</tbody></table></div>';
  det.querySelectorAll('[data-idse-exc]').forEach(b=>b.onclick=()=>{const x=xs[Number(b.dataset.idseExc)];agregar([{...x,fecha:x.motivo!=='ALTA_CONSERVA_ANTIGUEDAD'&&I.fechaValida(x.fecha)?x.fecha:x.fecha_indicada||null}]);});
 }
 /* TXT con un byte por carácter (Windows-1252), como lo leen IDSE y NOI. */
 function bajar(nombre,texto){
  const url=URL.createObjectURL(new Blob([bytes(texto)],{type:'text/plain;charset=windows-1252'})),x=document.createElement('a');
  x.href=url;x.download=nombre;document.body.appendChild(x);x.click();x.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
 }
 function descargar(rp){
  revisarFilas();
  const a=archivos(st.filas).find(x=>x.rp===rp);if(!a){resumir();return;}
  try{
   const nombre=nombreTxt(st.filtro,rp,st.obra,st.semana,esAjuste()?st.ajuste.vigencia:''),t=FILTROS[st.filtro],texto=contenido(st.tipo,a.datos);
   const entregar=()=>{
    bajar(nombre,texto);
    // Con qué SDI y fecha salió cada aumento del ajuste. Si no se puede anotar, el archivo es el mismo.
    const obra=st.obra.id,turno=st.turno,xs=st.filas.filter(r=>r.entra&&r.m.programado&&r.datos.registro===rp).map(r=>({id:r.m.trabajador_id,sdi:r.datos.sdi,fecha:r.datos.fecha}));
    if(xs.length)Promise.resolve(root.PLATINUM_AJUSTE?.anotarIdse(obra,xs)).then(n=>{if(!n)throw Error();if(st.turno===turno)Object.assign(st.salidas,n);}).catch(()=>aviso('TXT generado, pero no quedó anotado con qué SDI salió cada quien. Si después cambia un importe, compáralo con su acuse.','err'));
    aviso('TXT generado: '+plural(a.datos.length,t.uno,t.varios)+'. Súbelo en IDSE e importa aquí su acuse.','ok');
   };
   if(typeof root.registrarDescarga!=='function')return entregar();
   // Lleva NSS y salarios: se anota antes de entregarlo. Si no se pudo anotar, el mismo registro avisa y no se descarga.
   return root.registrarDescarga(nombre,{tipo:'OTRO',centros:[st.obra.id],renglones:a.datos.length,contiene:st.tipo==='BAJAS'?['NSS']:['NSS','CURP','SUELDOS']}).then(entregar,()=>{});
  }catch(e){aviso('No se pudo generar el TXT: '+textoError(e),'err');}
 }
 root.PLATINUM_DISPMAG=Object.freeze({abrir,bajar,TIPOS,FILTROS,CAUSAS,CAUSA_DE_MOTIVO,nombreImss,registro,pie,contenido,bytes,nombreTxt,limites,limitesDe,diaHabilSiguiente,revisar,sinRepetidos,archivos,_estado:()=>st});
})(typeof window!=='undefined'?window:globalThis);
