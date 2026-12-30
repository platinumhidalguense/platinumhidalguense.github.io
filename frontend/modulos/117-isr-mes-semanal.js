/* Ajuste del mes de ISR en la última nómina semanal del año, 2026-12-29. Es el «Ajustado» de NOI para quien no lleva el anual porque no trabajó
   el ejercicio completo (entró este año o fue baja y reingreso).
   Impuesto = tarifa mensual sobre todo lo gravado en diciembre − subsidio del mes (se pierde si se rebasa el tope) − ISR ya retenido en el mes.
   Lo gravado son los sueldos por días calendario (la semana que empieza en noviembre entra en proporción) y el aguinaldo de diciembre.
   La plataforma lo calcula; el «Desglose de ISR» Ajustado de NOI también se puede importar y entonces manda. Se guarda junto al ajuste anual
   (metodo MES) y sólo para las personas que se confirman en la pantalla: nadie lo lleva por sí solo. */
function isrMEs(x){return ['MES','MES_SEMANAL'].includes(x?.metodo);}
/* Con días de enero en la última nómina no se sabe qué parte de su gravable es de diciembre, ni aquí ni con el archivo de NOI. */
function isrMExigirDiciembre(u){if(u.hasta>u.fecha_pago.slice(0,4)+'-12-31')throw Error('La última nómina del año termina en enero y el ajuste del mes sólo se puede hacer si termina el 31 de diciembre. Pártela en «Parámetros de nómina».');}
/* La misma cuenta que hace el servidor. e: acumulados de diciembre sin esta nómina; actual: gravable de esta nómina. */
function isrMCalcular(e,actual,fechaPago){
  const r=redondearCentavos,v=FISC(fechaPago,true),previo=isrQNumero(e.gravable_acumulado,'gravable de diciembre'),act=isrQNumero(actual,'gravable de la nómina'),local=isrQNumero(e.impuesto_local??0,'impuesto local'),retenido=isrQNumero(e.isr_acumulado,'ISR retenido en diciembre');
  if(local>r((previo+act)*.05))throw Error('Revisa el impuesto local acumulado: no es válido.');
  const base=r(previo+act-local),t=isrQImpuesto(base,v.tarifa,e.criterio_limite_inferior||'TARIFA_SAT','mensual'),subsidio=base>0&&base<=Number(v.subsidio_tope_mensual)?r(v.subsidio_mensual):0,mes=Math.max(0,t.impuesto-subsidio),raw=mes-retenido;
  return {base_mes:base,limite_inferior:t.limite,cuota_fija:t.cuota,tasa:t.tasa,subsidio_mes:subsidio,isr_mes:isrQCentavos(mes),isr_acumulado:retenido,isr_periodo:isrQCentavos(Math.max(0,raw)),saldo_favor:0,retenido_de_mas:isrQCentavos(Math.max(0,-raw))};
}
async function isrMLeer(obra_id,ejercicio){
  const {data,error}=await sb.rpc('control_isr_mes_semanal',{p_accion:'LEER',p_datos:{obra_id,ejercicio}});
  if(error||!Array.isArray(data?.personas))throw Error('No se pudieron leer los datos de diciembre: '+(error?.message||'respuesta incompleta'));
  return data;
}
/* Nóminas semanales de diciembre anteriores a la última, de la más antigua a la más reciente, sin huecos. */
function isrMSemanas(obra_id,u){
  const inicio=u.fecha_pago.slice(0,4)+'-12-01',out=[];let sigue=u.desde;
  for(let k=u.semana-1;sigue>inicio;k--){
    let c=null;try{c=k>0?calendarioNominaDe({obra_id,periodo_pago:'SEMANAL'},'S'+k):null;}catch(e){}
    if(!c||retSumarDias(c.hasta,1)!==sigue||out.length>6)throw Error(`En el calendario del centro falta la nómina que termina el ${isrQFecha(retSumarDias(sigue,-1))}.`);
    out.unshift({...c,semana:k});sigue=c.desde;
  }
  return out;
}
/* Gravable e ISR retenido de cada persona en esas nóminas, con las faltas y sueldos registrados. El ISR se lleva al mes con los días de NOI en
   este centro (los de la última nómina) y con su cuenta exacta, que es como se timbraron. Va persona por persona: lo que impide calcular a una
   no detiene a las demás. sin: personas que no hace falta calcular (las que llevan el anual). */
function isrMAcumular(obra_id,u,sin=new Set()){
  const inicio=u.fecha_pago.slice(0,4)+'-12-01',r4=v=>Math.round(v*1e4)/1e4,out=new Map();
  for(const c of isrMSemanas(obra_id,u)){
    const sem='S'+c.semana,act=pyCandidatos(c.desde,c.hasta,'SEMANAL').act.filter(w=>!sin.has(w.id)),dias=Math.round((retFecha(c.hasta)-retFecha(c.desde<inicio?inicio:c.desde))/86400000)+1,parte=dias/c.dias;
    for(const w of act){
      const x=out.get(w.id)||{gravable:0,isr:0,dias:0,subsidio:false,notas:[],motivos:[]};out.set(w.id,x);
      try{
        const f=proyModelo([w],[],sem,[]).filas[0];if(!f)continue;
        if(f.vigencia||f.ingreso_por_confirmar)x.motivos.push('entró en diciembre');
        const b=isrABase(f.w,c,f.sueldo,redondearCentavos(f.sueldo-f.incidencias)),isr=b.gravable>0?isrOrdinarioSemanal(b.gravable,c.dias,FISC(c.fecha_pago),{sinSubsidio:c.parametros?.subsidio==='NO',diasMes:perfilNominaSemanal(f.w,u.fecha_pago).dias_mes,exacta:true}):{isr:0,subsidio:0};
        x.gravable=r4(x.gravable+b.gravable*parte);x.isr=r4(x.isr+isr.isr*parte);x.dias+=dias;if(isr.subsidio>0)x.subsidio=true;
        if(b.sin_pago)x.notas.push(sem+' sin pago');else if(b.ausencias)x.notas.push(sem+' con faltas u otros descuentos');
      }catch(e){x.motivos.push(/incidencia automática guardada/.test(e.message)?`${sem}: su falta se guardó con otro salario o SDI`:sem+': '+e.message.replace(/\.$/,''));}
    }
  }
  return out;
}
/* Quienes pueden llevarlo: personal de la última nómina sin ajuste anual. A quien se le importó el de NOI no se le cambia por el calculado. */
function isrMProponer(data,mes,modelo,acumulado){
  const u=data.ultima,filas=[],omitidas=[],r4=v=>Math.round(v*1e4)/1e4,esperados=Math.round((retFecha(u.desde)-retFecha(u.fecha_pago.slice(0,4)+'-12-01'))/86400000);
  for(const f of modelo.filas){
    if(f.fin||f.w.periodo_pago==='QUINCENAL')continue;
    const previo=data.filas.find(x=>x.trabajador_id===f.w.id),anual=previo&&!isrMEs(previo.entradas);if(previo?.vigente&&(anual||previo.entradas.origen==='NOI'))continue;
    const quien=`#${f.w.no_trab} ${fullName(f.w)}`,fuera=motivo=>omitidas.push({quien,motivo}),p=mes.personas.find(x=>x.trabajador_id===f.w.id),a=acumulado.get(f.w.id),motivos=[...new Set([p?.revisar,...(a?.motivos||[])].filter(Boolean))];
    if(anual){fuera('tiene un ajuste anual importado para otros días: impórtalo otra vez o quítalo');continue;}
    if(!p||!a){fuera('no está en las nóminas anteriores de diciembre de este centro');continue;}
    if(!motivos.length&&a.dias!==esperados)motivos.push(`no estuvo en todas las nóminas de diciembre (${a.dias} de ${esperados} días)`);
    if(motivos.length){fuera(motivos.join('; '));continue;}
    try{
      const c=isrAPeriodo(f.w,'S'+u.semana);if(!c||!periodoPropioDe(f.w,'S'+u.semana)&&(c.desde!==u.desde||c.hasta!==u.hasta))throw Error('los días de esta nómina no están cargados: recarga la plataforma');isrMExigirDiciembre(c);
      const b=isrABase(f.w,c,sueldoDelPeriodo(f.w,'S'+u.semana),redondearCentavos(f.sueldo-f.incidencias)),g=Number(p.aguinaldo_gravado),i=Number(p.aguinaldo_isr);
      const e={metodo:'MES',origen:'PLATAFORMA',no_trab:f.w.no_trab,nombre:fullName(f.w),sd:Number(f.w.sd),gravable_acumulado:r4(a.gravable+g),isr_acumulado:r4(a.isr+i),impuesto_local:0,aguinaldo_gravado:g,aguinaldo_isr:i,criterio_limite_inferior:'NOI_SUPERIOR_ANTERIOR'};
      e.gravable_total=r4(e.gravable_acumulado+b.gravable);
      const fila=isrAAplicarFila(f,{entradas:e},c,'S'+u.semana),notas=[...(fila.isr_anual.notas||[]),...a.notas];
      if(g>0&&p.pagado===false)notas.push('su aguinaldo no tiene pago registrado');
      filas.push({entrada:{trabajador_id:f.w.id,...e},fila,sueldos:a.gravable,subsidio:a.subsidio,notas});
    }catch(err){fuera(err.message.replace(/\.$/,''));}
  }
  for(const {w,motivo} of modelo.sin_calcular||[])if(!data.filas.some(x=>x.trabajador_id===w.id&&x.vigente&&(!isrMEs(x.entradas)||x.entradas.origen==='NOI')))omitidas.push({quien:`#${w.no_trab} ${fullName(w)}`,motivo});
  return {origen:'PLATAFORMA',filas,omitidas,ultima:u};
}
/* Diciembre pudo cambiar después de guardar el ajuste (una falta de una semana anterior, el aguinaldo ya timbrado). No se cambia solo: se avisa. */
async function isrMRevisarCambios(modelo){
  const obra=OBRA?.id,es=f=>f.w.obra_id===obra&&isrMEs(f.isr_anual)&&f.isr_anual.origen==='PLATAFORMA'&&!f.isr_anual.sin_pago,xs=modelo.filas.filter(es);if(!xs.length)return modelo;
  const r4=v=>Math.round(v*1e4)/1e4;let nota;
  try{
    const mes=await isrMLeer(obra,Number(xs[0].isr_anual.fecha_pago.slice(0,4)));if(OBRA?.id!==obra)return modelo;
    const suyas=new Set(xs.map(f=>f.w.id)),acumulado=isrMAcumular(obra,mes.ultima,new Set(WORKERS.filter(w=>!suyas.has(w.id)).map(w=>w.id)));
    nota=f=>{
      const p=mes.personas.find(x=>x.trabajador_id===f.w.id),a=acumulado.get(f.w.id),z=f.isr_anual,motivo=p?.revisar||a?.motivos[0]||(!p||!a?'no está en las nóminas anteriores de diciembre de este centro':'');
      if(motivo)return `algo de diciembre cambió después de guardar el ajuste (${motivo}): importa su desglose «Ajustado» de NOI`;
      const hoy=isrMCalcular({gravable_acumulado:r4(a.gravable+Number(p.aguinaldo_gravado)),isr_acumulado:r4(a.isr+Number(p.aguinaldo_isr)),criterio_limite_inferior:'NOI_SUPERIOR_ANTERIOR'},z.gravable_actual,z.fecha_pago).isr_periodo;
      return Math.abs(hoy-z.isr_periodo)>.0101?`algo de diciembre cambió después de guardar el ajuste y hoy su ISR sería $${money(hoy)}: vuelve a calcular el ajuste del mes`:'';
    };
  }catch(e){nota=()=>'no se pudo comprobar si algo de diciembre cambió después de guardar el ajuste';}
  return {...modelo,filas:modelo.filas.map(f=>{const n=es(f)&&nota(f);return n?{...f,isr_anual:{...f.isr_anual,notas:[...(f.isr_anual.notas||[]),n]}}:f;})};
}
/* «Desglose de ISR» Ajustado: 3 gravable acumulado del mes sin esta nómina, 4 gravable de esta nómina, 5 impuesto local, 21 ISR previo y 22 ISR
   del periodo. Lo que no se reproduce con la tarifa mensual oficial no se guarda. */
function isrMLeerHoja(rows,fechas){
  const h=rows.findIndex(x=>isrQNormalizar(x[0])==='TRABAJADOR'&&isrQNormalizar(x[3]).startsWith('GRAVABLEACUMULADO')&&/^ISR/.test(isrQNormalizar(x[22])));
  if(h<0)throw Error('No se encontraron las columnas del desglose ajustado.');
  const filas=[];
  for(let i=h+1;i<rows.length;i++){
    const x=rows[i],n=(c,t)=>isrQNumero(x[c],t+' en la fila '+(i+1));if(!/^\d+$/.test(String(x[0]).trim()))continue;
    if(x[22]===''||!Number.isFinite(Number(x[22])))throw Error('Falta o es inválido el ISR del periodo en la fila '+(i+1)+'.');
    filas.push({fila:i+1,no_trab:Number(x[0]),nombre:String(x[1]).trim(),sd:n(2,'el salario diario'),gravable_acumulado:n(3,'el gravable acumulado'),gravable_actual:n(4,'el gravable actual'),impuesto_local:n(5,'el impuesto local'),isr_acumulado:n(21,'el ISR previo'),isr_noi_raw:Number(x[22])});
  }
  if(!filas.length)throw Error('El desglose no trae trabajadores.');
  if(new Set(filas.map(f=>f.no_trab)).size!==filas.length)throw Error('El desglose trae trabajadores repetidos.');
  return {tipo:'AJUSTADO',desde:fechas[0],hasta:fechas[1],filas};
}
/* «Desglose de ISR» de una persona (reporte vertical de NOI), en Excel o PDF. Cada celda o texto llega con su lugar: x a la derecha, y hacia
   abajo en renglones. NOI no pone el dato a la altura exacta de su rótulo, así que se emparejan por orden dentro de su columna y la cuenta de
   la propia hoja confirma que cada dato es el de su rótulo. */
function isrMPieza(texto,x,y,n){
  const t=String(texto??'').replace(/\s+/g,' ').trim(),m=t.match(/^(trabajador|n[oó]mina|d[ií]as de pago|salario diario)\s*:?\s*([^\s:].*)$/i);if(!t)return [];
  if(m)return [...isrMPieza(m[1],x,y),...isrMPieza(m[2],x+.1,y)];
  let f=null;try{f=isrQFechasNOI(t)[0]||null;}catch(e){}
  return [{t,k:isrQNormalizar(t),x,y,f,n:n??(/^-?[\d,]*\.?\d+$/.test(t)?Number(t.replace(/,/g,'')):null)}];
}
function isrMCeldas(ws){
  return Object.keys(ws||{}).filter(a=>a[0]!=='!').flatMap(a=>{
    const c=ws[a],p=XLSX.utils.decode_cell(a);if(c?.v==null||c.t==='e')return [];
    return isrMPieza(c.v,p.c,p.r,c.t==='n'?c.v:null);
  });
}
function isrMEsPDF(bytes){return String.fromCharCode(...new Uint8Array(bytes).slice(0,1024)).includes('%PDF-');}
async function isrMLeerPDF(bytes){
  if(!pdfjsListo())throw Error('No cargó el lector de PDF. Recarga la página.');
  let doc=null;const paginas=[];
  try{doc=await pdfjsLib.getDocument({data:new Uint8Array(bytes).slice()}).promise;}catch(e){throw Error('No se pudo abrir el PDF. Usa el que genera NOI, sin contraseña.');}
  try{
    if(doc.numPages>200)throw Error('El PDF supera 200 páginas. Impórtalo por partes.');
    for(let p=1;p<=doc.numPages;p++)paginas.push((await(await doc.getPage(p)).getTextContent()).items.flatMap(i=>isrMPieza(i.str,i.transform[4],-i.transform[5]/13)));
  }finally{await doc.destroy();}
  if(!paginas.some(p=>p.length))throw Error('El PDF no trae texto. Usa el que genera NOI, no una foto ni un escaneo.');
  const d=isrMLeerIndividual(paginas);
  if(!d)throw Error('En PDF sólo se lee el «Desglose de ISR» de NOI de una persona por hoja. El que trae a todos en una lista se importa en Excel.');
  return d;
}
/* Nada si no es ese reporte. */
function isrMLeerIndividual(paginas){
  const tipos=[...new Set(paginas.flat().map(p=>p.k.match(/TIPODECALCULO(MENSUAL|AJUSTADO|ANUAL)$/)?.[1]).filter(Boolean))],filas=[];
  if(!tipos.length||!paginas.flat().some(p=>p.k==='TRABAJADOR'))return null;
  if(tipos.length>1||tipos[0]!=='AJUSTADO')throw Error(`Este desglose de una persona es de cálculo «${tipos.join(' y ').toLowerCase()}». El de una persona sólo se importa con tipo de cálculo Ajustado; para el ajuste anual genera en NOI el de todos los trabajadores.`);
  for(const pagina of paginas){
    const inicio=pagina.filter(p=>p.k==='TRABAJADOR').map(p=>p.y).sort((a,b)=>a-b);
    inicio.forEach((y,i)=>filas.push(isrMLeerPersona(pagina.filter(p=>p.y>y-.5&&!(p.y>inicio[i+1]-.5)))));
  }
  if(new Set(filas.map(f=>f.no_trab)).size!==filas.length)throw Error('El desglose trae trabajadores repetidos.');
  if(new Set(filas.map(f=>f.hasta)).size!==1)throw Error('El archivo trae hojas de nóminas distintas. Impórtalas por separado.');
  return {tipo:'AJUSTADO',individual:true,hasta:filas[0].hasta,filas};
}
function isrMLeerPersona(piezas){
  const orden=xs=>[...xs].sort((a,b)=>a.y-b.y||a.x-b.x),mal=(que,quien='')=>Error(`No se pudo leer completo el desglose${quien}: ${que}. Usa el archivo que genera NOI, sin modificarlo.`);
  const alto=piezas.find(p=>p.k==='TRABAJADOR').y,corte=piezas.find(p=>p.k==='BASEGRAVABLEMENSUAL')?.y;if(corte==null)throw mal('falta «Base gravable mensual»');
  // Encabezado: número y nombre, fecha final de la nómina, días de pago y salario diario, en ese orden.
  const cab=orden(piezas.filter(p=>p.y<corte-.5&&!['TRABAJADOR','NOMINA','DIASDEPAGO','SALARIODIARIO'].includes(p.k))).flatMap(p=>{
    if(Number.isInteger(p.n)&&p.n>40000&&p.n<60000&&p.y>alto+.5)return [{...p,n:null,f:new Date(Date.UTC(1899,11,30)+p.n*864e5).toISOString().slice(0,10)}]; // fecha guardada como número de Excel
    const m=p.t.match(/^(\d{1,6}) (\D.*)$/);return m&&!p.f?[...isrMPieza(m[1],p.x,p.y),...isrMPieza(m[2],p.x+.1,p.y)]:[p];});
  const [no,dias,sd,...otros]=cab.filter(p=>p.n!=null).map(p=>p.n),nombre=cab.filter(p=>p.n==null&&!p.f&&/[A-Z]/.test(p.k)).map(p=>p.t).join(' '),fechas=cab.filter(p=>p.f).map(p=>p.f);
  if(!Number.isInteger(no)||!(no>0)||!nombre)throw mal('falta el número o el nombre del trabajador');
  const quien=` de #${no} ${nombre}`;if(fechas.length!==1)throw mal('falta la fecha de la nómina',quien);if(otros.length||!(dias>=0)||!(sd>0))throw mal('faltan los días de pago o el salario diario',quien);
  // Columna izquierda: cada rótulo con su importe. Los títulos de sección se llaman igual que su último renglón.
  const margen=piezas.some(p=>p.k==='GRAVABLEACUMULADO')?Math.min(...piezas.filter(p=>p.n!=null&&p.y>corte-.5).map(p=>p.x)):null,der=Math.min(...piezas.filter(p=>p.y>corte-.5&&p.x>margen&&/^SUBS|^SEDETERMINADO|^NUMERODELATABLADELSUBS/.test(p.k)).map(p=>p.x)),izq=orden(piezas.filter(p=>p.y>corte-.5&&p.x<der)),fin=izq.filter(p=>p.k==='ISRDELANOMINA').at(-1)?.y;
  let rot=izq.filter(p=>p.n==null&&!p.f&&p.k&&p.k!=='BASEGRAVABLEMENSUAL'&&p.y<=fin);for(const k of ['IMPUESTODETERMINADOART113','ISRDELANOMINA']){const xs=rot.filter(p=>p.k===k);if(xs.length>1)rot=rot.filter(p=>p!==xs[0]);}
  const nums=izq.filter(p=>p.n!=null&&p.y<fin+1.5);if(nums.length!==rot.length)throw mal(margen==null||fin==null?'faltan renglones del cálculo':'no hay un importe por cada renglón',quien);
  const v=(k,t,i=0)=>{const j=rot.map((p,j)=>k.test(p.k)?j:-1).filter(j=>j>=0)[i];if(j==null||!nums[j])throw mal('falta '+t,quien);return nums[j].n;};
  const previo=v(/^GRAVABLEACUMULADO$/,'el gravable acumulado'),actual=v(/^GRAVABLEDELPERIODO$/,'el gravable del periodo'),mes=v(/^GRAVABLEMENSUAL$/,'el gravable mensual'),base=v(/^GRAVABLEMENSUAL$/,'el gravable mensual',1),limite=v(/^LIMI?TEINFERIOR$/,'el límite inferior'),exc=v(/^EXC/,'el excedente'),tasa=v(/^PORCENTAJE$/,'el porcentaje'),marginal=v(/^IMPMARGINAL$/,'el impuesto marginal'),cuota=v(/^CUOTAFIJA$/,'la cuota fija'),det=v(/^IMPUESTODETERMINADO/,'el impuesto determinado'),total=v(/^ISRDETERMINADO$/,'el ISR determinado'),isr_acumulado=v(/^ISRACUMULADO$/,'el ISR acumulado'),isr_noi_raw=v(/^ISRDELANOMINA$/,'el ISR de la nómina'),local=rot.some(p=>/IMPUESTOLOCAL/.test(p.k))?v(/IMPUESTOLOCAL/,'el impuesto local'):0;
  // Con ISR o retención en cero la tarifa no descubre un dato corrido: ahí también se exige la resta. El subsidio puede venir ya restado en
  // «ISR determinado», en su propio renglón o sólo a la derecha.
  const rs=orden(piezas.filter(p=>p.k==='SUBSEDETERMINADOARTOCTAVO')).at(-1),junto=rs&&piezas.filter(p=>p.n!=null&&p.x>rs.x).sort((a,b)=>Math.abs(a.y-rs.y)-Math.abs(b.y-rs.y))[0],subsidios=[0,rot.some(p=>/^SUBS/.test(p.k))?v(/^SUBS/,'el subsidio'):0,junto?.n||0];
  const igual=(a,b)=>Math.abs(a-b)<=.0051,resta=s=>{const v=total-s-isr_acumulado;return igual(v,isr_noi_raw)||isr_noi_raw===0&&v<=0;};
  if(!igual(previo+actual,mes)&&!igual(previo+actual-local,mes)||!igual(previo+actual-local,base)||!igual(base-limite,exc)||!igual(exc*tasa/100,marginal)||!igual(marginal+cuota,det)||previo<0||actual<0||local<0||total<0||isr_acumulado<0||(isr_noi_raw<=0||isr_acumulado===0)&&!subsidios.some(resta))throw mal('sus importes no suman entre sí',quien);
  return {no_trab:no,nombre,sd,dias,hasta:fechas[0],gravable_acumulado:previo,gravable_actual:actual,impuesto_local:local,isr_acumulado,isr_noi_raw};
}
function isrMProponerNOI(d,data,modelo){
  const u=data.ultima,r=redondearCentavos,r4=v=>Math.round(v*1e4)/1e4,filas=[],omitidas=[],anuales=[];
  if(!u)throw Error(`Este centro no tiene en su calendario la última nómina semanal de ${data.ejercicio}.`);
  // El de una persona sólo dice cuándo termina la nómina y cuántos días le paga.
  const diasDe=p=>(Date.parse(p.hasta)-Date.parse(p.desde))/864e5+1,dias=diasDe(u),propioDe=f=>periodoPropioDe(f.w,'S'+u.semana);
  const suyo=d.individual?modelo.filas.filter(f=>d.filas.some(x=>x.no_trab===Number(f.w.no_trab))).map(propioDe).find(Boolean):null,fin=(suyo||u).hasta;
  if(!d.individual&&d.desde!==u.desde||d.hasta!==fin)throw Error(`El archivo es de la nómina ${d.individual?'que termina el':`del ${isrQFecha(d.desde)} al`} ${isrQFecha(d.hasta)}; la última del año en este centro es del ${isrQFecha(u.desde)} al ${isrQFecha(u.hasta)}.`);
  isrMExigirDiciembre(u);
  for(const x of d.filas){
    const quien=`#${x.no_trab} ${x.nombre}`,fuera=motivo=>omitidas.push({quien,motivo});
    const f=modelo.filas.find(f=>Number(f.w.no_trab)===x.no_trab&&isrQPalabras(fullName(f.w))===isrQPalabras(x.nombre));
    if(!f){fuera((modelo.sin_calcular||[]).find(s=>Number(s.w.no_trab)===x.no_trab&&isrQPalabras(fullName(s.w))===isrQPalabras(x.nombre))?.motivo||'su número y nombre no corresponden a una persona semanal de esta nómina en este centro');continue;}
    // El archivo puede traer a todos: a quien ya lleva el anual no se le cambia.
    const anual=data.filas.find(z=>z.trabajador_id===f.w.id&&!isrMEs(z.entradas));if(anual?.vigente){anuales.push('#'+x.no_trab);continue;}
    if(anual){fuera('tiene un ajuste anual importado para otros días: impórtalo otra vez o quítalo');continue;}
    if(Number(f.w.sd)!==x.sd){fuera(`su salario diario es $${money(x.sd)} en NOI y $${money(f.w.sd)} en PLATINUM`);continue;}
    if(x.dias===0){fuera('NOI no le paga días en esta nómina');continue;}
    const tope=propioDe(f)?diasDe(propioDe(f)):dias;if(x.dias>tope){fuera(`NOI le paga ${x.dias} días y esta nómina tiene ${tope}`);continue;}
    try{
      const c=isrAPeriodo(f.w,'S'+u.semana);if(!c||!periodoPropioDe(f.w,'S'+u.semana)&&(c.desde!==u.desde||c.hasta!==u.hasta))throw Error('los días de esta nómina no están cargados: recarga la plataforma');isrMExigirDiciembre(c);
      const b=isrABase(f.w,c,sueldoDelPeriodo(f.w,'S'+u.semana),r(f.sueldo-f.incidencias)),e={metodo:'MES',origen:'NOI',no_trab:x.no_trab,nombre:x.nombre,sd:x.sd,gravable_acumulado:r4(x.gravable_acumulado),impuesto_local:x.impuesto_local,isr_acumulado:r4(x.isr_acumulado),isr_noi_raw:x.isr_noi_raw,gravable_total:r4(x.gravable_acumulado+x.gravable_actual)},noi=isrQCentavos(Math.max(0,x.isr_noi_raw));
      const z=['NOI_SUPERIOR_ANTERIOR','TARIFA_SAT'].map(k=>[k,isrMCalcular({...e,criterio_limite_inferior:k},x.gravable_actual,u.fecha_pago)]),bien=z.find(([,a])=>Math.abs(a.isr_periodo-noi)<=.0101);
      if(!bien){fuera(`NOI retiene $${money(noi)} y con la tarifa mensual oficial salen $${money(z[0][1].isr_periodo)}`);continue;}
      e.criterio_limite_inferior=bien[0];const fila=isrAAplicarFila(f,{entradas:e},c,'S'+u.semana),notas=[...(fila.isr_anual.notas||[])];
      if(Math.abs(b.gravable-x.gravable_actual)>.005)notas.push(`NOI gravó $${money(x.gravable_actual)} en esta nómina y PLATINUM $${money(b.gravable)}: revisa sus faltas`);
      filas.push({entrada:{trabajador_id:f.w.id,...e},fila,noi,notas});
    }catch(err){fuera(err.message.replace(/\.$/,''));}
  }
  return {origen:'NOI',filas,omitidas,anuales,ultima:u};
}

/* ---------- Pantalla (dentro de «Ajuste anual de ISR semanal») ---------- */
function isrMSinAjuste(modelo){return (modelo?.filas||[]).filter(f=>!f.fin&&f.w.periodo_pago!=='QUINCENAL'&&!f.isr_anual);}
/* Aviso para quienes llevan la retención normal, y el de quienes ya llevan el ajuste del mes por si diciembre cambió después de guardarlo. */
function isrMVistaOpcion(data,m){
  if(!puedeEditarTrabajador())return '';
  const pend=new Set((m.isr_pendientes||[]).map(p=>p.id)),sin=isrMSinAjuste(m).filter(f=>!pend.has(f.w.id)),con=data.filas.filter(x=>x.vigente&&isrMEs(x.entradas)&&x.entradas.origen!=='NOI');if(!sin.length&&!con.length)return '';
  const n=sin.length;
  return `<div data-isrm-opcion style="margin-top:12px;border:1px solid var(--border);border-radius:8px;padding:10px 12px"><b>Ajuste del mes de diciembre</b><p style="margin:4px 0 8px">${n?`${n} persona${n===1?' no lleva':'s no llevan'} ajuste anual: ${esc(sin.map(f=>'#'+f.w.no_trab).join(', '))}. A quien no trabajó el año completo, NOI le hace el ajuste del mes.${con.length?' También se vuelve a calcular el de quien ya lo tiene.':''}`:'Si cambió algo de diciembre después de guardarlo, vuelve a calcularlo.'}</p><button type="button" class="btn" onclick="isrMPreparar(this)">${n?`Calcular el ajuste del mes de ${n} persona${n===1?'':'s'}`:'Volver a calcular'}</button></div>`;
}
async function isrMPreparar(btn){
  const st=window._ISRA;if(!st||OBRA?.id!==st.obra||!puedeEditarTrabajador())return;
  return unaVez(btn,async()=>{
    const turno=st.turno=(st.turno||0)+1;delete st.propuesta;delete st.mes;
    const p=await isrAPreparar(st),mes=p.modelo?await isrMLeer(st.obra,p.data.ejercicio):null;
    if(OBRA?.id!==st.obra||window._ISRA!==st||st.turno!==turno||!$('ia-out'))return;
    if(!mes)throw Error('Este centro no tiene en su calendario la última nómina semanal del año.');
    if(mes.ultima?.desde!==p.data.ultima.desde||mes.ultima.hasta!==p.data.ultima.hasta)throw Error('Cambió el calendario del centro. Vuelve a abrir esta ventana.');
    isrMExigirDiciembre(p.data.ultima);
    st.data=p.data;st.modelo=p.modelo;st.mes=isrMProponer(p.data,mes,p.modelo,isrMAcumular(st.obra,p.data.ultima,new Set(p.data.filas.filter(x=>!isrMEs(x.entradas)).map(x=>x.trabajador_id))));$('ia-out').innerHTML=isrMVistaPropuesta(st.mes);
  });
}
function isrMVistaPropuesta(p){
  const n=v=>'$'+money(v),noi=p.origen==='NOI',k=p.filas.length,tope=p.filas.filter(x=>x.subsidio&&!x.fila.isr_anual.sin_pago&&x.fila.isr_anual.subsidio_mes===0).map(x=>'#'+x.entrada.no_trab);
  return `<section data-isrm-propuesta style="margin-top:12px"><b>Ajuste del mes de diciembre · ${esc(isrATitulo(p.ultima))}</b>${noi?` <span class="fhint">${esc(p.archivo_nombre)}</span>`:''}
    <p class="fhint">${noi?'Impuesto del mes según el desglose «Ajustado» de NOI, comprobado con la tarifa mensual oficial.':'Tarifa mensual sobre todo lo gravado en diciembre (sueldos por días calendario y aguinaldo), menos el subsidio y menos lo ya retenido. Si algún importe no coincide con NOI, importa su desglose «Ajustado».'}</p>
    ${tope.length?`<p data-isrm-tope style="margin:4px 0"><b>${esc(tope.join(', '))}</b>: con todo lo de diciembre ${tope.length===1?'rebasa':'rebasan'} el tope del subsidio (${n(FISC(p.ultima.fecha_pago,true).subsidio_tope_mensual)}) y ${tope.length===1?'devuelve':'devuelven'} el del mes. Por eso su ISR sube.</p>`:''}
    ${ctrlTabla(['No.','Trabajador','Gravado en diciembre','De ello, aguinaldo','Subsidio del mes','ISR del mes','Ya retenido',...(noi?['ISR en NOI']:[]),'ISR de esta nómina','ISR normal','Neto sin ajuste','Neto a pagar','Notas'],p.filas.map(({entrada:e,fila:f,noi:z,notas})=>{const a=f.isr_anual,v=x=>x==null?'—':n(x);return `<tr><td>${esc(e.no_trab)}</td><td>${esc(e.nombre)}</td><td>${v(a.base_mes)}</td><td>${v(e.aguinaldo_gravado)}</td><td>${v(a.subsidio_mes)}</td><td>${v(a.isr_mes)}</td><td>${n(e.isr_acumulado)}</td>${noi?`<td>${n(z)}</td>`:''}<td><b>${n(a.isr_periodo)}</b></td><td>${n(a.isr_ordinario)}</td><td>${v(a.neto_sin_ajuste)}</td><td><b>${n(f.neto)}</b></td><td style="white-space:normal;min-width:180px">${esc(notas.join('; '))}</td></tr>`;}),'A nadie se le puede calcular.')}
    ${p.omitidas.length?`<p style="color:var(--red)">No se guardarán: ${esc(p.omitidas.map(o=>`${o.quien} (${o.motivo})`).join('; '))}.${noi?'':' Importa su desglose «Ajustado» de NOI.'}</p>`:''}
    ${p.anuales?.length?`<p class="fhint">Vienen en el archivo pero ya llevan el ajuste anual y no cambian: ${esc(p.anuales.join(', '))}.</p>`:''}
    <div style="display:flex;gap:8px;margin-top:12px">${k?`<button type="button" class="btn primary" id="im-confirmar" onclick="isrMConfirmar(this)">Guardar el ajuste del mes de ${k} persona${k===1?'':'s'}</button>`:''}<button type="button" class="btn" onclick="isrACargar()">Cancelar</button></div></section>`;
}
async function isrMConfirmar(btn){
  const st=window._ISRA,p=st?.mes;if(!p?.filas.length)return;
  return unaVez(btn,async()=>{
    if(OBRA?.id!==st.obra)throw Error('Cambió el centro. Vuelve a calcular.');
    const {data,error}=await sb.rpc('control_isr_mes_semanal',{p_accion:'GUARDAR',p_datos:{obra_id:st.obra,ejercicio:st.data.ejercicio,desde:p.ultima.desde,hasta:p.ultima.hasta,origen:p.origen,...(p.origen==='NOI'?{archivo_nombre:p.archivo_nombre,archivo_sha256:p.archivo_sha256}:{}),filas:p.filas.map(x=>x.entrada),confirmado:true}});
    if(error)throw error;if(!(data?.guardados===p.filas.length))throw Error('respuesta incompleta');
    toast(`Ajuste del mes guardado para ${data.guardados} persona${data.guardados===1?'':'s'}. Genera otra vez la proyección de esa nómina.`,'ok');await isrACargar();
  });
}

/* ---------- Proyección y Excel ---------- */
function isrMVistaResumen(m){
  const xs=m.filas.filter(f=>isrMEs(f.isr_anual)),r=redondearCentavos,suma=k=>r(xs.reduce((n,f)=>n+f.isr_anual[k],0)),sin=m.isr_anual_periodo&&puedeEditarTrabajador()&&m.filas.some(f=>f.isr_anual)?isrMSinAjuste(m):[];
  const aviso=sin.length?`<div class="fhint" data-isrm-sin style="margin-top:10px;border:1px solid var(--border);border-radius:8px;padding:10px 12px;color:var(--txt)">${sin.length} persona${sin.length===1?' lleva':'s llevan'} la retención normal de la semana: ${esc(sin.map(f=>'#'+f.w.no_trab).join(', '))}. A quien no trabajó el año completo, NOI le hace el ajuste del mes de diciembre. ${isrABoton('Revisar el ajuste del mes')}</div>`:'';
  if(!xs.length)return aviso;
  const notas=xs.filter(f=>f.isr_anual.notas?.length),extra=xs.filter(f=>f.aguinaldo?.isr||f.jornada?.isr);
  return `<div class="fhint" data-isrm-resumen style="margin-top:10px;border:1px solid var(--border);border-radius:8px;padding:10px 12px;color:var(--txt)"><b>Ajuste del mes de ISR · ${xs.length} persona${xs.length===1?'':'s'}: $${money(suma('isr_periodo'))}</b>. Con la retención normal eran $${money(suma('isr_ordinario'))}; ${suma('delta_isr')<0?'el neto sube':'el neto baja'} $${money(Math.abs(suma('delta_isr')))} en total. ${isrABoton('Ver por persona')}
    ${notas.length?`<ul style="margin:4px 0 0 18px">${notas.map(f=>`<li>#${esc(f.w.no_trab)} ${esc(fullName(f.w))}: ${esc(f.isr_anual.notas.join('; '))}</li>`).join('')}</ul>`:''}
    ${extra.length?`<div style="margin-top:8px;color:var(--amber)">${esc(extra.map(f=>'#'+f.w.no_trab).join(', '))}: en esta nómina también lleva aguinaldo u horas extra con ISR aparte. Confirma con contabilidad que no se cuente dos veces.</div>`:''}</div>${aviso}`;
}
function isrMHoja(modelo){
  const filas=modelo.filas.filter(f=>isrMEs(f.isr_anual)),rows=[['AJUSTE DEL MES DE ISR · ÚLTIMA NÓMINA SEMANAL DEL AÑO'],['NO.','TRABAJADOR','PERIODO','GRAVADO EN DICIEMBRE','SUBSIDIO DEL MES','ISR DEL MES','ISR YA RETENIDO','ISR DE ESTA NÓMINA','ISR NORMAL','DIFERENCIA ISR','NETO SIN AJUSTE','NETO A PAGAR','NOTAS']];
  for(const f of filas){const a=f.isr_anual;rows.push([f.w.no_trab,fullName(f.w),a.desde+' / '+a.hasta,a.base_mes??'',a.subsidio_mes??'',a.isr_mes??'',a.isr_acumulado==null?'':redondearCentavos(a.isr_acumulado),a.isr_periodo,a.isr_ordinario,a.delta_isr,a.neto_sin_ajuste??'',f.neto,(a.notas||[]).join('; ')]);}
  return filas.length?buildSheet(rows,[ST.title,ST.head,...filas.map(()=>[ST.cellC,ST.cell,ST.cell,...Array(9).fill(ST.money),ST.cell])],[8,38,26,...Array(9).fill(18),60],[{s:{r:0,c:0},e:{r:0,c:12}}]):null;
}
