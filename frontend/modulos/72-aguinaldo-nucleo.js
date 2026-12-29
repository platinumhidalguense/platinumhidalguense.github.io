/* Aguinaldo (art. 87 LFT) y ausencias para prestaciones: núcleo puro.
   No toca DOM, Supabase ni los motores 52/53. Las funciones fiscales del
   motor se reciben como argumentos; aquí sólo se ordena y explica el cálculo.
   Fechas civiles AAAA-MM-DD, límites inclusivos, sin husos horarios. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.PLATINUM_AGUINALDO=api;})(typeof window!=='undefined'?window:null,function(){
 'use strict';
 const VERSION='AGUINALDO_2026_V3';
 const r2=x=>Math.round((Number(x)||0)*100+Number.EPSILON)/100;
 const fecha=s=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(s||'')))throw Error('Fecha inválida: '+s);
  const d=new Date(s+'T12:00:00Z');if(d.toISOString().slice(0,10)!==s)throw Error('Fecha inválida: '+s);return d;
 };
 const iso=d=>d.toISOString().slice(0,10);
 const sumar=(s,n)=>{const d=fecha(s);d.setUTCDate(d.getUTCDate()+n);return iso(d);};
 const dias=(a,b)=>Math.round((fecha(b)-fecha(a))/86400000)+1;     // inclusivo
 const diasAnio=y=>((y%4===0&&y%100!==0)||y%400===0)?366:365;
 const min=(a,b)=>a<b?a:b,max=(a,b)=>a>b?a:b;

 /* ---------- Reglas laborales (matriz con fuente) ----------
    `computa` indica si el día del vínculo cuenta como tiempo computable para
    el aguinaldo. El criterio contractual más favorable puede cambiar los
    marcados como configurables; el cambio queda en los parámetros del lote. */
 const NATURALEZAS=Object.freeze({
  FALTA_INJUSTIFICADA:{etiqueta:'Falta injustificada acreditada',computa:false,configurable:false,
   fundamento:'LFT art. 87, 2º párrafo: proporcional "conforme al tiempo que hubieren trabajado". Sólo con evidencia de la ausencia.'},
  PERMISO_SIN_GOCE:{etiqueta:'Permiso sin goce de sueldo',computa:false,configurable:true,
   fundamento:'Sin prestación de servicio ni salario. Un pacto más favorable puede computarlo.'},
  SUSPENSION:{etiqueta:'Suspensión (disciplinaria o legal)',computa:false,configurable:true,
   fundamento:'LFT arts. 42 y 423-X: suspende prestar el servicio y pagar el salario.'},
  ENFERMEDAD_GENERAL:{etiqueta:'Incapacidad por enfermedad general',computa:false,configurable:true,
   fundamento:'LFT art. 42-II: la incapacidad por enfermedad que no constituya riesgo de trabajo suspende la relación. Criterio doctrinal; verificar tesis aplicable en el SJF y el contrato.'},
  RIESGO_TRABAJO:{etiqueta:'Incapacidad por riesgo de trabajo',computa:true,configurable:false,
   fundamento:'LFT art. 42-II la excluye de la suspensión; arts. 473 a 491. Computa como tiempo de servicio.'},
  MATERNIDAD:{etiqueta:'Licencia de maternidad',computa:true,configurable:false,
   fundamento:'LFT art. 170 fr. II y V: descanso con salario íntegro.'},
  PATERNIDAD:{etiqueta:'Permiso de paternidad',computa:true,configurable:false,
   fundamento:'LFT art. 132 fr. XXVII Bis: permiso con goce de sueldo.'},
  VACACIONES:{etiqueta:'Vacaciones',computa:true,configurable:false,fundamento:'LFT arts. 76 a 81.'},
  PERMISO_CON_GOCE:{etiqueta:'Permiso con goce de sueldo',computa:true,configurable:false,fundamento:'Con salario: no interrumpe el tiempo computable.'},
  DESCANSO:{etiqueta:'Descanso semanal u obligatorio',computa:true,configurable:false,fundamento:'LFT arts. 69 a 75.'},
  SIN_CLASIFICAR:{etiqueta:'Ausencia sin clasificar',computa:null,configurable:false,
   fundamento:'Sin respaldo suficiente: queda pendiente de clasificación antes de aplicar.'}
 });
 /* Combinaciones Aspel NOI del catálogo_incidencias (1 a 19). La 2 (falta
    injustificada) y la 9 (ausentismo sin séptimo día) son faltas; 17 a 19 son
    riesgo de trabajo; la 1 se clasifica por el ramo del certificado. Las
    genéricas 3 a 16 se leen por su clase NOI: AUSENTISMO es un día no laborado
    ni pagado (no computa, como en NOI) e INCAPACIDAD se clasifica por su ramo;
    sin ramo queda pendiente. Si afectan el séptimo día lo dice el catálogo. */
 function naturalezaRamo(ramo,calificacion){
  if(String(calificacion||'').toUpperCase()==='SI_TRABAJO')return 'RIESGO_TRABAJO';
  const r=String(ramo||'').toUpperCase();
  if(/MATERN/.test(r))return 'MATERNIDAD';
  if(/RIESGO|\bR\.?T\.?\b|TRABAJO/.test(r))return 'RIESGO_TRABAJO';
  if(/ENFERM|\bE\.?G\.?\b|GENERAL/.test(r))return 'ENFERMEDAD_GENERAL';
  return null;
 }
 function naturalezaCatalogo(id,ramo,clase){
  const n=Number(id);
  if(n===2||n===9)return 'FALTA_INJUSTIFICADA';
  if([17,18,19].includes(n))return 'RIESGO_TRABAJO';
  if(n===1)return naturalezaRamo(ramo)||'SIN_CLASIFICAR';
  const c=String(clase||'').toUpperCase();
  if(n>=3&&n<=16&&c==='AUSENTISMO')return 'FALTA_INJUSTIFICADA';
  if(n>=3&&n<=16&&c==='INCAPACIDAD')return naturalezaRamo(ramo)||'SIN_CLASIFICAR';
  return 'SIN_CLASIFICAR';
 }
 function computaNaturaleza(nat,politica){
  const n=NATURALEZAS[nat]||NATURALEZAS.SIN_CLASIFICAR,p=(politica&&politica.computa)||{};
  if(n.configurable&&typeof p[nat]==='boolean')return p[nat];
  return n.computa;
 }

 /* ---------- Tramos de servicio ----------
    Se reconstruyen con los movimientos de fecha efectiva (historial) y, a
    falta de ellos, con las columnas de la ficha. La ficha conserva sólo la
    ÚLTIMA baja; por eso un reingreso con la relación aún abierta indica una
    baja intermedia que no consta: el tramo se cuenta corrido y se marca para
    verificar (art. 18 LFT), sin inventar un hueco. */
 function eventosCorregidos(w,movimientos){
  const eventos=[],avisos=[],correcciones=[];
  const campos={ALTA:'fecha_alta',BAJA:'fecha_baja',REINGRESO:'fecha_reingreso'};
  const civil=v=>v?String(v).slice(0,10):null;
  const compararId=(a,b)=>{
   if(/^\d+$/.test(String(a))&&/^\d+$/.test(String(b))){const x=BigInt(a),y=BigInt(b);return x<y?-1:x>y?1:0;}
   return String(a||'').localeCompare(String(b||''));
  };
  const revertidas=new Set((movimientos||[]).filter(m=>m.accion==='BAJA_REVERTIDA').map(m=>String(m.datos_despues?.reversion_historial_id||'')));
  const filas=(movimientos||[]).filter(m=>!revertidas.has(String(m.id))).map((m,i)=>({...m,_orden:i})).sort((a,b)=>
   String(a.fecha||'').localeCompare(String(b.fecha||''))||compararId(a.id,b.id)||a._orden-b._orden);
  function agregar(tipo,f,m){
   if(!f)return null;
   try{fecha(f);}catch{avisos.push({codigo:'FECHA_MOVIMIENTO_INVALIDA',bloquea:true,texto:'Fecha inválida en el movimiento '+(m.id||m._orden)+'.'});return null;}
   const e={tipo,fecha:f,id:m.id||'mov-'+m._orden,origen:'HISTORIAL',capturado_en:m.fecha||null,correcciones:[]};
   eventos.push(e);return e;
  }
  for(const m of filas){
   const accion=String(m.accion||'').toUpperCase(),antes=m.datos_antes||m.antes||{},despues=m.datos_despues||m.despues||m;
   if(accion==='ALTA'){if(!w.fecha_alta)agregar('ALTA',civil(despues.fecha_alta),m);continue;}
   if(accion==='BAJA'){agregar('BAJA',civil(despues.fecha_baja),m);continue;}
   if(accion==='REACTIVACION'||accion==='REINGRESO'){agregar('REINGRESO',civil(despues.fecha_reingreso),m);continue;}
   if(!['MODIFICACION','CORRECCION_REINGRESO'].includes(accion))continue;
   for(const [tipo,campo] of Object.entries(campos)){
    const f=civil(despues[campo]),prev=civil(antes[campo]),explicita=accion==='CORRECCION_REINGRESO'&&tipo==='REINGRESO';
    if(!explicita&&(!Object.prototype.hasOwnProperty.call(antes,campo)||prev===f))continue;
    if(f){try{fecha(f);}catch{avisos.push({codigo:'FECHA_CORRECCION_INVALIDA',bloquea:true,texto:'Fecha inválida en la corrección '+(m.id||m._orden)+'.'});continue;}}
    const delTipo=eventos.filter(e=>e.tipo===tipo),ultimo=delTipo[delTipo.length-1];
    const candidatos=prev?delTipo.filter(e=>e.fecha===prev):explicita&&ultimo?[ultimo]:[];
    if(prev&&!candidatos.length&&delTipo.length){
     avisos.push({codigo:'CORRECCION_SIN_ANTECEDENTE',bloquea:true,texto:'La corrección '+(m.id||m._orden)+' parte del '+prev+', que no coincide con los movimientos de ese ciclo.'});continue;
    }
    if(candidatos.length>1||candidatos.length===1&&candidatos[0]!==ultimo){
     avisos.push({codigo:'CORRECCION_CICLO_AMBIGUA',bloquea:true,texto:'La corrección '+(m.id||m._orden)+' de '+(prev||'fecha pendiente')+' a '+(f||'vacío')+' coincide con otro ciclo. Revisa sus fechas y origen.'});continue;
    }
    let e=candidatos[0];
    const correccion={id:m.id||'mov-'+m._orden,fecha_anterior:prev||e?.fecha||null,fecha_corregida:f,capturado_en:m.fecha||null};
    if(!e&&f)e=agregar(tipo,f,m);
    if(!e)continue;
    correcciones.push({...correccion,tipo});
    if(!f){eventos.splice(eventos.indexOf(e),1);continue;}
    e.fecha=f;e.correcciones.push(correccion);
   }
  }
  const reingresos=eventos.filter(e=>e.tipo==='REINGRESO'),ultimo=reingresos[reingresos.length-1];
  if(ultimo&&w.fecha_reingreso&&ultimo.fecha!==civil(w.fecha_reingreso)){
   avisos.push({codigo:'REINGRESO_FICHA_DIFIERE',bloquea:true,texto:'El último reingreso del historial '+ultimo.fecha+' ('+ultimo.id+') difiere de la ficha '+civil(w.fecha_reingreso)+'. Revisa la corrección documentada.'});
  }
  eventos.avisos=avisos;eventos.correcciones=correcciones;
  return eventos;
 }
 function tramosServicio(w,eventos){
  const avisos=[...(eventos?.avisos||[])],ev=[];
  const push=(tipo,f,origen)=>{if(!f)return;const d=String(f).slice(0,10);fecha(d);ev.push({tipo,fecha:d,origen});};
  for(const e of eventos||[])push(String(e.tipo).toUpperCase()==='REACTIVACION'?'REINGRESO':String(e.tipo).toUpperCase(),e.fecha,e.origen||'HISTORIAL');
  push('ALTA',w&&w.fecha_alta,'FICHA');push('REINGRESO',w&&w.fecha_reingreso,'FICHA');push('BAJA',w&&w.fecha_baja,'FICHA');
  if(w&&String(w.estatus||'').toUpperCase()==='BAJA'&&!w.fecha_baja)avisos.push({codigo:'BAJA_SIN_FECHA',bloquea:true,texto:'Está de baja sin fecha de baja: no se puede delimitar el tramo.'});
  const orden={ALTA:0,REINGRESO:1,BAJA:2},vistos=new Set(),lista=[];
  ev.sort((a,b)=>a.fecha<b.fecha?-1:a.fecha>b.fecha?1:orden[a.tipo]-orden[b.tipo]);
  for(const e of ev){const k=e.tipo+'|'+e.fecha;if(vistos.has(k))continue;vistos.add(k);lista.push(e);}
  const tramos=[];let abierto=null,verificar=false;
  for(const e of lista){
   if(e.tipo==='ALTA'||e.tipo==='REINGRESO'){
    if(abierto){
     if(e.tipo==='REINGRESO'){verificar=true;avisos.push({codigo:'BAJA_INTERMEDIA_FALTANTE',bloquea:false,texto:`Reingreso del ${e.fecha} sin baja previa registrada: el tramo desde ${abierto} se cuenta corrido y queda por verificar.`});}
     continue;
    }
    abierto=e.fecha;verificar=false;
   }else{
    if(!abierto){avisos.push({codigo:'BAJA_SIN_ALTA',bloquea:true,texto:`Baja del ${e.fecha} sin alta o reingreso previo registrado.`});continue;}
    if(e.fecha<abierto){avisos.push({codigo:'BAJA_ANTERIOR_A_ALTA',bloquea:true,texto:`La baja del ${e.fecha} es anterior al inicio ${abierto}.`});abierto=null;continue;}
    tramos.push({desde:abierto,hasta:e.fecha,verificar});abierto=null;verificar=false;
   }
  }
  if(abierto)tramos.push({desde:abierto,hasta:null,verificar});
  return {tramos,avisos};
 }
 /* Recorta al ejercicio y al corte (inclusive) y elimina solapamientos.
    `bajaInclusiva=false` excluye el día de baja cuando la evidencia indica
    que ya no hubo servicio ese día. */
 function recortar(tramos,ejercicio,corte,opciones){
  const o=opciones||{},ini=`${ejercicio}-01-01`,tope=min(`${ejercicio}-12-31`,corte||`${ejercicio}-12-31`);
  const xs=[];
  for(const t of tramos||[]){
   let h=t.hasta||tope;
   if(t.hasta&&o.bajaInclusiva===false)h=sumar(t.hasta,-1);
   const d=max(t.desde,ini),f=min(h,tope);
   if(f>=d)xs.push({desde:d,hasta:f,verificar:!!t.verificar});
  }
  xs.sort((a,b)=>a.desde<b.desde?-1:1);
  const out=[];
  for(const t of xs){
   const u=out[out.length-1];
   if(u&&t.desde<=u.hasta){u.hasta=max(u.hasta,t.hasta);u.verificar=u.verificar||t.verificar;}
   else out.push({...t});
  }
  return out.map(t=>({...t,dias:dias(t.desde,t.hasta)}));
 }
 const dentro=(f,ts)=>ts.some(t=>f>=t.desde&&f<=t.hasta);
 const cubre=(a,b,ts)=>ts.some(t=>a>=t.desde&&b<=t.hasta);
 function activoEnFecha(tramos,f){return (tramos||[]).some(t=>t.desde<=f&&(!t.hasta||t.hasta>=f));}

 /* ---------- Selección del lote ----------
    Decide a quién incluye la corrida; NO cambia los días causados. */
 function seleccionar(tramos,filtro){
  const f=filtro||{},ts=tramos||[];
  if(!f.desde||!f.hasta||f.hasta<f.desde)throw Error('Rango de selección inválido.');
  const inicios=ts.map(t=>t.desde);
  const vinculo=ts.some(t=>t.desde<=f.hasta&&(!t.hasta||t.hasta>=f.desde));
  const altaEnRango=inicios.some(d=>d>=f.desde&&d<=f.hasta);
  // FECHA_ALTA filtra por el ingreso reconocido (antigüedad, incluida la continuidad entre razones sociales);
  // INCORPORACION, por la fecha de ingreso a la razón social actual (ficha vigente).
  const incorporacion=f.incorporacion||inicios[inicios.length-1];
  const porRango=f.modo==='FECHA_ALTA'?altaEnRango:f.modo==='INCORPORACION'?!!incorporacion&&incorporacion>=f.desde&&incorporacion<=f.hasta:vinculo;
  const fe=f.fecha_estatus||f.hasta,activo=activoEnFecha(ts,fe);
  const programado=inicios.some(d=>d>fe)&&!activo;
  if(!porRango)return {incluido:false,motivo:'EXCLUIDO_POR_FILTRO',detalle:f.modo==='FECHA_ALTA'?`Sin ingreso reconocido entre ${f.desde} y ${f.hasta}.`:f.modo==='INCORPORACION'?`Sin incorporación a esta razón social entre ${f.desde} y ${f.hasta}.`:`Sin vínculo entre ${f.desde} y ${f.hasta}.`,activo,programado};
  if(f.estatus==='BAJAS_CON_SALDO'){
   return activo?{incluido:false,motivo:'EXCLUIDO_POR_FILTRO',detalle:`Sigue activo al ${fe}.`,activo,programado}:{incluido:true,motivo:'BAJA_CON_SALDO',activo,programado};
  }
  if(!activo)return {incluido:false,motivo:'EXCLUIDO_POR_FILTRO',detalle:programado?`Programado: su ingreso es posterior al ${fe}.`:`No está activo al ${fe}.`,activo,programado};
  return {incluido:true,motivo:'INCLUIDO',activo,programado};
 }

 /* ---------- Ausencias que afectan ----------
    Fuentes: días del calendario (fecha exacta), faltas de descuentos por
    semana (rango sin días exactos) y complementos históricos auditados.
    - Un día exacto cuenta si cae en el tramo computado del ejercicio.
    - Un rango sin días exactos sólo se consume si el cálculo cubre el rango
      completo; si el corte, la baja o el año lo parten, queda pendiente de
      desglose (no se reparte por suposición).
    - Un total acreditado al corte manda sobre las capturas digitales de su
      mismo alcance: se cuentan una vez y una captura posterior de una falta
      antigua no duplica. Si el sistema tiene más que el respaldo, se abre
      discrepancia y se conservan visibles.
    Séptimo día (criterio NOI): en cada periodo de nómina las faltas de un tipo
    que afecta el séptimo cuentan `factor_falta` (7/6 en semanal: la falta más
    su sexta parte del descanso) y las demás ausencias que no computan cuentan
    sus días; un periodo nunca resta más días de los que tiene dentro del
    vínculo (una semana completa de faltas = 7). Un total acreditado al corte
    ya está en días: no se le aplica el factor. */
 function ausenciasAplicables(entrada,tramosRec,politica){
  const dig=entrada.digitales||[],rangos=entrada.rangos||[],hist=entrada.historicas||[];
  const factor=Number(entrada.factor_falta)>0?Number(entrada.factor_falta):1,periodoDe=typeof entrada.periodoDe==='function'?entrada.periodoDe:null;
  const res={digitales:0,historicas:0,que_afectan:0,computan:0,pendientes:[],detalle:[],discrepancias:[],sin_clasificar:0,
   factor_falta:factor,faltas_dias_naturales:0,septimo:0,periodos:[]};
  const totales=hist.filter(h=>h.modo==='TOTAL_AL_CORTE'&&h.estado==='VIGENTE');
  const enTotal=f=>totales.find(h=>f>=h.rango_desde&&f<=h.fecha_corte);
  const fechasVistas=new Set(),porTotal=new Map(totales.map(h=>[h.id,0])),cubetas=new Map();let enTotales=0;
  const periodoValido=p=>p&&/^\d{4}-\d\d-\d\d$/.test(p.desde||'')&&/^\d{4}-\d\d-\d\d$/.test(p.hasta||'')&&p.desde<=p.hasta;
  // Periodo de nómina del registro: el del calendario del centro para la fecha (o el inicio del rango si lo contiene completo);
  // si no se conoce, el que trae el registro. Sin periodo, la ausencia no comparte tope con otras.
  const periodoDel=item=>{
   let p=null;const ref=item.fecha||item.desde;
   if(periodoDe&&ref){try{p=periodoDe(ref);}catch{p=null;}}
   if(periodoValido(p)&&(!item.hasta||!item.desde||item.desde>=p.desde&&item.hasta<=p.hasta))return p;
   if(periodoValido(item.periodo))return item.periodo;
   if(item.desde&&item.hasta&&periodoValido({desde:item.desde,hasta:item.hasta}))return {desde:item.desde,hasta:item.hasta};
   return null;
  };
  const septimoDe=(nat,item)=>typeof item.septimo==='boolean'?item.septimo:nat==='FALTA_INJUSTIFICADA';
  const contar=(nat,n,item)=>{
   const c=computaNaturaleza(nat,politica);
   if(c===null){res.sin_clasificar+=n;res.pendientes.push({fuente:item.fuente,id:item.id,fecha:item.fecha,motivo:'SIN_CLASIFICAR'});return;}
   if(c!==false){res.computan+=n;return;}
   if(item.total){enTotales+=n;return;}
   const p=periodoDel(item),k=p?p.desde+'|'+p.hasta:'sin-periodo|'+(item.fuente||'')+'|'+(item.id||'')+'|'+(item.fecha||'');
   let b=cubetas.get(k);if(!b){b={desde:p?p.desde:null,hasta:p?p.hasta:null,con_septimo:0,sin_septimo:0};cubetas.set(k,b);}
   if(septimoDe(nat,item))b.con_septimo+=n;else b.sin_septimo+=n;
  };
  for(const a of dig){
   if(!a.fecha||!dentro(a.fecha,tramosRec))continue;
   if(fechasVistas.has(a.fecha))continue;fechasVistas.add(a.fecha);   // calendario y descuento enlazados: una vez
   const t=enTotal(a.fecha);
   res.detalle.push({fuente:a.fuente||'CALENDARIO',id:a.id,fecha:a.fecha,naturaleza:a.naturaleza,dias:1,consumido_por:t?t.id:null});
   if(t){porTotal.set(t.id,porTotal.get(t.id)+(computaNaturaleza(a.naturaleza,politica)===false?1:0));continue;}
   res.digitales+=1;contar(a.naturaleza,1,{fuente:a.fuente||'CALENDARIO',id:a.id,fecha:a.fecha,periodo:a.periodo,septimo:a.septimo});
  }
  for(const g of rangos){
   const n=Number(g.cantidad)||0;if(n<=0)continue;
   const toca=tramosRec.some(t=>g.desde<=t.hasta&&g.hasta>=t.desde);if(!toca)continue;
   const t=totales.find(h=>g.desde>=h.rango_desde&&g.hasta<=h.fecha_corte);
   // Igual que los días del calendario: el total verificado sustituye la captura de su alcance
   // y sólo se comparan contra él los días que no computan (una incapacidad sin clasificar no suma).
   if(t){porTotal.set(t.id,porTotal.get(t.id)+(computaNaturaleza(g.naturaleza||'FALTA_INJUSTIFICADA',politica)===false?n:0));res.detalle.push({fuente:g.fuente||'DESCUENTO',id:g.id,desde:g.desde,hasta:g.hasta,dias:n,naturaleza:g.naturaleza,consumido_por:t.id});continue;}
   if(!cubre(g.desde,g.hasta,tramosRec)){res.pendientes.push({fuente:g.fuente||'DESCUENTO',id:g.id,desde:g.desde,hasta:g.hasta,dias:n,motivo:'RANGO_PARTIDO'});continue;}
   res.detalle.push({fuente:g.fuente||'DESCUENTO',id:g.id,desde:g.desde,hasta:g.hasta,dias:n,naturaleza:g.naturaleza});
   res.digitales+=n;contar(g.naturaleza||'FALTA_INJUSTIFICADA',n,{fuente:g.fuente,id:g.id,desde:g.desde,hasta:g.hasta,septimo:g.septimo});
  }
  for(const h of hist){
   if(h.estado!=='VIGENTE')continue;
   if(h.modo==='FECHAS'){
    for(const f of h.fechas||[]){
     if(!dentro(f,tramosRec)||fechasVistas.has(f))continue;fechasVistas.add(f);
     res.historicas+=1;res.detalle.push({fuente:'HISTORICA',id:h.id,fecha:f,naturaleza:h.naturaleza,dias:1});
     contar(h.naturaleza,1,{fuente:'HISTORICA',id:h.id,fecha:f});
    }
    continue;
   }
   const toca=tramosRec.some(t=>h.rango_desde<=t.hasta&&h.fecha_corte>=t.desde);if(!toca)continue;
   if(!cubre(h.rango_desde,h.fecha_corte,tramosRec)){res.pendientes.push({fuente:'HISTORICA',id:h.id,desde:h.rango_desde,hasta:h.fecha_corte,dias:Number(h.total_acreditado)||0,motivo:'AGREGADO_SIN_DESGLOSE'});continue;}
   const total=Number(h.total_acreditado)||0,digitales=porTotal.get(h.id)||0;
   if(digitales>total){res.discrepancias.push({id:h.id,total_acreditado:total,digitales,texto:`El respaldo reporta ${total} y el sistema tiene ${digitales} en el mismo alcance: corresponde revisar cuál capturar.`});}
   const complemento=Math.max(0,total-digitales);
   res.historicas+=complemento;res.digitales+=digitales;
   res.detalle.push({fuente:'HISTORICA',id:h.id,desde:h.rango_desde,hasta:h.fecha_corte,total_acreditado:total,digitales,complemento,naturaleza:h.naturaleza});
   contar(h.naturaleza,Math.max(total,digitales),{fuente:'HISTORICA',id:h.id,total:true});
  }
  // Tope por periodo: días del periodo dentro del vínculo.
  const diasVinculo=(a,b)=>tramosRec.reduce((s,t)=>{const d=max(a,t.desde),f=min(b,t.hasta);return s+(f>=d?dias(d,f):0);},0);
  let naturales=0,afectan=0;
  for(const b of cubetas.values()){
   const tope=b.desde?diasVinculo(b.desde,b.hasta):Infinity,bruto=b.con_septimo*factor+b.sin_septimo;
   b.dias=Math.min(tope,bruto);b.tope=Number.isFinite(tope)?tope:null;
   naturales+=b.con_septimo+b.sin_septimo;afectan+=b.dias;res.periodos.push(b);
  }
  res.periodos.sort((a,b)=>String(a.desde).localeCompare(String(b.desde)));
  res.faltas_dias_naturales=naturales+enTotales;res.septimo=afectan-naturales;res.que_afectan=afectan+enTotales;
  return res;
 }

 /* ---------- Derecho laboral ----------
    bruto = salario base diario × días pactados × días computables / días del
    ejercicio (365 o 366). Un ejercicio completo sin ausencias da exactamente
    los días pactados. El divisor 365 del art. 174 RLISR es fiscal y no se
    usa aquí. Se redondea a centavos sólo al final. */
 function calcularDerecho(p){
  const ej=Number(p.ejercicio);if(!(ej>=2020&&ej<=2100))throw Error('Ejercicio inválido.');
  const sb=Number(p.salario_base),pact=Number(p.dias_pactados);
  if(!(sb>0))throw Error('Falta el salario base diario.');
  if(!(pact>=15))throw Error('Los días pactados no pueden ser menores a 15 (art. 87 LFT).');
  const corte=p.corte||`${ej}-12-31`;fecha(corte);
  if(corte.slice(0,4)!==String(ej))throw Error('El corte de devengo debe pertenecer al ejercicio.');
  const hoy=p.hoy||corte,rec=recortar(p.tramos,ej,corte,p.opciones);
  const vinculo=rec.reduce((s,t)=>s+t.dias,0);
  const confirmados=recortar(p.tramos,ej,min(corte,hoy),p.opciones).reduce((s,t)=>s+t.dias,0);
  const aus=ausenciasAplicables(p.ausencias||{},rec,p.politica);
  const computables=Math.max(0,vinculo-aus.que_afectan),denominador=diasAnio(ej);
  const raw=sb*pact*computables/denominador;
  const cierre=recortar(p.tramos,ej,`${ej}-12-31`,p.opciones).reduce((s,t)=>s+t.dias,0);
  const cierreComputables=Math.max(0,cierre-aus.que_afectan);
  const detalle_tramos=rec.map(t=>{
   const a=ausenciasAplicables(p.ausencias||{},[t],p.politica),pendiente=a.pendientes.length>0||a.discrepancias.length>0;
   const computablesTramo=Math.max(0,t.dias-a.que_afectan),brutoTramo=sb*pact*computablesTramo/denominador;
   return {desde:t.desde,hasta:t.hasta,dias_base:t.dias,dias_computables:pendiente?null:computablesTramo,bruto:pendiente?null:r2(brutoTramo),bruto_raw:pendiente?null:brutoTramo,pendiente};
  });
  return {version:VERSION,ejercicio:ej,corte,salario_base:sb,dias_pactados:pact,tramos:rec,detalle_tramos,
   dias_vinculo:vinculo,dias_confirmados:confirmados,dias_proyectados:Math.max(0,vinculo-confirmados),
   faltas_digitales:aus.digitales,faltas_historicas:aus.historicas,faltas_afectan:aus.que_afectan,
   faltas_dias_naturales:aus.faltas_dias_naturales,septimo_proporcional:aus.septimo,factor_falta:aus.factor_falta,
   dias_computables:computables,denominador,proporcion:computables/denominador,bruto_raw:raw,bruto:r2(raw),
   dias_computables_cierre:cierreComputables,bruto_cierre_proyectado:r2(sb*pact*cierreComputables/denominador),
   ausencias:aus};
 }

 /* ---------- Conciliación de pagos anteriores ----------
    Cada evidencia se cuenta una vez por operación (un CFDI y su pago son la
    misma operación). Acreditado: aplicado en periodo autorizado/timbrado/
    pagado, finiquito desglosado aplicado o ajuste NOI con desglose.
    Reservado: aplicación en un borrador. Pendiente: total global de
    finiquito, documento sin desglose o borrador ajeno. */
 const ESTADOS_ACREDITADOS=['AUTORIZADO','TIMBRADO','PAGADO'];
 /* Motivos fiscales anuales que significan «dato desconocido» (no contradicción): su exención usada se toma como $0. */
 const EXENTO_SIN_DATO=Object.freeze(['CFDI_SIN_DESGLOSE_SAT_002','CFDI_SAT_002_INCOMPLETO','CFDI_FECHA_PAGO_PENDIENTE','CFDI_UUID_PENDIENTE','BAJA_ANTERIOR_SIN_FUENTE_FISCAL_VERIFICADA']);
 function conciliar(causado,evidencias,anioPago){
  const vistos=new Map(),res={causado:r2(causado),acreditado:0,reservado:0,pendiente:[],ignorado:[],detalle:[],exento_usado:0,exento_desconocido:false};
  for(const e of evidencias||[]){
   if(['CANCELADO','RETIRADO','ANULADO'].includes(e.estado)){res.ignorado.push(e);continue;}
   const k=e.operacion||e.id;
   if(vistos.has(k)){
    const previo=vistos.get(k),confirmado=x=>['APLICACION','FINIQUITO_DESGLOSADO','AJUSTE_NOI','CFDI_DESGLOSADO'].includes(x.origen)||
     x.origen==='CONCILIACION_VERIFICADA'&&x.acreditacion_confirmada===true&&['APLICADO','PAGADO','CERO_VERIFICADO'].includes(x.estado);
    if(confirmado(e)&&!confirmado(previo))vistos.set(k,{...e,duplicados:[previo.id,...previo.duplicados]});
    else previo.duplicados.push(e.id);
    continue;
   }
   const reg={...e,duplicados:[]};vistos.set(k,reg);
  }
  for(const e of vistos.values()){
   const imp=r2(e.importe_bruto),mismoAnio=!anioPago||String(e.fecha_pago||'').slice(0,4)===String(anioPago);
   let clase;
   if(e.origen==='APLICACION')clase=ESTADOS_ACREDITADOS.includes(e.estado)?'ACREDITADO':'RESERVADO';
   else if(e.origen==='CONCILIACION_VERIFICADA'&&e.acreditacion_confirmada===true&&['APLICADO','PAGADO','CERO_VERIFICADO'].includes(e.estado))clase='ACREDITADO';
   else if(['FINIQUITO_DESGLOSADO','AJUSTE_NOI','CFDI_DESGLOSADO'].includes(e.origen)&&e.desglosado!==false)clase='ACREDITADO';
   else clase='PENDIENTE';
   res.detalle.push({...e,clase,importe_bruto:imp});
   if(clase==='PENDIENTE'){res.pendiente.push(e);continue;}
   if(clase==='ACREDITADO')res.acreditado=r2(res.acreditado+imp);else res.reservado=r2(res.reservado+imp);
   // Parte exenta no informada: se toma como $0 (sólo cuenta lo conocido) y queda como aviso.
   if(mismoAnio){if(e.exento==null)res.exento_sin_dato=(res.exento_sin_dato||0)+1;else res.exento_usado=r2(res.exento_usado+Number(e.exento));}
  }
  res.saldo=r2(Math.max(0,res.causado-res.acreditado-res.reservado));
  res.excedente=r2(Math.max(0,res.acreditado+res.reservado-res.causado));
  return res;
 }

 /* ---------- Exención (LISR art. 93 fr. XIV) ----------
    30 UMA por patrón y trabajador en el año calendario de pago, vigencia de
    la UMA por la fecha efectiva de pago (decreto de desindexación). */
 /* En la aplicación se lee la tabla de Sistema → Valores fiscales; esta lista sólo sirve si el núcleo se usa por separado. */
 const UMA=Object.freeze([
  {desde:'2025-02-01',hasta:'2026-01-31',diaria:113.14,fuente:'INEGI, UMA 2025'},
  {desde:'2026-02-01',hasta:'2027-01-31',diaria:117.31,fuente:'INEGI, UMA 2026'}
 ]);
 const umas=()=>typeof valoresFiscalesDe==='function'?valoresFiscalesDe('UMA').map(v=>({desde:v.desde,hasta:v.hasta,diaria:Number(v.valor),fuente:v.fuente})):UMA;
 function umaVigente(fp){fecha(fp);const u=umas().find(x=>fp>=x.desde&&fp<=x.hasta);if(!u)throw Error('No hay UMA validada para la fecha de pago '+fp+'. El administrador la captura en Sistema → Valores fiscales.');return u;}
 function exencion(bruto,fechaPago,exentoUsado){
  const u=umaVigente(fechaPago),tope=r2(30*u.diaria),usado=r2(exentoUsado||0),disponible=r2(Math.max(0,tope-usado));
  const b=r2(bruto),exento=r2(Math.min(b,disponible));
  return {uma:u.diaria,uma_fuente:u.fuente,tope,exento_usado:usado,disponible,exento,gravado:r2(b-exento)};
 }

 /* ---------- ISR ----------
    Art. 96 LISR (semanal): la cuenta de ISR y subsidio del motor 52. Con gravado
    0 reproduce el ISR de la nómina; la prueba lo compara escenario por escenario.
    Sin el motor cargado queda la copia de sus pasos anteriores al 28/12/2026. */
 function isrSemanalMotor(bruto,dias,fiscal,isrPeriodo){
  if(typeof isrOrdinarioSemanal==='function')return isrOrdinarioSemanal(bruto,dias,fiscal,{sinSubsidio:!(Number(fiscal.subsidio_pct)>0)});
  const f=fiscal,isrBrutoRaw=isrPeriodo(bruto,dias,true,f.fecha),isrBruto=r2(isrBrutoRaw);
  const subPct=Number(f.subsidio_pct),subTopeM=Number(f.subsidio_tope_mensual);
  const topeSem=Math.round(subTopeM/30.4*dias*100)/100,subDia=Math.floor(subPct/100*f.uma*100)/100,subSem=Math.round(subDia*dias*100)/100;
  const subsidio=bruto<=topeSem?Math.min(subSem,isrBruto):0,isrNetoRaw=isrBrutoRaw-subsidio;
  const isr=subsidio>0&&isrBrutoRaw>subsidio?(isrNetoRaw<20?r2(isrNetoRaw):Math.floor(isrNetoRaw*100+1e-9)/100):r2(isrBruto-subsidio);
  return {isrBrutoRaw,isrBruto,subsidio,isr};
 }
 function isrArt96Semanal(o,fiscal,isrPeriodo){
  const q=o.motor||(x=>isrSemanalMotor(x,o.dias,fiscal,isrPeriodo)),b=q(o.bruto_ordinario),c=q(r2(o.bruto_ordinario+o.gravado)); // motor: cálculo propio del centro
  return {metodo:'ART96',periodicidad:'SEMANAL',bruto_ordinario:o.bruto_ordinario,dias:o.dias,isr_ordinario:b.isr,subsidio_ordinario:b.subsidio,
   isr_con_aguinaldo:c.isr,subsidio_con_aguinaldo:c.subsidio,isr:r2(Math.max(0,c.isr-b.isr)),
   efecto_subsidio:r2(b.subsidio-c.subsidio)};
 }
 function isrArt96Quincenal(o,isrQuincenal){
  const b=isrQuincenal(o.bruto_ordinario),c=isrQuincenal(r2(o.bruto_ordinario+o.gravado));
  return {metodo:'ART96',periodicidad:'QUINCENAL',bruto_ordinario:o.bruto_ordinario,isr_ordinario:b.isr,subsidio_ordinario:b.subsidio,
   isr_con_aguinaldo:c.isr,subsidio_con_aguinaldo:c.subsidio,isr:r2(Math.max(0,c.isr-b.isr)),efecto_subsidio:r2(b.subsidio-c.subsidio)};
 }
 /* Tarifa mensual por límite inferior: no deja huecos entre tramos. */
 function isrMensualTarifa(base,tarifa){
  if(!(base>0))return {impuesto:0,tramo:null};
  let t=null;for(const x of tarifa)if(base>=x[0])t=x;
  return {impuesto:t[2]+(base-t[0])*t[3]/100,tramo:t};
 }
 /* RLISR art. 174: I. gravado/365×30.4; II. más el ingreso ordinario mensual,
    tarifa del art. 96; III. menos el impuesto del ordinario solo; V. tasa =
    diferencia / fr. I; IV. tasa × gravado, sin deducción alguna. */
 function isrArt174(o,tarifa){
  const g=Number(o.gravado)||0,ord=Number(o.ingreso_mensual_ordinario)||0;
  if(!(ord>=0))throw Error('Falta el ingreso ordinario mensual para el art. 174.');
  if(g<=0)return {metodo:'ART174',gravado:0,mensualizado:0,ingreso_mensual_ordinario:ord,isr_con:0,isr_sin:0,diferencia:0,tasa:0,isr:0};
  const mensualizado=g/365*30.4,con=isrMensualTarifa(ord+mensualizado,tarifa),sin=isrMensualTarifa(ord,tarifa);
  const diferencia=con.impuesto-sin.impuesto,tasa=diferencia/mensualizado;
  return {metodo:'ART174',gravado:g,mensualizado,ingreso_mensual_ordinario:ord,isr_con:con.impuesto,isr_sin:sin.impuesto,diferencia,tasa,isr:r2(Math.max(0,g*tasa))};
 }

 /* Ausencia agregada que el cálculo no puede ubicar: dice qué parte del rango queda fuera del
    periodo calculado y cómo corregirla. Un total del año capturado antes de una baja y reingreso
    abarca también el ciclo anterior: no se sabe en cuál cayeron las faltas ni se reparte por suposición. */
 const dmy=f=>{const [y,m,d]=String(f||'').slice(0,10).split('-');return d&&m&&y?`${d}/${m}/${y}`:String(f||'');};
 function textoPendiente(p,tramos){
  const base=`${p.fuente==='HISTORICA'?'Faltas históricas':p.fuente}: ${p.dias} día(s) del ${dmy(p.desde)} al ${dmy(p.hasta)}`;
  const ts=(tramos||[]).filter(t=>t.desde<=p.hasta&&t.hasta>=p.desde);
  if(p.fuente!=='HISTORICA'||p.motivo!=='AGREGADO_SIN_DESGLOSE'||!ts.length)return `${base} sin ubicar dentro del corte; requiere evidencia de los días.`;
  const ini=ts[0].desde,fin=ts[ts.length-1].hasta;
  if(p.desde<ini)return `${base}: el registro empieza antes del periodo que se calcula (desde el ${dmy(ini)}, inicio del ciclo vigente) y no se sabe cuántas de esas faltas caen en él. `+
   `En la ficha → Faltas históricas, «Corregir»: si las faltas son de este ciclo, que el rango empiece el ${dmy(ini)}; si son de un ciclo anterior (antes de la baja y el reingreso), que termine antes del ${dmy(ini)}.`;
  if(p.hasta>fin)return `${base}: el registro termina después del corte del cálculo (${dmy(fin)}); calcula con un corte igual o posterior al ${dmy(p.hasta)} o corrige el registro para que termine el ${dmy(fin)}.`;
  const i=ts.findIndex((t,k)=>k<ts.length-1&&ts[k+1].desde>sumar(t.hasta,1)),baja=i>=0?ts[i].hasta:null,reingreso=i>=0?ts[i+1].desde:null;
  if(baja)return `${base}: el registro cruza la baja del ${dmy(baja)} y el reingreso del ${dmy(reingreso)}; el aguinaldo se calcula por ciclo y no se sabe en cuál cayeron las faltas. `+
   `En la ficha → Faltas históricas, «Corregir»: que quede en un solo ciclo (del ${dmy(p.desde)} al ${dmy(baja)} o del ${dmy(reingreso)} al ${dmy(p.hasta)}); si hubo faltas en ambos, registra un total por ciclo.`;
  return `${base}: el registro abarca días fuera del vínculo; corrígelo en la ficha para que quede dentro de un solo periodo.`;
 }

 /* ---------- Fila completa ----------
    Une derecho, conciliación, fiscal y observaciones. Una observación con
    bloquea=true impide aplicar la fila; las demás filas siguen. */
 function calcularFila(e){
  const obs=[];
  const add=(codigo,texto,bloquea)=>obs.push({codigo,texto,bloquea:!!bloquea});
  (e.avisos||[]).forEach(a=>add(a.codigo,a.texto,a.bloquea));
  if(e.tipo_salario&&!/^FIJ/i.test(e.tipo_salario))add('SALARIO_VARIABLE','Salario variable: requiere el promedio de los últimos 30 días efectivamente trabajados (art. 89 LFT) o la regla del art. 289.',true);
  if(e.dias_pactados>15&&!String(e.respaldo_pactado||'').trim())add('PACTO_SIN_RESPALDO','Días pactados superiores a 15 sin contrato, convenio o política registrada.',true);
  let d;try{d=calcularDerecho(e);}catch(x){add('CALCULO',x.message,true);return {estado:'BLOQUEADA',observaciones:obs};}
  const a=d.ausencias;
  if(a.sin_clasificar>0)add('AUSENCIA_SIN_CLASIFICAR',`${a.sin_clasificar} día(s) de ausencia sin clasificar.`,true);
  a.pendientes.filter(p=>p.motivo!=='SIN_CLASIFICAR').forEach(p=>add(p.motivo,textoPendiente(p,d.tramos),true));
  a.discrepancias.forEach(x=>add('DISCREPANCIA_FALTAS',x.texto,true));
  if(d.tramos.some(t=>t.verificar))add('TRAMO_POR_VERIFICAR','Tramo con baja intermedia no registrada: los días van corridos (art. 18 LFT).',false);
  if(e.cobertura&&e.cobertura.desde){
   /* Un hueco anterior al inicio de captura sólo queda verificado si un
      registro histórico vigente cubre ese rango completo (un total al corte,
      incluso cero verificado, o fechas con su rango revisado). */
   const huecos=d.tramos.filter(t=>t.desde<e.cobertura.desde).map(t=>({desde:t.desde,hasta:min(t.hasta,sumar(e.cobertura.desde,-1))}));
   const vig=(e.ausencias?.historicas||[]).filter(h=>h.estado==='VIGENTE');
   const sin=huecos.filter(g=>!vig.some(h=>h.rango_desde<=g.desde&&(h.fecha_corte||h.rango_hasta)>=g.hasta));
   if(sin.length)add('SIN_COBERTURA_FALTAS',`Sin captura de faltas antes del ${e.cobertura.desde} (${sin.map(g=>g.desde+' a '+g.hasta).join(', ')}): se calcula con cero faltas NO verificadas.`,!!e.exigir_cobertura);
  }
  const anioPago=e.fecha_pago?e.fecha_pago.slice(0,4):null;
  const c=conciliar(d.bruto,e.evidencias,anioPago);
  if(e.fiscal_anual){
   // Exención usada en el año sin dato verificado (desconocida): se toma como $0 y el acumulado es sólo lo verificado.
   // Sólo bloquean las fuentes contradictorias (mismo UUID con importes distintos o aplicación distinta de su CFDI).
   const pend=e.fiscal_anual.pendientes||[],sinDato=pend.filter(p=>EXENTO_SIN_DATO.includes(p.motivo)),contra=pend.filter(p=>!EXENTO_SIN_DATO.includes(p.motivo));
   const txt=l=>l.map(p=>p.motivo+(p.fecha_baja?' '+p.fecha_baja:'')).join('; ');
   c.exento_usado=r2(e.fiscal_anual.exento_usado||0);c.exento_desconocido=!!contra.length;c.exento_sin_dato=sinDato.length;
   if(sinDato.length)add('EXENTO_SIN_DATO_CERO','Exención usada en el año sin fuente verificada ('+txt(sinDato)+'): se toma como $0; se descuenta sólo lo verificado ($'+c.exento_usado.toFixed(2)+').',false);
   if(contra.length)add('FISCAL_ANUAL_PENDIENTE','Información fiscal anual contradictoria: '+txt(contra)+'. El bruto del ciclo vigente sí está calculado.',true);
  }
  if(c.pendiente.length)add('EVIDENCIA_PENDIENTE',`${c.pendiente.length} pago(s) anterior(es) sin desglose del aguinaldo: no se puede saber el saldo.`,true);
  if(c.excedente>0)add('PAGADO_DE_MAS',`Lo acreditado excede lo causado por $${c.excedente.toFixed(2)}.`,false);
  if(c.exento_sin_dato&&!e.fiscal_anual)add('EXENTO_SIN_DATO_CERO','Un pago del mismo año no informa su parte exenta: se toma como $0.',false);
  const fila={version:VERSION,derecho:d,conciliacion:c,observaciones:obs,saldo:c.saldo,bruto_causado:d.bruto};
  const aPagar=e.importe_a_pagar==null?c.saldo:r2(Math.min(e.importe_a_pagar,c.saldo));
  fila.bruto_a_pagar=aPagar;
  if(e.fecha_pago&&!(e.fiscal_anual&&c.exento_desconocido)){
   if(e.fecha_pago>`${d.ejercicio}-12-19`)add('FUERA_DE_PLAZO',`El pago del ${e.fecha_pago.split('-').reverse().join('/')} es posterior al 19 de diciembre, último día para pagarlo (art. 87 LFT: antes del día veinte).`,false);
   try{
    const x=exencion(aPagar,e.fecha_pago,c.exento_usado);fila.fiscal={...x};
    const g=x.gravado;
    if(e.metodo_isr==='ART174'){
     if(!(e.ingreso_mensual_ordinario>0))throw Error('Falta el ingreso ordinario mensual para el art. 174.');
     fila.fiscal.isr_detalle=isrArt174({gravado:g,ingreso_mensual_ordinario:e.ingreso_mensual_ordinario},e.tarifa_mensual);
    }else if(e.calcularIsr96){
     fila.fiscal.isr_detalle=e.calcularIsr96(g);
    }else throw Error('Falta el contexto fiscal del periodo de pago.');
    fila.fiscal.isr=r2(fila.fiscal.isr_detalle.isr);
    fila.fiscal.neto=r2(aPagar-fila.fiscal.isr);
   }catch(x){add('FISCAL_INCOMPLETO',x.message+' Se muestra el bruto confirmado; el neto queda sin determinar.',true);}
  }
  if(!(aPagar>0)&&!obs.some(o=>o.bloquea))fila.estado='SIN_SALDO';
  else fila.estado=obs.some(o=>o.bloquea)?'BLOQUEADA':'LISTA';
  return fila;
 }

 /* Desglose explicable de la exención (LISR 93-XIV) a partir de la fila calculada: pantalla y Excel usan
    los mismos importes que valida el servidor (tope − usado del año = disponible; exento = mín(bruto, disponible)).
    Referencias: CFDI timbrados con percepción SAT 002 exenta (uno por UUID). Reservado: aplicaciones de
    aguinaldo en nóminas aún no autorizadas (ya comprometen el saldo, pero no están pagadas). El ISR art. 96
    atribuible se separa en tarifa sobre el gravado y subsidio al empleo que deja de aplicar. */
 function desgloseExencion(fila,fiscalAnual,aplicaciones){
  const x=fila&&fila.fiscal;if(!x)return null;
  let referencias;
  if(fiscalAnual)referencias=(fiscalAnual.fuentes||[]).filter(f=>Number(f.exento)>0)
   .map(f=>({tipo:'CFDI',uuid:f.uuid||null,documento_id:f.id||null,exento:r2(f.exento)}));
  else referencias=((fila.conciliacion&&fila.conciliacion.detalle)||[]).filter(e=>e.clase==='ACREDITADO'&&Number(e.exento)>0)
   .map(e=>({tipo:e.origen,uuid:null,documento_id:e.id||null,exento:r2(e.exento)}));
  const cfdi=r2(referencias.reduce((t,f)=>t+f.exento,0));
  const reservas=(aplicaciones||[]).filter(a=>a.estado==='APLICADO'&&!ESTADOS_ACREDITADOS.includes(a.estado_destino)&&Number(a.exento)>0)
   .map(a=>({id:a.id,fecha_pago:a.fecha_pago||null,estado_destino:a.estado_destino||null,exento:r2(a.exento)}));
  const reservado=r2(Math.min(Math.max(0,x.exento_usado-cfdi),reservas.reduce((t,a)=>t+a.exento,0)));
  const d=x.isr_detalle||{},art96=d.metodo==='ART96',efecto=art96?r2(d.efecto_subsidio||0):0;
  return {uma:x.uma,tope:x.tope,usado:x.exento_usado,consumido:r2(x.exento_usado-reservado),referencias,
   aplicaciones_registradas:r2(Math.max(0,x.exento_usado-cfdi-reservado)),reservado,reservas,disponible:x.disponible,
   bruto:r2(x.exento+x.gravado),exento:x.exento,gravado:x.gravado,cabe_completo:x.gravado===0,
   isr:x.isr==null?null:x.isr,isr_tarifa:x.isr==null?null:r2(x.isr-efecto),efecto_subsidio:efecto,
   isr_ordinario:art96&&!d.sin_gravado?r2(d.isr_ordinario||0):null,metodo:d.metodo||null};
 }

 /* Texto canónico (orden de llaves estable) para huellas reproducibles. */
 function canonico(v){
  if(Array.isArray(v))return '['+v.map(canonico).join(',')+']';
  if(v&&typeof v==='object')return '{'+Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>JSON.stringify(k)+':'+canonico(v[k])).join(',')+'}';
  return JSON.stringify(v===undefined?null:v);
 }


 /* 15/12/2026 · Aguinaldo íntegro (modo «Registrado y diferencial», VIP; instrucción de la dirección).
    Base diaria = la mayor entre el SD registrado (IMSS) y el sueldo real: sueldo real del periodo ÷ días que representa
    (control salarial interno) o SD + diferencial del periodo ÷ días. Sin diferencial registrado, el SD. El causado sobre
    esa base se DEPOSITA completo; el bruto que se timbra en NOI se eleva hasta que bruto − ISR = causado al centavo
    (el ISR queda a cargo del patrón). Misma exención (30 UMA del año) y mismo método ISR que el registrado. Con
    aguinaldo ya aplicado, acreditado o reservado en el ciclo no se calcula: se revisa en el conciliador. */
 function baseIntegro(sd,fuente){
  const reg=Number(sd);
  if(!(reg>0))return {error:'Falta el salario diario registrado.'};
  if(fuente?.estado==='SIN_DIFERENCIAL')return {base:reg,origen:'REGISTRADO',registrado:reg,real:null,divisor:null,sueldo_real:null};
  if(!fuente||fuente.estado!=='DETERMINADO'||!(Number(fuente.divisor)>0)||fuente.monto==null&&fuente.sueldo_real==null)return {error:fuente?.motivo||'Sueldo real no determinado: confirma la fuente salarial.'};
  const interno=fuente.fuente==='SUELDO_INTERNO',periodo=fuente.sueldo_real!=null?Number(fuente.sueldo_real):null,div=Number(fuente.divisor);
  if(interno&&periodo==null)return {error:'La fuente del control salarial interno no trae el sueldo real: actualiza la plataforma y recalcula.'};
  const real=periodo!=null?periodo/div:reg+Number(fuente.monto)/div;
  if(!Number.isFinite(real)||real<0)return {error:'Sueldo real inválido.'};
  const mayor=real-reg>1e-6; // sueldo real = SD × días (sólo error de punto flotante) cuenta como igual
  return {base:mayor?real:reg,origen:mayor?'SUELDO_REAL':'REGISTRADO',registrado:reg,real,divisor:div,sueldo_real:periodo};
 }
 /* Bruto que deja exactamente el neto: punto fijo b = neto + ISR(b) desde b = neto. El ISR no baja al subir el bruto
    (exención fija, tarifa progresiva, subsidio que sólo se pierde), así la sucesión sube al centavo y se detiene en el
    menor bruto cuyo neto es el objetivo. */
 function brutoIntegro(neto,isrDe){
  const objetivo=r2(neto);let b=objetivo,s=isrDe(b);
  for(let k=0;k<1000;k++){
   const nb=r2(objetivo+s.isr);
   if(nb===b)break;
   if(nb<b)throw Error('El ISR bajó al subir el bruto: no se puede elevar el bruto al neto exacto.');
   b=nb;s=isrDe(b);
  }
  if(r2(b-s.isr)!==objetivo)throw Error('No se encontró un bruto que deje exactamente el neto a depositar.');
  return {...s,bruto:b};
 }
 function calcularIntegro(e,fuente,aplicaciones){
  const b=baseIntegro(e.salario_base,fuente);
  const fila=calcularFila({...e,salario_base:b.error?Number(e.salario_base):b.base});
  const obs=[...fila.observaciones],c=fila.conciliacion||{};
  /* Causado IMSS: el mismo cálculo sobre el SD registrado. Diferencial = causado real − causado IMSS (informativo:
     ya va dentro del depósito íntegro, que se dispersa completo por IMSS). */
  const filaImss=b.origen==='SUELDO_REAL'?calcularFila(e):fila,causadoImss=filaImss.bruto_a_pagar==null?null:r2(filaImss.bruto_a_pagar);
  const integro={base:b.base??null,origen:b.origen||null,sd_registrado:b.registrado??Number(e.salario_base),real_diario:b.real??null,sueldo_real:b.sueldo_real??null,divisor:b.divisor??null,
   causado:null,causado_imss:causadoImss,diferencial:null,bruto_noi:null,isr_empresa:null,dispersar_imss:null,sin_elevar:null};
  if(b.error)obs.push({codigo:'SUELDO_REAL_NO_DETERMINADO',texto:b.error,bloquea:true});
  if(fuente?.estado==='SIN_DIFERENCIAL')obs.push({codigo:'SIN_DIFERENCIAL',texto:'Sin diferencial registrado: su aguinaldo se calcula con el SD IMSS y se deposita íntegro.',bloquea:false});
  if((aplicaciones||[]).length||r2(Number(c.acreditado||0)+Number(c.reservado||0))>0)
   obs.push({codigo:'INTEGRO_CON_PAGOS_PREVIOS',texto:'Ya tiene aguinaldo aplicado, acreditado o reservado en el ciclo: el depósito íntegro se calcula sólo sin pagos previos. Revísalo en el conciliador de aguinaldo.',bloquea:true});
  const causado=r2(fila.bruto_a_pagar);let fiscal=null,bruto=null;
  if(!obs.some(o=>o.bloquea)&&causado>0){
   try{
    if(!fila.fiscal)throw Error('Falta la fecha de pago para el cálculo fiscal.');
    if(e.metodo_isr==='ART174'&&!(e.ingreso_mensual_ordinario>0))throw Error('Falta el ingreso ordinario mensual para el art. 174.');
    if(e.metodo_isr!=='ART174'&&!e.calcularIsr96)throw Error('Falta el contexto fiscal del periodo de pago.');
    const usado=Number(fila.fiscal.exento_usado||0);
    const isrDe=v=>{const x=exencion(v,e.fecha_pago,usado),d=e.metodo_isr==='ART174'?isrArt174({gravado:x.gravado,ingreso_mensual_ordinario:e.ingreso_mensual_ordinario},e.tarifa_mensual):e.calcularIsr96(x.gravado);return {x,detalle:d,isr:r2(d.isr)};};
    const g=brutoIntegro(causado,isrDe),s=isrDe(causado);
    bruto=g.bruto;fiscal={...g.x,isr:g.isr,neto:causado,isr_detalle:{...g.detalle,isr:g.isr,integro:true,neto_objetivo:causado}};
    // Comparativo: el mismo causado timbrado sin elevar (cálculo normal: la persona recibiría causado − ISR).
    Object.assign(integro,{causado,bruto_noi:bruto,isr_empresa:g.isr,dispersar_imss:causado,
     sin_elevar:{bruto:causado,exento:r2(s.x.exento),gravado:r2(s.x.gravado),isr:s.isr,neto:r2(causado-s.isr)}});
   }catch(x){obs.push({codigo:'FISCAL_INCOMPLETO',texto:x.message,bloquea:true});}
  }else if(!obs.some(o=>o.bloquea))Object.assign(integro,{causado,dispersar_imss:causado});
  if(integro.causado!=null&&causadoImss!=null){
   integro.diferencial=r2(Math.max(0,integro.causado-causadoImss));
   if(integro.causado<causadoImss)obs.push({codigo:'INTEGRO_MENOR_IMSS',texto:'El causado con la base mayor resultó menor que el causado IMSS: revisa la base salarial.',bloquea:true});
  }
  const bloq=obs.some(o=>o.bloquea);
  return {...fila,componente:'INTEGRO',componentes:undefined,integro,fuente_salarial:fuente||null,sin_diferencial:fuente?.estado==='SIN_DIFERENCIAL',observaciones:obs,
   estado:bloq?'BLOQUEADA':causado>0?'LISTA':'SIN_SALDO',bruto_a_pagar:bloq?null:causado>0?bruto:0,saldo:bloq?null:causado,fiscal:bloq?null:causado>0?fiscal:fila.fiscal};
 }

 /* Componentes de una misma gratificación: días comunes; fuentes y saldos separados.
    El impuesto se evalúa sobre el total y se resta lo previamente retenido.
    Una diferencia fiscal negativa requiere revisión, nunca se borra un impuesto anterior. */
 function calcularComponentes(e,fuente,modo,aplicaciones){
  const apps=(aplicaciones||[]).filter(a=>a.estado==='APLICADO'),tipo=a=>a.componente||'REGISTRADO';
  if(modo==='AMBOS')return calcularIntegro(e,fuente,apps);
  const reg=calcularFila(e);reg.componente='REGISTRADO';
  if((modo==='REGISTRADO'||!modo)&&!apps.some(a=>tipo(a)==='DIFERENCIAL'))return {...reg,componentes:{REGISTRADO:reg}};
  const faltante=texto=>({componente:'DIFERENCIAL',estado:'BLOQUEADA',derecho:reg.derecho,
   bruto_a_pagar:null,bruto_causado:null,observaciones:[{codigo:'DIFERENCIAL_NO_DETERMINADO',texto,bloquea:true}]});
  // «Sólo diferencial» sin diferencial: nada que pagar (SIN_SALDO); con diferencial ya aplicado, revisión.
  let dif;const sinDif=fuente?.estado==='SIN_DIFERENCIAL';
  if(!sinDif&&(!fuente||fuente.estado!=='DETERMINADO'||!(Number(fuente.divisor)>0)||fuente.monto==null))dif=faltante(fuente?.motivo||'Diferencial no determinado');
  else {
   const di=sinDif?0:Number(fuente.monto)/Number(fuente.divisor);
   if(!Number.isFinite(di)||di<0)dif=faltante('Base del diferencial inválida.');
   else {
    const ad=apps.filter(a=>tipo(a)==='DIFERENCIAL');
    dif=di===0?{componente:'DIFERENCIAL',estado:ad.length?'BLOQUEADA':'SIN_SALDO',derecho:{...reg.derecho,salario_base:0,bruto:0},conciliacion:conciliar(0,[],e.fecha_pago?.slice(0,4)),bruto_causado:0,bruto_a_pagar:0,saldo:0,fiscal:{...exencion(0,e.fecha_pago,Number(e.fiscal_anual?.exento_usado||0)),isr:0,neto:0},observaciones:ad.length?[{codigo:'DIFERENCIAL_REDUCIDO',texto:'Hay aplicaciones anteriores sobre una base mayor. Requiere revisión; no se retiran automáticamente.',bloquea:true}]:[]}:calcularFila({...e,salario_base:di,evidencias:ad.map(a=>({id:a.id,operacion:'APL:'+a.id,origen:'APLICACION',estado:a.estado_destino||'APLICADO',importe_bruto:Number(a.bruto),exento:Number(a.exento),fecha_pago:a.fecha_pago,aplicado:true}))});
    dif.componente='DIFERENCIAL';dif.fuente_salarial=fuente;
   }
  }
  const cs={REGISTRADO:reg,...(modo==='REGISTRADO'||!modo?{}:{DIFERENCIAL:dif})},seleccion=modo==='DIFERENCIAL'?[dif]:modo==='REGISTRADO'||!modo?[reg]:[reg,dif];

  const prev=apps.filter(a=>String(a.fecha_pago||'').slice(0,4)===String(e.fecha_pago).slice(0,4));
  let usado=Number(e.fiscal_anual?.exento_usado??reg.conciliacion?.exento_usado??0),gravadoPrev=r2(prev.reduce((s,a)=>s+Number(a.gravado),0)),isrPrev=r2(prev.reduce((s,a)=>s+Number(a.isr),0));
  for(const c of seleccion.filter(c=>c.estado==='LISTA'&&c.bruto_a_pagar>0)){
   try{
    if(prev.some(a=>a.metodo_isr!==e.metodo_isr))throw Error('Las aplicaciones anteriores usan otro método ISR. Requiere conciliación fiscal.');
    if((e.evidencias||[]).some(v=>v.origen!=='APLICACION'&&Number(v.importe_bruto)>0))throw Error('Hay aguinaldo externo del ciclo sin ISR atribuible por componente. Vincula el desglose fiscal antes de aplicar el diferencial.');
    const x=exencion(c.bruto_a_pagar,e.fecha_pago,usado),totalG=r2(gravadoPrev+x.gravado);
    const total=e.metodo_isr==='ART174'?isrArt174({gravado:totalG,ingreso_mensual_ordinario:e.ingreso_mensual_ordinario},e.tarifa_mensual):e.calcularIsr96(totalG);
    const incremental=r2(total.isr-isrPrev);
    if(!Number.isFinite(incremental)||incremental<0||incremental>x.gravado)throw Error('El ISR incremental requiere un ajuste fiscal conciliado; no se cambia la retención anterior.');
    c.fiscal={...x,isr:incremental,neto:r2(c.bruto_a_pagar-incremental),isr_detalle:{...total,isr:incremental,isr_total:total.isr,isr_previo:isrPrev,gravado_previo:gravadoPrev,incremental_componentes:true}};
    usado=r2(usado+x.exento);gravadoPrev=totalG;isrPrev=r2(isrPrev+incremental);
   }catch(error){c.estado='BLOQUEADA';c.fiscal=null;c.observaciones.push({codigo:'FISCAL_INCOMPLETO',texto:error.message,bloquea:true});}
  }
  const obs=seleccion.flatMap(c=>c.observaciones||[]),sum=k=>r2(seleccion.reduce((s,c)=>s+Number(c[k]||0),0));
  const completos=seleccion.every(c=>['LISTA','SIN_SALDO'].includes(c.estado));
  const fiscal=completos?Object.fromEntries(['bruto','exento','gravado','isr','neto'].map(k=>[k,r2(seleccion.reduce((s,c)=>s+Number(k==='bruto'?c.bruto_a_pagar:c.fiscal?.[k]||0),0))])):null;
  if(fiscal)Object.assign(fiscal,{uma:seleccion.find(c=>c.fiscal)?.fiscal?.uma,tope:seleccion.find(c=>c.fiscal)?.fiscal?.tope,exento_usado:Number(e.fiscal_anual?.exento_usado??reg.conciliacion?.exento_usado??0)});
  if(fiscal)fiscal.isr_detalle={metodo:e.metodo_isr,isr:fiscal.isr};
  return {...reg,componentes:cs,estado:completos?(sum('bruto_a_pagar')>0?'LISTA':'SIN_SALDO'):'BLOQUEADA',observaciones:obs,
   derecho:reg.derecho,conciliacion:{...reg.conciliacion,causado:sum('bruto_causado'),acreditado:r2(seleccion.reduce((s,c)=>s+Number(c.conciliacion?.acreditado||0),0)),reservado:r2(seleccion.reduce((s,c)=>s+Number(c.conciliacion?.reservado||0),0))},
   bruto_causado:sum('bruto_causado'),bruto_a_pagar:completos?sum('bruto_a_pagar'):null,saldo:completos?sum('saldo'):null,fiscal};
 }

 return Object.freeze({calcularComponentes,calcularIntegro,baseIntegro,brutoIntegro,VERSION,NATURALEZAS,EXENTO_SIN_DATO,UMA,naturalezaCatalogo,naturalezaRamo,computaNaturaleza,eventosCorregidos,tramosServicio,recortar,activoEnFecha,seleccionar,
  ausenciasAplicables,calcularDerecho,conciliar,umaVigente,exencion,isrSemanalMotor,isrArt96Semanal,isrArt96Quincenal,
  isrMensualTarifa,isrArt174,calcularFila,desgloseExencion,canonico,textoPendiente,util:Object.freeze({fecha,iso,sumar,dias,diasAnio,r2})});
});
