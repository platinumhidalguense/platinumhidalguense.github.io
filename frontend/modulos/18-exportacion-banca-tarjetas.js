/* ---------- EXPORTS CONTABLES (SUA / NOI / SIROC) ---------- */
function openExports(){
  modal(`
    <div class="m-head"><h2>🧮 Exports contables · ${esc(OBRA.nombre)}</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <div class="kv"><b>Registro patronal</b><span>${esc(OBRA.registro_patronal)||'— (agrégalo con el lápiz ✎ de la obra)'}</span></div>
      <div class="kv"><b>Registro SIROC</b><span>${esc(OBRA.registro_siroc)||'—'}</span></div>
      <p style="color:var(--mut);font-size:12.5px;margin:14px 0">Excel con la hoja <b>Trabajadores NUEVOS</b> y sus claves de puesto para NOI, más el <b>TXT de altas SUA</b>. Conserva las columnas del formato de contabilidad. Verificar en el sistema antes de aplicar.</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <button class="btn dark" onclick="openAltasNOI()">⬇ Concatenar TXT y Excel (NOI + SUA)</button>
        <button class="btn" onclick="closeModal();PLATINUM_FALTAS_NOI.abrir()">⬇ Faltas y vacaciones de la semana (NOI)</button>
        <button class="btn" onclick="closeModal();PLATINUM_DISPMAG.abrir()">⬇ DISPMAG: altas, bajas y salarios (IDSE)</button>
      </div>
      <div class="sect" style="margin-top:18px">Portales IMSS (donde se presentan los movimientos)</div>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <button class="btn" onclick="window.open('https://idse.imss.gob.mx/imss/','_blank')">🏥 IDSE — altas, bajas y modificaciones</button>
        <button class="btn" onclick="window.open('https://serviciosdigitales.imss.gob.mx','_blank')">🖥 Escritorio Virtual IMSS</button>
        <button class="btn" onclick="window.open('https://sipare.imss.gob.mx/','_blank')">💳 SIPARE — línea de captura de cuotas</button>
      </div>
      <p style="color:var(--mut);font-size:12px;margin-top:10px">Flujo: el sistema genera el DISPMAG → la contadora lo sube a IDSE con la e.firma → descarga el acuse PDF → se archiva aquí con 📥 Importar → el estatus IMSS del trabajador se actualiza solo.</p>
    </div>
    <div class="m-foot"><button class="btn" onclick="closeModal()">Cerrar</button></div>`,'md');
}

/* ---------- RESPUESTA DEL BANCO (un solo lugar para .exp y Excel, 2026-12-23) ----
   El banco contesta la requisición con un .exp de ancho fijo o con un Excel. Los dos se revisan igual:
   primero se muestra persona por persona qué se va a guardar, qué ya coincide, qué está en duda y qué rechazó
   el banco; nada se guarda hasta confirmar. Un dato dudoso (CLABE sin 18 dígitos o con dígito verificador
   equivocado, cuenta recortada, número convertido por Excel, cuenta de otra persona) no se puede marcar.
   Columnas fijas del .exp (0-index, renglones 02): CURP[2:20] EMAIL[20:70] TEL[70:80]
   NOMBRES[129:149] AP_PAT[149:169] AP_MAT[169:189] CUENTA[189:199]
   CLABE[215:233] CODE[233:248] DESC[248:300]. */
let IMPB=null;
function openImport(){return openImportExp();}
function openImportExp(){
  IMPB=null;
  modal(`
    <div class="m-head"><h2>🏦 Cargar respuesta del banco</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body">
      <p style="color:var(--mut);margin-bottom:12px">Sube el archivo que devuelve el banco a la requisición de tarjetas: el <b>.exp</b> o el <b>Excel</b> con CURP, CUENTA y CLABE. Verás persona por persona qué se va a guardar <b>antes de guardar nada</b>. Al terminar sale el <b>acuse de recepción para firmas</b>.</p>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr));margin-bottom:12px;align-items:end">
        <div><label for="impx-sem">No. de semana (para el acuse)</label><input id="impx-sem" type="number" value="${isoWeek()}"></div>
        <div><label for="impx-file">Archivo del banco</label><input type="file" id="impx-file" accept=".exp,.txt,.xlsx,.xls" onchange="bancoRespuestaLeer(this)"></div>
      </div>
      <div id="impx-prev" style="margin-top:12px;max-height:420px;overflow:auto"></div>
    </div>
    <div class="m-foot">
      <button class="btn" onclick="closeModal()">Cancelar</button>
      <button class="btn hide" id="impx-xls" onclick="exportExcelExp()">⬇ Descargar la lista en Excel</button>
      <button class="btn dark hide" id="impx-apply" onclick="applyImportExp()">💾 Guardar cuentas marcadas</button>
    </div>`,'lg');
}
function expClasifica(code,desc,ctaOk){
  const d=(desc||'').toUpperCase(); code=(code||'').toUpperCase().trim();
  if(d.includes('PLASTICO')&&d.includes('EXISTENTE')) return {res:'YA TIENE PLÁSTICO',motivo:'Cliente con cuenta y plástico existente'};
  if(d.includes('TARJETA YA')&&d.includes('ASIGNAD')) return {res:'YA TIENE PLÁSTICO',motivo:'La tarjeta ya estaba asignada'};
  if(code==='OK'&&ctaOk&&!d) return {res:'TARJETA CREADA',motivo:''};
  if(code==='OK'&&ctaOk) return {res:'TARJETA CREADA',motivo:desc};
  // rebote — deducir el motivo por palabras clave
  let mot=desc||('Rechazado por el banco'+(code?' ('+code+')':''));
  if(d.includes('CORREO')||d.includes('MAIL')) mot='Rebotó por CORREO — '+desc;
  else if(d.includes('TELEFON')||d.includes('CELULAR')) mot='Rebotó por TELÉFONO — '+desc;
  else if(d.includes('CURP')) mot='Rebotó por CURP — '+desc;
  else if(d.includes('SUCURSAL')||d.includes('CTA BBVA')||d.includes('CUENTA')) mot=desc;
  return {res:'REBOTÓ',motivo:mot};
}
/* Dígito verificador de la CLABE: pesos 3, 7 y 1 sobre los primeros 17 dígitos, sumando sólo la unidad de cada producto. */
function clabeVerificada(c){
  c=String(c||'');if(!RX.clabe.test(c))return false;
  const s=[...c.slice(0,17)].reduce((t,d,i)=>t+(Number(d)*[3,7,1][i%3])%10,0);
  return (10-s%10)%10===Number(c[17]);
}
/* Número de plástico de 16 dígitos: dígito verificador de tarjetas (Luhn). */
function tarjetaVerificada(c){
  c=String(c||'');if(!/^\d{16}$/.test(c))return false;
  return [...c].reduce((t,d,i)=>{let n=Number(d);if(i%2===0){n*=2;if(n>9)n-=9;}return t+n;},0)%10===0;
}
/* Lee una celda de Excel sin perder dígitos: devuelve lo leído y, si no es confiable, por qué. Excel sólo conserva 15 dígitos
   de un número; con más, los últimos ya no son los del banco aunque la celda se vea completa. */
function bancoCelda(c){
  if(!c||c.v===undefined||c.v===null||String(c.v).trim()==='')return {d:'',duda:''};
  if(c.t==='e')return {d:'',duda:'la celda trae un error de Excel'};
  if(c.t==='n'){
    const n=c.v;if(n===0)return {d:'',duda:''};
    if(!Number.isInteger(n)||n<0)return {d:String(c.w??n),duda:'el dato no es un número de cuenta'};
    const s=n<1e21?BigInt(n).toString():String(n),w=String(c.w??'').replace(/[\s-]/g,'');
    if(s.length>15)return {d:String(c.w??n),duda:'Excel lo guardó como número y perdió sus últimos dígitos'};
    return {d:/^\d+$/.test(w)&&Number(w)===n?w:s,duda:''}; // el formato 0000000000 conserva los ceros iniciales
  }
  const s=String(c.v).trim().replace(/^'/,'');
  if(/^\d+([.,]\d+)?\s*E\s*[+-]?\s*\d+$/i.test(s))return {d:s,duda:'viene en notación científica y perdió dígitos'};
  const d=s.replace(/[\s-]/g,'');
  if(/^\d+$/.test(d))return {d:/^0+$/.test(d)?'':d,duda:''};
  return /\d/.test(s)?{d:s,duda:`trae letras o signos («${s.slice(0,30)}»)`}:{d:'',duda:''};
}
/* Comprueba la pareja cuenta/CLABE. `dudas` impide guardar; `avisos` deja la fila sin marcar para que alguien la revise. */
function bancoRevisarDatos(cta,clabe){
  let c=cta.d,k=clabe.d;const dudas=[],avisos=[];
  if(cta.duda)dudas.push('CUENTA: '+cta.duda);
  if(clabe.duda)dudas.push('CLABE: '+clabe.duda);
  if(!dudas.length&&!k&&clabeVerificada(c)){k=c;c='';} // el banco puso la CLABE en la columna de cuenta
  if(k&&!clabe.duda){
    if(!RX.clabe.test(k))dudas.push(`CLABE: trae ${k.length} dígitos y deben ser 18`);
    else if(!clabeVerificada(k))dudas.push('CLABE: su último dígito no corresponde; está mal copiada o recortada');
  }
  if(c&&!cta.duda){
    const otro=clabeVerificada(k)&&k.slice(0,3)!=='012';
    if(c.length===16&&!tarjetaVerificada(c))dudas.push('CUENTA: el número de tarjeta de 16 dígitos no es válido; está mal copiado o recortado');
    else if(c.length!==16&&!(otro?/^\d{8,20}$/:/^\d{10}$/).test(c))dudas.push(`CUENTA: trae ${c.length} dígitos; una cuenta BBVA tiene 10 y una tarjeta 16`);
    else if(!dudas.length&&c.length===10&&k.slice(0,3)==='012'&&k.slice(7,17)!==c)avisos.push('La CUENTA y la CLABE no parecen ser de la misma cuenta');
  }
  return {cta:c,clabe:k,dudas,avisos};
}
/* La ficha a la que corresponde la CURP: primero la vigente del centro abierto; si hay varias vigentes en otros centros no se elige sola. */
function bancoFicha(curp,base){
  const t=base.filter(w=>String(w.curp||'').toUpperCase()===curp);if(!t.length)return {w:null,duda:''};
  const v=t.filter(w=>w.estatus!=='BAJA');
  if(!v.length)return {w:t.find(w=>w.obra_id===OBRA?.id)||t[0],duda:'Está dado de baja: si aún se le debe pagar, captura la cuenta en su ficha'};
  const aqui=v.filter(w=>w.obra_id===OBRA?.id);
  if(aqui.length===1)return {w:aqui[0],duda:''};
  return {w:v[0],duda:v.length===1?'':'Aparece vigente en más de un centro: abre el centro donde cobra y vuelve a cargar el archivo'};
}
function bancoCuentaActual(w){const c=String(w?.cuenta||'').trim();return c.toUpperCase()==='CREAR'?'':c;}
/* Clasifica una fila contra la ficha. Lo que ya existe nunca se marca solo. */
function bancoEstado(x){
  x.sel=false;
  if(!x.w)x.estado='SINREGISTRO';
  else if(x.res==='REBOTÓ')x.estado='RECHAZADO';
  else if(x.dudas.length)x.estado='REVISAR';
  else if(!x.cta&&!x.clabe){x.dudas.push('El archivo no trae cuenta ni CLABE');x.estado='REVISAR';}
  else{
    const c=bancoCuentaActual(x.w),k=String(x.w.clabe||'').trim(),dc=x.cta&&c&&x.cta!==c,dk=x.clabe&&k&&x.clabe!==k;
    if((dc&&!x.clabe&&k)||(dk&&!x.cta&&c)){x.dudas.push(`Trae ${dc?'otra cuenta pero no su CLABE':'otra CLABE pero no su cuenta'}: si de verdad cambió, captura las dos en su ficha`);x.estado='REVISAR';}
    else if(dc||dk)x.estado='CONFLICTO';
    else if((x.cta&&!c)||(x.clabe&&!k)){x.estado='ASIGNAR';x.sel=!x.avisos.length;}
    else x.estado='COINCIDE';
  }
  return x;
}
function bancoFila(d,base){
  const f=bancoFicha(d.curp,base),r=bancoRevisarDatos(d.ctaCelda,d.clabeCelda);
  const x=bancoEstado({...d,cta:r.cta,clabe:r.clabe,dudas:[...(f.duda?[f.duda]:[]),...r.dudas],avisos:r.avisos,w:f.w});
  // 29/12/2026: sin CURP utilizable no se sabe de quién es la cuenta. Antes el renglón desaparecía; ahora queda a la vista, EN DUDA.
  if(!RX.curp.test(d.curp)){x.ilegible=true;x.w=null;x.sel=false;x.estado='REVISAR';x.dudas.unshift(d.curp?'CURP ilegible en el archivo: está incompleta o mal escrita':'El archivo no trae la CURP de este renglón');}
  return x;
}
async function parseImportExp(buf){
  let txt;try{txt=new TextDecoder('utf-8',{fatal:true}).decode(buf);}catch(e){txt=new TextDecoder('windows-1252').decode(buf);}
  const lineas=txt.split(/\r?\n/).filter(l=>l.startsWith('02'));
  if(!lineas.length)throw Error('No encontré registros de detalle (02). ¿Es el archivo .exp que responde el banco?');
  const {data:base,error}=await leerPorEmpresa('trabajadores','*',q=>q.eq('eliminado',false));
  if(error)throw Error('No se pudo consultar a los trabajadores: '+error.message);
  return lineas.map(l=>{
    const g=(a,b)=>l.slice(a,b).trim();
    const celda=s=>bancoCelda({t:'s',v:s});
    const curp=g(2,20).toUpperCase(),ctaCelda=celda(g(189,199)),clabeCelda=celda(g(215,233)),code=g(233,248),desc=g(248,300);
    return bancoFila({curp,email:g(20,70),tel:g(70,80).replace(/\D/g,''),nombre:[g(129,149),g(149,169),g(169,189)].filter(Boolean).join(' '),
      ctaCelda,clabeCelda,code,desc,...expClasifica(code,desc,!!ctaCelda.d)},base||[]);
  });
}
async function parseImport(buf){
  let wb;try{wb=XLSX.read(buf,{type:'array'});}catch(e){throw Error('No pude leer el archivo. ¿Es un Excel válido?');}
  const limpio=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().trim();
  // El banco puede repartir a las personas en varias hojas: se leen todas las que tengan CURP con CUENTA o CLABE.
  const hojas=[];let conCurp=false;
  for(const n of wb.SheetNames){
    const ws=wb.Sheets[n];if(!ws?.['!ref'])continue;const rango=XLSX.utils.decode_range(ws['!ref']);
    for(let fila=rango.s.r;fila<=rango.e.r;fila++){
      const H=[];for(let c=0;c<=rango.e.c;c++)H[c]=limpio(ws[XLSX.utils.encode_cell({r:fila,c})]?.v);
      if(!H.some(x=>x.includes('CURP')))continue;
      const col=(...pruebas)=>{for(const p of pruebas){const i=H.findIndex(h=>h&&p(h));if(i>=0)return i;}return -1;};
      const iCurp=col(h=>h==='CURP',h=>h.includes('CURP')),iClabe=col(h=>h==='CLABE',h=>h.includes('CLABE')),
        iCta=col(h=>h==='CUENTA',h=>h.includes('CUENTA')&&!h.includes('CLABE'),h=>h.includes('TARJETA')&&!h.includes('RESOLUC')),
        iRes=col(h=>h.includes('RESOLUC'),h=>h.includes('RESULTADO'),h=>h.includes('MOTIVO')),iNom=col(h=>h.includes('NOMBRE'));
      conCurp=true;if(iCta>=0||iClabe>=0)hojas.push({ws,rango,fila,iCurp,iClabe,iCta,iRes,iNom});
      break;
    }
  }
  if(!conCurp)throw Error('No encontré una fila de encabezados con la columna CURP.');
  if(!hojas.length)throw Error('El archivo no trae columnas CUENTA ni CLABE.');
  const {data:base,error}=await leerPorEmpresa('trabajadores','*',q=>q.eq('eliminado',false));
  if(error)throw Error('No se pudo consultar a los trabajadores: '+error.message);
  const filas=[];
  for(const {ws,rango,fila,iCurp,iClabe,iCta,iRes,iNom} of hojas)for(let i=fila+1;i<=rango.e.r;i++){
    const celda=c=>c<0?null:ws[XLSX.utils.encode_cell({r:i,c})],texto=c=>String(celda(c)?.w??celda(c)?.v??'').trim();
    const curp=texto(iCurp).toUpperCase().replace(/\s/g,'');
    if(!RX.curp.test(curp)){
      // Encabezados repetidos, totales y pies de hoja no son personas; un renglón con nombre, cuenta o CLABE sí se muestra.
      const t=[iNom,iCurp].map(c=>limpio(texto(c)).replace(/[^A-Z0-9 ]/g,' ').trim()),nombre=t[0].split(/\s+/).filter(x=>x.length>1).length>1;
      if(t.some(x=>/^((SUB|GRAN )?TOTAL|CURP|NOMBRE|NOTA|ELABOR|AUTORIZ|FIRMA)/.test(x))||!(nombre||[iCta,iClabe].some(c=>/\d{4}/.test(texto(c)))))continue;
    }
    const ctaCelda=bancoCelda(celda(iCta)),clabeCelda=bancoCelda(celda(iClabe)),desc=texto(iRes),hay=!!(ctaCelda.d||clabeCelda.d),D=limpio(desc);
    // Sin cuenta y con resolución escrita, el banco la rechazó; con cuenta, manda la resolución si dice que rebotó.
    const c=hay&&!/RECHAZ|REBOT|NO PROCED/.test(D)?expClasifica('OK',D,true):desc&&(hay||!/\bOK\b|ALTA|CREAD|APROBAD|AUTORIZAD|EXITOS/.test(D))?{res:'REBOTÓ',motivo:expClasifica('',desc,false).motivo}:{res:'SIN RESPUESTA',motivo:desc};
    filas.push(bancoFila({curp,email:'',tel:'',nombre:texto(iNom).toUpperCase(),ctaCelda,clabeCelda,code:'',desc,...c},base||[]));
  }
  if(!filas.length)throw Error('No encontré personas en el archivo: ningún renglón trae CURP, nombre ni cuenta.');
  // La hoja con la solicitud repite a las personas sin cuenta ni resolución: si en otro renglón el banco sí contestó, ése es el que vale.
  const dice=x=>x.cta||x.clabe||x.desc,contestadas=new Set(filas.filter(x=>!x.ilegible&&dice(x)).map(x=>x.curp));
  return filas.filter(x=>x.ilegible||dice(x)||!contestadas.has(x.curp));
}
/* Una cuenta no puede quedar en dos personas: se compara dentro del archivo y, con el servidor, contra todos los centros. */
async function bancoComprobarDuplicados(filas,servidor){
  const duda=(x,t)=>{x.dudas.push(t);x.estado='REVISAR';x.sel=false;};
  const porCurp={};filas.filter(x=>!x.ilegible).forEach(x=>(porCurp[x.curp]=porCurp[x.curp]||[]).push(x));
  for(const g of Object.values(porCurp))if(g.length>1&&new Set(g.map(x=>x.cta+'|'+x.clabe+'|'+x.res)).size>1)g.filter(x=>x.w).forEach(x=>duda(x,'La misma CURP viene dos veces con datos distintos'));
  else g.slice(1).forEach(x=>{x.repetida=true;x.sel=false;});
  for(const k of ['cta','clabe']){
    const m={};filas.forEach((x,i)=>{if(x[k])(m[x[k]]=m[x[k]]||new Set()).add(x.ilegible?'?'+i:x.curp);});
    filas.forEach(x=>{if(x[k]&&m[x[k]].size>1&&x.w&&['ASIGNAR','CONFLICTO'].includes(x.estado))duda(x,`La misma ${k==='cta'?'cuenta':'CLABE'} viene para otra persona del archivo`);});
  }
  if(!servidor)return;
  const cola=filas.filter(x=>!x.repetida&&['ASIGNAR','CONFLICTO'].includes(x.estado));let i=0;
  const uno=async()=>{while(i<cola.length){const x=cola[i++];
    try{const {data,error}=await sb.rpc('trabajador_cuenta_duplicada',{p_trabajador_id:x.w.id,p_curp:x.curp,p_cuenta:x.cta||'',p_clabe:x.clabe||''});
      if(error)throw error;
      const n=Number(data?.clabe)?'CLABE':Number(data?.cuenta)?'cuenta':'';
      if(n)duda(x,`La ${n} ya es de otra persona${data.centro?' en '+data.centro:''}`);
    }catch(e){duda(x,'No se pudo comprobar si la cuenta es de otra persona ('+(typeof textoError==='function'?textoError(e):e?.message||e)+'). Vuelve a cargar el archivo');}}};
  await Promise.all(Array.from({length:Math.min(6,cola.length)},uno));
}
async function bancoRespuestaLeer(inp){
  const file=inp.files[0];if(!file)return;
  const turno=IMPB={archivo:file.name,filas:[],ocupado:true};
  $('impx-xls').classList.add('hide');$('impx-apply').classList.add('hide');
  $('impx-prev').innerHTML=skeletonRows(7,'1.4fr 1fr 1fr 1.2fr','Leyendo la respuesta del banco y comprobando las cuentas...');
  try{
    const buf=await file.arrayBuffer(),b=new Uint8Array(buf);
    const excel=/\.xlsx?$/i.test(file.name)||(b[0]===0x50&&b[1]===0x4b)||(b[0]===0xd0&&b[1]===0xcf);
    const filas=await (excel?parseImport(buf):parseImportExp(buf));
    await bancoComprobarDuplicados(filas,puedeEditarTrabajador());
    if(IMPB!==turno||!$('impx-prev'))return;
    turno.filas=filas;turno.ocupado=false;
    renderImportExp();
    $('impx-xls').classList.remove('hide');
    $('impx-apply').classList.toggle('hide',!puedeEditarTrabajador()||!filas.some(x=>x.w&&!x.repetida&&x.estado!=='REVISAR'));
  }catch(e){if(IMPB===turno&&$('impx-prev'))$('impx-prev').innerHTML=`<div class="empty" role="alert">${esc(typeof textoError==='function'?textoError(e):e?.message||e)}</div>`;inp.value='';}
}
const IMPB_ESTADOS={ASIGNAR:['SE GUARDARÁ','imp-ASIGNAR'],CONFLICTO:['YA TIENE OTRA','imp-CONFLICTO'],REVISAR:['EN DUDA','imp-CONFLICTO'],RECHAZADO:['LO RECHAZÓ EL BANCO','imp-CONFLICTO'],COINCIDE:['YA COINCIDE','imp-COINCIDE'],SINREGISTRO:['NO ESTÁ EN LA BASE','imp-SINREGISTRO']};
function bancoMarcar(i,v){if(!IMPB?.filas[i])return;IMPB.filas[i].sel=v;bancoContar();}
function bancoContar(){const n=(IMPB?.filas||[]).filter(x=>x.sel).length,b=$('impx-apply');if(b&&!IMPB.ocupado)b.innerHTML=n?`💾 Guardar ${n} cuenta${n===1?'':'s'} y generar acuse`:'💾 Registrar respuesta y generar acuse';}
function renderImportExp(){
  const F=IMPB?.filas||[],cnt=e=>F.filter(x=>x.estado===e&&!x.repetida).length,orden=['REVISAR','CONFLICTO','RECHAZADO','SINREGISTRO','ASIGNAR','COINCIDE'];
  const motivo=x=>[...x.dudas,...x.avisos].map(t=>`<span style="color:var(--red)">${esc(t)}</span>`).concat(x.motivo?[esc(x.motivo)]:[],x.repetida?['Renglón repetido en el archivo']:[]).join('<br>')||'—';
  $('impx-prev').innerHTML=`<style>@media(max-width:640px){#impx-prev .imp-row.head{display:none}#impx-prev .imp-row{grid-template-columns:26px 1fr}#impx-prev .imp-row>span:nth-child(n+3){grid-column:2}}</style>
    <div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap">${['ASIGNAR','COINCIDE','CONFLICTO','REVISAR','RECHAZADO','SINREGISTRO'].map(e=>`<span class="imp-tag ${IMPB_ESTADOS[e][1]}">${IMPB_ESTADOS[e][0]}: ${cnt(e)}</span>`).join('')}</div>
    <div class="imp-row head"><span></span><span>Trabajador</span><span>Cuenta / CLABE del banco</span><span>Dato actual en la ficha</span><span>Resultado</span></div>
    ${F.map((x,i)=>[x,i]).sort((a,b)=>orden.indexOf(a[0].estado)-orden.indexOf(b[0].estado)||a[1]-b[1]).map(([x,i])=>`<div class="imp-row">
      <span>${['ASIGNAR','CONFLICTO'].includes(x.estado)&&!x.repetida?`<input type="checkbox" style="width:auto" aria-label="Guardar la cuenta de ${esc(x.w?fullName(x.w):x.nombre)}" ${x.sel?'checked':''} ${puedeEditarTrabajador()?'':'disabled'} onchange="bancoMarcar(${i},this.checked)">`:''}</span>
      <span><b>${esc(x.w?fullName(x.w):(x.nombre||(x.ilegible?'(sin nombre en el archivo)':'(no está en la base)')))}</b><br><span style="color:var(--mut);font-size:11px">${esc(x.curp)}</span></span>
      <span>${esc(x.cta)||'—'}<br><span style="color:var(--mut);font-size:11px">${esc(x.clabe)||'—'}</span></span>
      <span>${x.w?(esc(x.w.cuenta)||'—')+'<br><span style="color:var(--mut);font-size:11px">'+(esc(x.w.clabe)||'—')+'</span>':'—'}</span>
      <span><span class="imp-tag ${IMPB_ESTADOS[x.estado][1]}">${IMPB_ESTADOS[x.estado][0]}</span><br><span style="font-size:11.5px;color:var(--mut)">${motivo(x)}</span></span>
    </div>`).join('')}
    <p style="margin-top:10px;font-size:12px;color:var(--mut)">${puedeEditarTrabajador()?'Se guardan las marcadas. <b>YA TIENE OTRA</b> sólo se cambia si tú la marcas. <b>EN DUDA</b> no se guarda: pide al banco el archivo corregido o captura el dato en la ficha.':'Tu usuario es de sólo consulta: puedes revisar y descargar la lista, no guardar.'}</p>`;
  bancoContar();
}
function exportExcelExp(){
  const F=IMPB?.filas||[];
  if(!F.length){toast('Primero sube el archivo del banco.','err');return;}
  const rows=[],styles=[];
  rows.push(['RESPUESTA DEL BANCO — TARJETAS DE NÓMINA · '+new Date(today()+'T12:00').toLocaleDateString('es-MX')]); styles.push(ST.title);
  rows.push(['NO.','CURP','NOMBRE (BANCO)','NOMBRE (BASE)','RESULTADO','CUENTA','CLABE','BANCO','TELÉFONO','CORREO','RESOLUCIÓN DEL BANCO','No. TRAB.','EN EL SISTEMA','OBSERVACIONES']); styles.push(ST.head);
  const rs=[ST.cellC,ST.cellC,ST.cell,ST.cell,ST.cellC,ST.cellC,ST.cellC,ST.cellC,ST.cellC,ST.cell,ST.cell,ST.cellC,ST.cellC,ST.cell];
  F.forEach((x,i)=>{
    rows.push([i+1,x.curp,x.nombre,x.w?fullName(x.w):'',x.res,x.cta,x.clabe,bankFromClabe(x.clabe)||'',x.tel,x.email,x.desc||x.motivo,x.w?(x.w.no_trab??''):'',
      x.hecho||IMPB_ESTADOS[x.estado][0],[...x.dudas,...x.avisos,x.causa||''].filter(Boolean).join('. ')]);
    styles.push(rs);
  });
  const ws=buildSheet(rows,styles,[5,20,26,26,18,18,20,10,12,30,36,9,22,48],[{s:{r:0,c:0},e:{r:0,c:13}}],[{hpt:24},{hpt:26}]);
  ws['!autofilter']={ref:XLSX.utils.encode_range({s:{r:1,c:0},e:{r:1+F.length,c:13}})};
  const wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,ws,'RESPUESTA BANCO');
  dl(wb,`RESPUESTA_BANCO_TARJETAS_${today()}.xlsx`);
  toast('Lista de la respuesta del banco generada.','ok');
}
/* Simulación semanal 09/12/2026 (R-1): con la RLS, un UPDATE sin permiso no da error: responde 204 sin filas. Antes se
   contaba como aplicado y se generaba el acuse aunque nada se guardó (p. ej. con un usuario de sólo consulta). Ahora se
   exige permiso de escritura antes de empezar y cada cuenta cuenta como aplicada sólo si el servidor devuelve la fila. */
function cuentasExigirEscritura(){
  if(typeof PUEDE_EDITAR_TRABAJADORES!=='undefined'&&!PUEDE_EDITAR_TRABAJADORES){toast('Tu usuario no tiene permiso para modificar cuentas de trabajadores. No se aplicó nada.','err');return false;}
  return true;
}
/* `version`: la ficha tal como se revisó. Si otra persona la cambió mientras tanto, no se pisa lo que capturó. */
async function cuentasActualizar(id,upd,version){
  // Si se pierde la respuesta se relee la ficha: la cuenta que sí quedó guardada cuenta como guardada y entra al acuse.
  const {error,ajeno}=await guardarCambio('trabajadores',id,upd,version,{que:'la cuenta',ignorar:['observaciones']});
  if(ajeno)return {ok:false,error:'La ficha cambió mientras revisabas (o ya no tienes acceso a ella). Vuelve a cargar el archivo.'};
  return error?{ok:false,error:(typeof textoError==='function'?textoError(error):error.message)}:{ok:true};
}
function bancoCambios(x){
  const upd={},c=bancoCuentaActual(x.w),k=String(x.w.clabe||'').trim(),obs=String(x.w.observaciones||'');
  if(x.cta&&x.cta!==c)upd.cuenta=x.cta;else if(!x.cta&&!c&&x.w.cuenta)upd.cuenta=''; // contestó sólo con CLABE: deja de estar en CREAR
  if(x.clabe&&x.clabe!==k)upd.clabe=x.clabe;
  upd.banco=bankFromClabe(x.clabe||k)||x.w.banco||'BBVA';
  if(x.res==='YA TIENE PLÁSTICO'&&!obs.toUpperCase().includes('EXISTENTE'))upd.observaciones=(obs?obs+' | ':'')+'BANCO: TARJETA EXISTENTE'+(x.motivo?' ('+x.motivo.toUpperCase()+')':'');
  return upd;
}
/* El resultado de cada persona queda guardado para que la requisición muestre por qué la rechazó el banco. */
async function bancoRegistrarRespuestas(filas,archivo){
  const f=filas.filter(x=>x.w&&!x.repetida&&['TARJETA CREADA','YA TIENE PLÁSTICO','REBOTÓ'].includes(x.res));if(!f.length)return '';
  try{const r=await sb.rpc('banco_respuestas_registrar',{p_archivo:archivo,p_filas:f.map(x=>({trabajador_id:x.w.id,resultado:x.res,motivo:String(x.motivo||'').slice(0,300)}))});
    if(r.error)throw r.error;return '';}
  catch(e){return 'No quedó guardado el motivo de los rechazos ('+(typeof textoError==='function'?textoError(e):e?.message||e)+'). Descarga la lista para conservarlo.';}
}
/* Última respuesta del banco por persona del centro: la requisición dice a quién rechazó y por qué, para corregirlo antes de pedirla otra vez. */
let BANCO_RECHAZOS={obra:null,por:{}};
async function bancoRechazosCargar(alTerminar){
  const obra=OBRA?.id;BANCO_RECHAZOS={obra,por:{}};
  const {data,error}=await fetchAllRows(()=>sb.from('banco_respuestas_tarjeta').select('trabajador_id,resultado,motivo,created_at').eq('obra_id',obra).order('created_at',{ascending:false}));
  if(OBRA?.id!==obra||BANCO_RECHAZOS.obra!==obra)return;
  if(error)BANCO_RECHAZOS.error=error.message;
  else for(const r of data||[])if(!BANCO_RECHAZOS.por[r.trabajador_id])BANCO_RECHAZOS.por[r.trabajador_id]=r;
  if($('rq-prev'))alTerminar?.();
}
function bancoRechazosAviso(crear){
  if(BANCO_RECHAZOS.obra!==OBRA?.id)return '';
  if(BANCO_RECHAZOS.error)return '<p class="fhint">No se pudo consultar si el banco ya había rechazado a alguien.</p>';
  const r=crear.map(w=>({w,r:BANCO_RECHAZOS.por[w.id]})).filter(x=>x.r?.resultado==='REBOTÓ');if(!r.length)return '';
  return `<div style="margin-top:12px"><b style="color:var(--red)">El banco ya rechazó a ${r.length===1?'una persona':r.length+' personas'} de esta lista</b><p class="fhint">Corrige el dato en su ficha antes de volver a pedir la tarjeta; si no, la rechazará otra vez.</p>
    ${r.map(x=>`<div class="hist-item"><b>${esc(fullName(x.w))}</b> · ${fmtD(fechaMexico(x.r.created_at))}<div style="font-size:12.5px">${esc(x.r.motivo||'Sin motivo indicado')}</div><button class="btn" style="padding:3px 8px;margin-top:4px" onclick="openForm('${esc(x.w.id)}')">Corregir ficha</button></div>`).join('')}</div>`;
}
async function applyImportExp(){
  const I=IMPB;if(!I||I.ocupado||!cuentasExigirEscritura())return;
  const sel=I.filas.filter(x=>x.sel&&x.w&&['ASIGNAR','CONFLICTO'].includes(x.estado)&&!x.repetida),cambia=sel.filter(x=>x.estado==='CONFLICTO'),duda=I.filas.filter(x=>x.estado==='REVISAR'&&!x.repetida).length;
  if(sel.length&&!confirm(`¿Guardar la cuenta de ${sel.length} persona(s) y generar el acuse para firmas?${cambia.length?`\n\nATENCIÓN: a ${cambia.length} se le cambia la cuenta que ya tenía:\n${cambia.slice(0,12).map(x=>'· '+fullName(x.w)+': '+(bancoCuentaActual(x.w)||x.w.clabe)+' → '+(x.cta||x.clabe)).join('\n')}${cambia.length>12?'\n· y '+(cambia.length-12)+' más':''}`:''}${duda?`\n\nQueda${duda===1?'':'n'} fuera, sin guardar y sin acuse, ${duda} EN DUDA.`:''}`))return;
  if(IMPB!==I)return;
  I.ocupado=true;markWrite();
  const sem=$('impx-sem')?.value||isoWeek(),btn=$('impx-apply'),obra=OBRA.id;
  let n=0,aviso='';
  const guardar=async()=>{for(const x of I.filas){
    if(x.repetida)continue;
    if(sel.includes(x)){
      if(btn)btn.innerHTML=`<span class="spin"></span> Guardando ${++n} de ${sel.length}…`;
      const r=await cuentasActualizar(x.w.id,bancoCambios(x),x.w.updated_at);
      x.hecho=r.ok?'GUARDADA':'NO SE GUARDÓ';x.causa=r.ok?'':r.error;
    }else if(x.estado==='COINCIDE')x.hecho='YA COINCIDÍA';
    else{x.hecho='NO SE GUARDÓ';x.causa={CONFLICTO:'Ya tiene otra cuenta y no se marcó para cambiarla',ASIGNAR:'No se marcó',SINREGISTRO:'La CURP no está en la base'}[x.estado]||'';}
  }
  aviso=await bancoRegistrarRespuestas(I.filas,I.archivo);};
  await(btn&&typeof ocupado==='function'?ocupado(btn,guardar):guardar()); // no se cierra la ventana a media lista
  // El acuse lleva sólo a quien de verdad tiene en su ficha la cuenta que contestó el banco.
  I.acuse=I.filas.filter(x=>x.hecho==='GUARDADA'||x.hecho==='YA COINCIDÍA').map(x=>({nombre:fullName(x.w),cuenta:x.cta||bancoCuentaActual(x.w)||x.clabe,contratista:x.w.contratista||'',res:x.motivo||x.res}));
  I.sem=sem;I.ocupado=false;
  const ok=I.filas.filter(x=>x.hecho==='GUARDADA').length,mal=I.filas.filter(x=>x.hecho==='NO SE GUARDÓ'&&!x.repetida);
  if(IMPB===I&&$('impx-prev'))bancoResultado(ok,mal,aviso);
  toast(`Respuesta del banco: ${ok} cuenta(s) guardada(s)${mal.length?`, ${mal.length} sin guardar (revisa la lista)`:''}.`,mal.some(x=>x.sel)?'err':mal.length?'warn':'ok');
  if(I.acuse.length)exportAcuseTarjetas(I.acuse,sem);
  if(OBRA?.id===obra)await loadObraData(obra);
}
function bancoResultado(ok,mal,aviso){
  const I=IMPB,ya=I.filas.filter(x=>x.hecho==='YA COINCIDÍA').length;
  $('impx-prev').innerHTML=`<h3 role="status" style="font-size:15px;margin-bottom:6px;color:var(--${mal.length?'amber':'green'})">${ok} cuenta(s) guardada(s)${ya?` · ${ya} ya coincidían`:''}${mal.length?` · ${mal.length} sin guardar`:''}</h3>
    ${aviso?`<p style="color:var(--red);font-size:12.5px">${esc(aviso)}</p>`:''}
    ${mal.length?`<p class="fhint">Estas personas siguen igual que antes. El motivo de los rechazos se ve también en la Requisición de tarjetas.</p>${mal.map(x=>`<div class="hist-item"><b>${esc(x.w?fullName(x.w):(x.nombre||x.curp))}</b> <span style="color:var(--mut);font-size:11.5px">${esc(x.curp)}</span><div style="font-size:12.5px">${esc([IMPB_ESTADOS[x.estado][0],...x.dudas,...x.avisos,x.estado==='RECHAZADO'?x.motivo:'',x.causa].filter(Boolean).join(' · '))}</div></div>`).join('')}`:''}
    ${I.acuse.length?'':'<p class="fhint">No se generó acuse: ninguna cuenta quedó guardada.</p>'}`;
  const pie=$('impx-apply')?.closest('.m-foot');
  if(pie)pie.innerHTML=`<button class="btn" onclick="closeModal()">Cerrar</button><button class="btn" onclick="exportExcelExp()">⬇ Descargar resultado en Excel</button>${I.acuse.length?'<button class="btn dark" onclick="exportAcuseTarjetas(IMPB.acuse,IMPB.sem)">⬇ Acuse para firmas</button>':''}`;
}

/* ---------- ACUSE DE RECEPCIÓN DE TARJETAS (para firma) ---------- */
function exportAcuseTarjetas(lista,sem){
  const AZ={t:{font:{bold:true,sz:16,color:{rgb:'FFFFFF'},name:'Calibri'},fill:{fgColor:{rgb:'004A87'}},alignment:{horizontal:'center',vertical:'center'}},
    s:{font:{bold:true,sz:12,color:{rgb:'0B2E4F'},name:'Calibri'},fill:{fgColor:{rgb:'EAF3FC'}},alignment:{horizontal:'center',vertical:'center'}},
    l:{font:{sz:10,color:{rgb:'333333'},name:'Calibri'},fill:{fgColor:{rgb:'EAF3FC'}},alignment:{horizontal:'center',vertical:'center',wrapText:true}},
    h:{font:{bold:true,sz:10,color:{rgb:'FFFFFF'},name:'Calibri'},fill:{fgColor:{rgb:'004A87'}},alignment:{horizontal:'center',vertical:'center'},border:BORD},
    c:{font:{sz:11,name:'Calibri'},border:BORD,alignment:{vertical:'center'}},
    cb:{font:{bold:true,sz:11,name:'Calibri'},border:BORD,alignment:{vertical:'center'}},
    cc:{font:{sz:11,name:'Calibri'},border:BORD,alignment:{horizontal:'center',vertical:'center'}},
    r:{font:{sz:9,color:{rgb:'555555'},name:'Calibri'},border:BORD,alignment:{vertical:'center',wrapText:true}},
    f:{font:{bold:true,sz:11,color:{rgb:'FFFFFF'},name:'Calibri'},fill:{fgColor:{rgb:'004A87'}},alignment:{horizontal:'center',vertical:'center'}},
    p:{font:{sz:9,color:{rgb:'555555'},name:'Calibri'},fill:{fgColor:{rgb:'EAF3FC'}},alignment:{horizontal:'center',vertical:'center'}}};
  const codigoEmp=empresaDeObra(OBRA),emp={razon:CFGEMP['empresa_'+codigoEmp]?.razon||razonSocialEmpresa(codigoEmp),rfc:CFGEMP['empresa_'+codigoEmp]?.rfc||''};

  /* Una hoja de firmas (hoja carta horizontal completa) para un grupo */
  const hojaFirmas=(grupo,titulo)=>{
    const rows=[],styles=[],hs=[];
    rows.push(['ACUSE DE RECIBO — TARJETA DE NÓMINA']); styles.push(AZ.t); hs.push({hpt:36});
    rows.push([`SEMANA ${sem}   |   ${titulo}   |   Fecha de entrega: ______ / ______ / ${new Date().getFullYear()}`]); styles.push(AZ.s); hs.push({hpt:24});
    rows.push(['Por este medio, el trabajador declara haber recibido de conformidad la tarjeta bancaria de nómina correspondiente a la semana indicada.']); styles.push(AZ.l); hs.push({hpt:30});
    rows.push(['#','NOMBRE COMPLETO','NO. DE CUENTA','FIRMA DE CONFORMIDAD','RESOLUCIÓN DEL BANCO']); styles.push(AZ.h); hs.push({hpt:26});
    const hFila=Math.max(30,Math.min(100,Math.floor(412/Math.max(1,grupo.length)))); // llena el alto de la hoja carta
    grupo.forEach((x,i)=>{
      rows.push([i+1,x.nombre,x.cuenta,'',x.res]);
      styles.push([AZ.cc,AZ.cb,AZ.cc,AZ.c,AZ.r]); hs.push({hpt:hFila});
    });
    rows.push([`TOTAL DE TRABAJADORES: ${grupo.length}`]); styles.push(AZ.f); hs.push({hpt:22});
    rows.push([`Documento elaborado por Recursos Humanos  —  ${emp.razon}${emp.rfc?'  |  RFC: '+emp.rfc:''}`]); styles.push(AZ.p); hs.push({hpt:18});
    const merges=[{s:{r:0,c:0},e:{r:0,c:4}},{s:{r:1,c:0},e:{r:1,c:4}},{s:{r:2,c:0},e:{r:2,c:4}},
      {s:{r:rows.length-2,c:0},e:{r:rows.length-2,c:4}},{s:{r:rows.length-1,c:0},e:{r:rows.length-1,c:4}}];
    const ws=buildSheet(rows,styles,[4.5,38,18,46,32],merges,hs); // (7×138.5+25)/96 = 10.36" — hoja carta horizontal completa
    ws['!pageSetup']={orientation:'landscape',paperSize:1};
    return ws;
  };

  /* v36: UNA HOJA POR CONTRATISTA. Cada contratista firma su propio acuse,
     así se entrega por cuadrilla sin recortar ni volver a capturar nada.
     Si ninguna fila trae contratista, sale una sola hoja como antes. */
  const grupos={};
  lista.forEach(x=>{const c=(x.contratista||'SIN CONTRATISTA').toString().trim().toUpperCase()||'SIN CONTRATISTA';(grupos[c]=grupos[c]||[]).push(x);});
  const nombres=Object.keys(grupos).sort((a,b)=>a.localeCompare(b));
  const wb=XLSX.utils.book_new();

  if(nombres.length>1){
    // Hoja RESUMEN: cuántas tarjetas lleva cada contratista
    const rr=[],ss=[];
    rr.push([`ACUSE DE TARJETAS — SEMANA ${sem} — ${OBRA.nombre}`]); ss.push(ST.title);
    rr.push([`Generado el ${new Date().toLocaleDateString('es-MX')} · una hoja de firmas por contratista`]); ss.push([ST.sub]);
    rr.push(['CONTRATISTA','TARJETAS','TARJETAS NUEVAS','YA TENÍAN CUENTA']); ss.push(ST.head);
    nombres.forEach(c=>{
      const g=grupos[c];
      rr.push([c,g.length,
        g.filter(x=>!/EXISTENTE|YA TEN/i.test(x.res||'')).length,
        g.filter(x=>/EXISTENTE|YA TEN/i.test(x.res||'')).length]);
      ss.push([ST.cell,ST.cellC,ST.cellC,ST.cellC]);
    });
    rr.push(['TOTAL',lista.length,'','']); ss.push([ST.total,ST.total,ST.total,ST.total]);
    const wsR=buildSheet(rr,ss,[38,12,17,18],[{s:{r:0,c:0},e:{r:0,c:3}},{s:{r:1,c:0},e:{r:1,c:3}}],[{hpt:26},{hpt:16},{hpt:24}]);
    XLSX.utils.book_append_sheet(wb,wsR,'RESUMEN');
  }

  const usados=new Set(['RESUMEN']);
  nombres.forEach(c=>{
    // Excel: máx. 31 caracteres y sin : \ / ? * [ ]
    let nom=c.replace(/[\\\/\?\*\[\]:]/g,' ').replace(/\s+/g,' ').trim().slice(0,31)||'CONTRATISTA';
    let n=2; while(usados.has(nom)){const suf=' ('+n+')'; nom=nom.slice(0,31-suf.length)+suf; n++;}
    usados.add(nom);
    XLSX.utils.book_append_sheet(wb,hojaFirmas(grupos[c],c),nom);
  });

  dl(wb,`ACUSE_TARJETAS_SEMANA${sem}_${today()}.xlsx`);
  toast(`Acuse generado: ${lista.length} tarjeta(s) en ${nombres.length} hoja(s) — una por contratista. Imprimir en hoja carta HORIZONTAL.`,'ok');
}

