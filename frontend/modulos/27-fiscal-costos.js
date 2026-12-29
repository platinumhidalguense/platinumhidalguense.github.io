/* ================= V10: FISCAL 2026, COSTOS, BAJAS LEGALES, VERIFICADOR ================= */
/* Valores fiscales con vigencia. Una sola fuente: la tabla del servidor que el administrador captura en Sistema → Valores
   fiscales; loadConfig la deja en FISC.valores. FISC.base repite sólo los valores 2025-2026 de esa tabla (una prueba compara
   ambas) para poder trabajar si la consulta falla. Nunca se agregan aquí valores de años siguientes.
   FISC(fecha): valores de esa fecha (hoy si no se indica). Si aún no se capturan usa los últimos registrados y los anota en
   .provisional; así trabajan los motores ordinarios, que nunca se han detenido por esto, y la pantalla lo avisa.
   FISC(fecha,true): sólo valores exactos de la fecha; si falta el que se pide, se detiene y dice cuál, desde cuándo y quién lo captura. */
function FISC(fecha,exacto){
  if(!FISC.base)FISC.base=[
    ['SM_GENERAL','2025-01-01','2025-12-31',278.80,'DOF 23/12/2024'],['SM_GENERAL','2026-01-01','2026-12-31',315.04,'DOF 09/12/2025'],
    ['SM_FRONTERA','2025-01-01','2025-12-31',419.88,'DOF 23/12/2024'],['SM_FRONTERA','2026-01-01','2026-12-31',440.87,'DOF 09/12/2025'],
    ['UMA','2025-02-01','2026-01-31',113.14,'INEGI, UMA 2025'],['UMA','2026-02-01','2027-01-31',117.31,'INEGI, UMA 2026'],
    ['UMI','2026-01-01','2026-12-31',100.81],['ISR_MENSUAL','2026-01-01','2026-12-31',typeof ISR_M==='undefined'?null:ISR_M,'Anexo 8 RMF 2026, DOF 28/12/2025'],
    ['ISR_ANUAL','2026-01-01','2026-12-31',typeof ISR_A==='undefined'?null:ISR_A,'Anexo 8 RMF 2026, DOF 28/12/2025'],
    ['SUBSIDIO_PCT','2026-01-01','2026-01-31',15.59],['SUBSIDIO_PCT','2026-02-01','2026-12-31',15.02],['SUBSIDIO_TOPE','2026-01-01','2026-12-31',11492.66],
    ['CEAV','2026-01-01','2026-12-31',[[1,3.150],[1.5,3.68],[2.0,4.85],[2.5,5.56],[3.0,6.03],[3.5,6.36],[4.0,6.61],[99,7.51]]],
    ['SEGURO_DANOS','2026-01-01','2026-12-31',15],['ISN','2026-01-01','2026-12-31',3.0]
  ].map(([clave,desde,hasta,valor,fuente])=>({clave,desde,hasta,valor,fuente}));
  const NOMBRES={SM_GENERAL:'Salario mínimo general',SM_FRONTERA:'Salario mínimo de la zona fronteriza',UMA:'UMA diaria',UMI:'UMI de INFONAVIT',ISR_MENSUAL:'Tarifa mensual de ISR',ISR_ANUAL:'Tarifa anual de ISR',
    SUBSIDIO_PCT:'Porcentaje del subsidio al empleo',SUBSIDIO_TOPE:'Ingreso máximo mensual para el subsidio al empleo',CEAV:'Cuota patronal de cesantía y vejez',SEGURO_DANOS:'Seguro de daños INFONAVIT',ISN:'Impuesto sobre nóminas'};
  if(fecha instanceof Date)fecha=[fecha.getFullYear(),fecha.getMonth()+1,fecha.getDate()].map(n=>String(n).padStart(2,'0')).join('-');
  const dia=String(fecha||(typeof today==='function'?today():new Date().toISOString())).slice(0,10),filas=FISC.valores||FISC.base,faltan=[],dmy=f=>f.split('-').reverse().join('/');
  // Los motores ordinarios siempre han usado en enero de 2026 los valores de febrero; se conserva para no alterar lo ya emitido.
  const motor=dia<'2026-02-01'&&!exacto?'2026-02-01':dia;
  const buscar=(clave,d)=>{
    const xs=filas.filter(v=>v.clave===clave),v=xs.find(v=>v.desde<=d&&d<=v.hasta);if(v)return v.valor;
    const previo=xs.filter(v=>v.hasta<d).sort((a,b)=>a.hasta<b.hasta?-1:1).at(-1);
    if(exacto||!xs.length)throw Error(`Falta capturar «${NOMBRES[clave]}» para el ${dmy(d)}.${previo?` El último valor registrado terminó el ${dmy(previo.hasta)}.`:''} El administrador lo captura en Sistema → Valores fiscales.`);
    if(!faltan.includes(clave))faltan.push(clave);
    return (previo||xs.slice().sort((a,b)=>a.desde<b.desde?-1:1)[0]).valor;
  };
  const out={anio:Number(dia.slice(0,4)),fecha:dia,provisional:faltan},de=(k,f)=>Object.defineProperty(out,k,{enumerable:true,get:f});
  de('sm',()=>buscar('SM_GENERAL',dia));de('sm_frontera',()=>buscar('SM_FRONTERA',dia));de('uma',()=>buscar('UMA',motor));de('umi',()=>buscar('UMI',dia));
  de('isn',()=>buscar('ISN',dia));de('seg',()=>buscar('SEGURO_DANOS',dia));de('ceav',()=>buscar('CEAV',dia));de('tarifa',()=>buscar('ISR_MENSUAL',dia));de('tarifa_anual',()=>buscar('ISR_ANUAL',dia));
  de('subsidio_pct',()=>buscar('SUBSIDIO_PCT',motor));de('subsidio_tope_mensual',()=>buscar('SUBSIDIO_TOPE',dia));
  // Subsidio del mes: UMA mensual (diaria × 30.4, a centavos) por el porcentaje vigente en la fecha real.
  de('subsidio_mensual',()=>redondearCentavos(redondearCentavos(buscar('UMA',dia)*30.4)*buscar('SUBSIDIO_PCT',dia)/100));
  FISC.nombres=NOMBRES;
  return out;
}
function esTarifaIsr(clave){return clave==='ISR_MENSUAL'||clave==='ISR_ANUAL';}
function valoresFiscalesDe(clave){if(!FISC.base)FISC();return (FISC.valores||FISC.base).filter(v=>v.clave===clave);}
function vigenciaFiscal(clave,fecha){return valoresFiscalesDe(clave).find(v=>v.desde<=fecha&&fecha<=v.hasta)||null;} // null: falta capturarlo
/* Valores de los que depende el neto, y último día de sus vigencias anteriores (trece meses): con ellos se reconoce un neto que se
   calculó antes de un cambio de valores y no es un sueldo pactado. */
function clavesDelNeto(){return ['ISR_MENSUAL','UMA','SUBSIDIO_PCT','SUBSIDIO_TOPE'];}
function vigenciasAnterioresNeto(d){return [...new Set(clavesDelNeto().flatMap(k=>valoresFiscalesDe(k)).map(v=>v.hasta).filter(h=>h<d&&h>=retSumarDias(d,-400)))];}
/* Último día de todas las vigencias que ya terminaron: el neto de una ficha puede llevar años sin cambiar. */
function vigenciasVencidasNeto(d){return [...new Set(clavesDelNeto().flatMap(k=>valoresFiscalesDe(k)).map(v=>v.hasta).filter(h=>h<d))].sort().reverse();}
/* Hace la cuenta como si ese valor aún no se hubiera capturado, con el anterior. Si no hay uno anterior no aplica. */
function sinValorFiscal(clave,fecha,cuenta){
  const filas=valoresFiscalesDe(clave),v=filas.find(x=>x.desde<=fecha&&fecha<=x.hasta),antes=FISC.valores;
  if(!v||!filas.some(x=>x.hasta<v.desde))return false;
  FISC.valores=(antes||FISC.base).filter(x=>x!==v);
  try{return cuenta();}finally{FISC.valores=antes;}
}
async function cargarValoresFiscales(intentos=1){
  const yo=cargarValoresFiscales;
  for(let i=1;;i++){
    const n=yo.enviada=(yo.enviada||0)+1;let data=null;yo.negado=false;
    try{const r=await sb.rpc('control_valores_fiscales',{p_accion:'CONSULTAR',p:{}});if(!r.error)data=r.data;yo.negado=r.error?.code==='42501';}catch(e){}
    if(Array.isArray(data?.valores)&&data.valores.length){
      if(n<(yo.aplicada||0))return data; // salió antes que otra ya aplicada: no pisa los valores más recientes
      yo.aplicada=n;FISC.valores=data.valores.map(v=>esTarifaIsr(v.clave)?{...v,valor:v.valor.map(t=>[Number(t[0]),t[1]==null?1e12:Number(t[1]),Number(t[2]),Number(t[3])])}:v);
      return data;
    }
    if(yo.negado||i>=intentos)return null; // sin permiso no se insiste; se conservan los últimos leídos o el respaldo
    await new Promise(r=>setTimeout(r,i*600));
  }
}
/* Antes de calcular una nómina se leen de nuevo: se pudieron capturar en otra sesión con esta pestaña abierta, y el respaldo
   no trae los del año siguiente. Si no se pueden leer no se calcula, para no pagar con los del año anterior sin saberlo. */
async function valoresFiscalesFrescos(){
  if(!await cargarValoresFiscales(3))throw Object.assign(Error('No se pudieron leer los valores fiscales vigentes (salario mínimo, UMA, subsidio e ISR). '+(cargarValoresFiscales.negado?
    'Tu sesión terminó o tu cuenta no tiene permiso: vuelve a entrar y, si sigue igual, avisa al administrador.':'Revisa la conexión y vuelve a abrir esta ventana.')),{fiscal:true});
}
/* Huecos de vigencia entre dos fechas: qué valor falta, desde cuándo y cuál fue el último. */
function valoresFiscalesFaltantes(desde,hasta){
  const out=[],sig=f=>{const d=new Date(f+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+1);return d.toISOString().slice(0,10);};FISC();
  for(const clave of Object.keys(FISC.nombres)){
    const xs=valoresFiscalesDe(clave).slice().sort((a,b)=>a.desde<b.desde?-1:1);let d=desde,ultimo=null;
    for(const v of xs){if(v.desde<=d&&v.hasta>=d){d=sig(v.hasta);}if(v.hasta<d)ultimo=v;}
    if(d<=hasta){const siguiente=xs.find(v=>v.desde>d);out.push({clave,nombre:FISC.nombres[clave],desde:ultimo?sig(ultimo.hasta):d,hasta:siguiente?siguiente.desde:null,ultimo});}
  }
  return out;
}
function redondearCentavos(v){return Math.round((Number(v)||0)*100+Number.EPSILON)/100;}
function catalogoPuestos(){
  return (puestoDatosCentral()?.catalogo||[]).filter(p=>p.activo).sort((a,b)=>a.clave-b.clave).map(p=>p.descripcion);
}
/* --- ISR 2026 (Anexo 8 RMF, DOF 28/12/2025): respaldo de la tarifa vigente; los cálculos la leen con FISC(fecha).tarifa --- */
const ISR_M=[[0.01,844.59,0,1.92],[844.60,7168.51,16.22,6.40],[7168.52,12598.02,420.95,10.88],[12598.03,14644.64,1011.68,16.00],[14644.65,17533.64,1339.14,17.92],[17533.65,35362.83,1856.84,21.36],[35362.84,55736.68,5665.16,23.52],[55736.69,106410.50,10457.09,30.00],[106410.51,141880.66,25659.23,32.00],[141880.67,425641.99,37009.69,34.00],[425642.00,1e12,133488.54,35.00]];
/* Tarifa del ejercicio 2026 (mismo anexo): ajuste anual de la segunda quincena de diciembre; se lee con FISC(fecha).tarifa_anual. */
const ISR_A=[[0.01,10135.11,0,1.92],[10135.12,86022.11,194.59,6.40],[86022.12,151176.19,5051.37,10.88],[151176.20,175735.66,12140.13,16.00],[175735.67,210403.69,16069.64,17.92],[210403.70,424353.97,22282.14,21.36],[424353.98,668840.14,67981.92,23.52],[668840.15,1276925.98,125485.07,30.00],[1276925.99,1702567.97,307910.81,32.00],[1702567.98,5107703.92,444116.23,34.00],[5107703.93,1e12,1601862.46,35.00]];
function isrTarifa(base,factor,raw,fecha){ // factor 1=mensual, 7*12/365=semanal
  // raw=true devuelve el ISR SIN redondear (para que el NETO del finiquito se
  // redondee una sola vez al final, como NOI). Por defecto (nómina semanal)
  // redondea a 2 decimales, EXACTAMENTE como antes — no afecta el motor.
  if(base<=0)return 0;
  // El tramo es el último cuyo límite inferior ya se alcanzó. Comparar también el límite superior dejaba huecos: al
  // proporcionar la tarifa mensual a 7 días, un ingreso de $1,649.74 o $4,035.14 caía entre dos tramos y salía sin ISR.
  let tramo=null;
  for(const t of FISC(fecha).tarifa)if(base>=t[0]*factor)tramo=t;
  if(!tramo)return 0;
  const [li,,cf,pc]=tramo,v=cf*factor+(base-li*factor)*pc/100;
  return raw?v:Math.round(v*100)/100;
}
/* La tarifa mensual se proporciona a los días del periodo: 365/12 = 30.4167
   días al mes, así que el factor es dias×12/365 (7 → semanal, 15 → quincenal).
   Es la misma proporción con la que el SAT publica las tablas del Anexo 8. */
const F_SEM=7*12/365;
function factorISR(dias){return (Math.max(1,Number(dias)||7))*12/365;}
function isrPeriodo(b,dias,raw,fecha){return isrTarifa(b,factorISR(dias),raw,fecha);}
function isrSemanal(b){return isrTarifa(b,F_SEM);}
function isrMensual(b,raw,fecha){return isrTarifa(b,1,raw,fecha);}
/* --- INFONAVIT con seguro de daños ($15/bimestre, portal INFONAVIT) --- */
function diasBimestreActual(d=new Date()){
  if(!(d instanceof Date))d=new Date(String(d).slice(0,10)+'T12:00:00');
  const m=d.getMonth(); const b0=m-(m%2);
  return new Date(d.getFullYear(),b0+2,0).getDate()+new Date(d.getFullYear(),b0+1,0).getDate();
}
function fechaFinSemanaISO(semStr,anio=FISC().anio){
  const sem=Math.max(1,Math.min(53,parseInt(String(semStr||'').replace(/\D/g,''))||isoWeek()));
  const jan4=new Date(Date.UTC(Number(anio)||new Date().getFullYear(),0,4));
  const domingo=new Date(jan4);
  domingo.setUTCDate(jan4.getUTCDate()-((jan4.getUTCDay()||7)-1)+(sem-1)*7+6);
  return new Date(domingo.getUTCFullYear(),domingo.getUTCMonth(),domingo.getUTCDate(),12);
}
/* Fórmula SUA: (cuota bimestral + seguro de daños) ÷ días del bimestre ×
   días del periodo. Con 7 da la cuota semanal de obra; con 15, la quincenal
   de oficina. Antes el 7 estaba clavado y a los quincenales se les retenía
   media cuota. */
function cuotaPeriodoInfonavit(mensual,dias,fecha){
  const f=FISC(fecha);
  const dp=Math.max(0,Number(dias)||0), db=diasBimestreActual(fecha||new Date());
  return redondearCentavos(((Number(mensual)||0)*2+f.seg)/db*dp);
}
function cuotaSemanalInfonavit(mensual,fecha){return cuotaPeriodoInfonavit(mensual,7,fecha);}
function retencionInfonavitDesdeAviso(d,w,dias,fecha){
  if(d?.infonavit_avisos_historial?.length)d=infonavitCreditoAFecha(d,fecha||new Date());
  const factor=Number(d&&d.factor), dp=Math.max(0,Number(dias)||0);
  if(!(factor>0)||!(dp>0))return null;
  const f=FISC(fecha), db=diasBimestreActual(fecha||new Date());
  const mod=String(d.modalidad||'CUOTA_FIJA').toUpperCase();
  const seguro=f.seg/db*dp;
  if(mod==='PORCENTAJE'){
    const sdi=Number(w&&(w.sdi||w.sd))||0;
    return sdi>0?redondearCentavos(sdi*factor/100*dp+seguro):null;
  }
  const mensual=mod==='VSM_UMI'?factor*f.umi:factor;
  return redondearCentavos(mensual*2/db*dp+seguro);
}
/* --- CUOTAS IMSS/ISN (LSS arts. 25,71,106,107,147,168,211; CEAV 2026 4o ajuste) ---
   v36: el módulo "Costo patronal · simulador" se eliminó del sistema por
   petición del usuario. Esta función se conserva porque es la calculadora de
   cuotas IMSS del proyecto (parte del motor fiscal, calibrada contra la EBA),
   NO parte del simulador: se deja disponible para cálculos futuros. */
function cuotasSemana(w,prima,diasCot,diasPeriodo){
  if(periodoPago(w)!=='SEMANAL')throw Error('Las cuotas semanales requieren un trabajador semanal.');
  const f=FISC(); const sbc=Math.min(Number(w.sdi)||Number(w.sd)||0, 25*f.uma);
  const dp=Math.max(1,Number(diasPeriodo)||7);
  if(dp>7)throw Error('Las cuotas semanales no pueden cubrir más de siete días.');
  const d=(diasCot==null?dp:Math.max(0,diasCot)); const B=sbc*d; // REGLA IMSS: con ausentismo se cotizan dias−faltas (LSS art. 31)
  const enUMA=sbc/f.uma;
  let ceav=f.ceav[f.ceav.length-1][1];
  if(Math.abs(sbc-f.sm)<0.01)ceav=f.ceav[0][1];
  else for(const [lim,t] of f.ceav.slice(1)){if(enUMA<=lim){ceav=t;break;}}
  const pat={
    eym_fija:f.uma*dp*0.2040, // la cuota fija EyM se paga todos los días del periodo aunque haya ausentismo (LSS 31-I)
    eym_exc:Math.max(0,sbc-3*f.uma)*d*0.0110,
    dinero:B*0.0070, gmp:B*0.0105, iyv:B*0.0175, guarderias:B*0.0100,
    retiro:B*0.02, ceav:B*ceav/100, rt:B*(prima||0)/100, infonavit:B*0.05
  };
  const obr={eym_exc:Math.max(0,sbc-3*f.uma)*d*0.0040, dinero:B*0.0025, gmp:B*0.00375, iyv:B*0.00625, ceav:B*0.01125};
  const r2=o=>Object.values(o).reduce((s,x)=>s+x,0);
  const bruto=(Number(w.sd)||0)*7;
  return {sbc,ceavPct:ceav,pat,obr,totPat:r2(pat),totObr:r2(obr),isn:bruto*f.isn/100,isr:isrPeriodo(bruto,dp),bruto,dias:dp};
}
/* ---------- Sistema → Valores fiscales (sólo administrador) ----------
   Muestra lo vigente, avisa lo que falta y captura las vigencias siguientes con fuente oficial, vista previa y confirmación.
   El servidor vuelve a validar todo y guarda quién capturó; lo registrado no se edita: se anula con motivo y se captura de nuevo. */
let VF=null;
function vfDia(f,n,anios=0){const d=new Date(f+'T12:00:00Z');d.setUTCFullYear(d.getUTCFullYear()+anios);d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function vfTexto(clave,v){
  if(esTarifaIsr(clave))return `Tabla de ${v.length} renglones (${v[0][3]}% a ${v.at(-1)[3]}%)`;
  if(clave==='CEAV')return `Tabla de ${v.length} renglones (${v[0][1]}% a ${v.at(-1)[1]}%)`;
  return ['SUBSIDIO_PCT','ISN'].includes(clave)?v+'%':'$'+money(v);
}
function vfTablaIsr(v){return ctrlTabla(['Límite inferior','Límite superior','Cuota fija','% sobre el excedente'],v.map(t=>`<tr><td>$${money(t[0])}</td><td>${t[1]==null||t[1]>1e11?'En adelante':'$'+money(t[1])}</td><td>$${money(t[2])}</td><td>${t[3]}%</td></tr>`));}
function vfRangoCeav(v,i){return i===0?'Salario mínimo':i===v.length-1?`Más de ${v[i-1][0]} UMA`:`Hasta ${v[i][0]} UMA`;}
async function openValoresFiscales(){
  modal(`<div class="m-head"><h2>🧮 Valores fiscales</h2><button class="x" onclick="closeModal()">×</button></div>
    <div class="m-body" id="vf-cuerpo"><div class="empty"><span class="spin"></span> Consultando valores…</div></div>
    <div class="m-foot"><button class="btn" onclick="closeModal()">Cerrar</button><button class="btn dark" id="vf-capturar" onclick="vfCapturar()" hidden>Capturar siguientes valores</button></div>`,'lg');
  const data=await cargarValoresFiscales();if(!$('vf-cuerpo'))return;
  if(!data){$('vf-cuerpo').innerHTML='<div class="empty">No se pudieron leer los valores fiscales del servidor. Revisa la conexión y vuelve a abrir la pantalla.</div>';return;}
  VF=data;vfPintar();
}
function vfPintar(){
  const hoy=today(),faltan=valoresFiscalesFaltantes(hoy,vfDia(hoy,61)),yaFaltan=faltan.filter(v=>v.desde<=hoy),v=FISC(hoy);
  const filas=Object.keys(FISC.nombres).map(k=>{
    const a=vigenciaFiscal(k,hoy),sig=valoresFiscalesDe(k).filter(x=>x.desde>hoy).sort((x,y)=>x.desde<y.desde?-1:1)[0],f=faltan.find(x=>x.clave===k);
    return `<tr><td><b>${esc(FISC.nombres[k])}</b></td><td>${a?vfTexto(k,a.valor):'<span style="color:var(--red)">Sin capturar</span>'}</td><td>${a?fmtD(a.desde)+' al '+fmtD(a.hasta):''}</td><td style="white-space:normal;min-width:150px">${a?esc(a.fuente):''}</td>
      <td>${sig?vfTexto(k,sig.valor)+' desde '+fmtD(sig.desde):f?`<span style="color:var(--amber)">Falta desde el ${fmtD(f.desde)}</span>`:'Aún no toca'}</td></tr>`;});
  const lista=xs=>xs.map(x=>`<li>${esc(x.nombre)}: desde el ${fmtD(x.desde)}</li>`).join('');
  $('vf-cuerpo').innerHTML=`<p class="fhint">Una sola tabla para pantallas y servidor. Cada cálculo toma el valor de su propia fecha: capturar el año siguiente no cambia nada de lo ya calculado.</p>
    ${faltan.length?`<div style="background:${yaFaltan.length?'var(--red-bg)':'var(--amber-bg)'};border-radius:10px;padding:12px 14px;margin-top:10px"><b>${yaFaltan.length?'Hay valores vencidos sin sustituir':'Faltan valores por capturar'}</b><ul style="margin:6px 0 6px 18px">${lista(faltan)}</ul>
      <div class="fhint">Mientras falten: la nómina semanal y quincenal ordinaria se estima con el último valor registrado; bajas y finiquitos, aguinaldo, horas extra y el ISR de la segunda quincena se detienen con un aviso. Usa siempre la publicación oficial.</div></div>`
      :'<div style="background:var(--green-bg);border-radius:10px;padding:12px 14px;margin-top:10px">Los valores de los próximos dos meses están completos.</div>'}
    <div class="sect">Vigentes al ${fmtD(hoy)}</div>${ctrlTabla(['Valor','Importe','Vigencia','Fuente','Siguiente'],filas)}
    <details style="margin-top:12px"><summary>Tarifas de ISR y cuota de cesantía y vejez vigentes</summary><b>Tarifa mensual</b>${vfTablaIsr(v.tarifa)}<b>Tarifa anual</b>${vfTablaIsr(v.tarifa_anual)}${ctrlTabla(['Salario base','Cuota patronal'],v.ceav.map((t,i)=>`<tr><td>${vfRangoCeav(v.ceav,i)}</td><td>${t[1]}%</td></tr>`))}
      <p class="fhint">La tarifa semanal y quincenal se obtiene de la mensual por los días del periodo, como la publica el SAT. La anual sólo se usa en el ajuste de la segunda quincena de diciembre.</p></details>
    <details style="margin-top:10px"><summary>Todas las vigencias registradas</summary>${ctrlTabla(['Valor','Importe','Vigencia','Fuente','Capturó',''],VF.valores.map(x=>`<tr><td>${esc(FISC.nombres[x.clave]||'')}</td><td>${vfTexto(x.clave,x.valor)}</td><td>${fmtD(x.desde)} al ${fmtD(x.hasta)}</td><td style="white-space:normal;min-width:150px">${esc(x.fuente)}</td><td>${esc(x.capturado_por||'Carga inicial')}</td>
      <td>${VF.administrador&&!x.protegido?`<button class="btn" onclick="vfAnular(${Number(x.id)})">Anular</button>`:x.protegido?'<span class="fhint">Ya usado en nóminas</span>':''}</td></tr>`))}</details>
    ${VF.administrador?`<details style="margin-top:10px"><summary>Historial de capturas</summary>${ctrlTabla(['Fecha','Acción','Valor','Detalle','Usuario'],(VF.historial||[]).map(h=>`<tr><td>${fmtD(h.created_at)}</td><td>${{CAPTURAR:'Captura',ANULAR:'Anulación',CAMBIAR_FECHA:'Cambio de fecha'}[h.accion]||esc(h.accion)}</td><td>${esc(FISC.nombres[h.clave]||'Contratos PLATINUM')}</td>
      <td>${h.accion==='CAMBIAR_FECHA'?`${fmtD(h.detalle?.anterior)||'sin fecha'} → ${fmtD(h.detalle?.nueva)}`:`${fmtD(h.detalle?.desde)} al ${fmtD(h.detalle?.hasta)}${h.detalle?.motivo?' · '+esc(h.detalle.motivo):''}`}</td><td>${esc(h.actor_email||'')}</td></tr>`),'Sin capturas todavía')}</details>`:''}`;
  $('vf-capturar').hidden=!VF.administrador;
}
function vfCapturar(){
  const claves=Object.keys(FISC.nombres),ultimo=k=>valoresFiscalesDe(k).slice().sort((a,b)=>a.hasta<b.hasta?-1:1).at(-1);VF.captura={};
  const simple=k=>`<div><label>Valor nuevo ${['SUBSIDIO_PCT','ISN'].includes(k)?'(%)':'($)'}</label><input type="number" min="0.0001" step="0.0001" id="vf-${k}-valor"></div>`;
  const tabla=(k,a)=>esTarifaIsr(k)
    ?ctrlTabla(['Límite inferior','Cuota fija','% sobre el excedente'],a.valor.map((t,i)=>`<tr>${[0,2,3].map(j=>`<td><input type="number" step="0.01" min="0" aria-label="Renglón ${i+1}, ${['límite inferior','','cuota fija','porcentaje'][j]}" id="vf-${k}-${i}-${j}"></td>`).join('')}</tr>`))+'<p class="fhint">El límite superior de cada renglón se completa solo: es un centavo menos que el límite inferior siguiente.</p>'
    :ctrlTabla(['Salario base','Cuota patronal (%)'],a.valor.map((t,i)=>`<tr><td>${vfRangoCeav(a.valor,i)}</td><td><input type="number" step="0.001" min="0" aria-label="${vfRangoCeav(a.valor,i)}" id="vf-${k}-${i}-1"></td></tr>`));
  $('vf-cuerpo').innerHTML=`<div id="vf-form"><p class="fhint">Captura sólo lo que ya se publicó oficialmente; lo que dejes vacío no se guarda y puedes volver por ello después. No uses proyecciones ni valores no oficiales.</p>
    ${claves.map(k=>{const a=ultimo(k),desde=vfDia(a.hasta,1),hasta=k==='UMA'?vfDia(desde,-1,1):desde.slice(0,4)+'-12-31',t=esTarifaIsr(k)||k==='CEAV';
      return `<section style="border:1px solid var(--border);border-radius:10px;padding:12px 14px;margin-top:12px"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b>${esc(FISC.nombres[k])}</b><span class="fhint" style="margin:0">Último: ${vfTexto(k,a.valor)} · ${fmtD(a.desde)} al ${fmtD(a.hasta)}</span><button class="btn" style="margin-left:auto" onclick="vfIgual('${k}')">Se publicó sin cambio</button></div>
        ${t?`<details id="vf-${k}-tabla" style="margin-top:8px"><summary>Capturar la tabla</summary>${tabla(k,a)}</details>`:''}
        <div class="grid" style="margin-top:8px">${t?'':simple(k)}<div><label>Vigente desde</label><input type="date" id="vf-${k}-desde" value="${desde}"></div><div><label>Hasta</label><input type="date" id="vf-${k}-hasta" value="${hasta}"></div>
        <div><label>Fecha de publicación</label><input type="date" id="vf-${k}-publicacion" max="${today()}"></div><div ${t?'':'class="c4"'}><label>Fuente oficial</label><input id="vf-${k}-fuente" maxlength="200" placeholder="Ej. Diario Oficial de la Federación y su fecha"></div></div>
        ${k==='SUBSIDIO_PCT'?'<p class="fhint">Si enero lleva un porcentaje distinto, captura primero enero (hasta el 31/01) y después el resto del año.</p>':''}</section>`;}).join('')}
    <p id="vf-error" class="fhint bad" role="alert"></p></div><div id="vf-previa" hidden></div>`;
  $('vf-cuerpo').scrollTop=0;vfPie(`<button class="btn" onclick="openValoresFiscales()">Volver</button><button class="btn dark" onclick="vfPrevia()">Ver vista previa</button>`);
}
function vfPie(html){const p=$('vf-cuerpo').parentElement.querySelector('.m-foot');p.innerHTML=html;}
function vfIgual(k){
  const v=valoresFiscalesDe(k).slice().sort((a,b)=>a.hasta<b.hasta?-1:1).at(-1).valor;
  if(esTarifaIsr(k))v.forEach((t,i)=>[0,2,3].forEach(j=>$(`vf-${k}-${i}-${j}`).value=t[j]));
  else if(k==='CEAV')v.forEach((t,i)=>$(`vf-${k}-${i}-1`).value=t[1]);
  else $(`vf-${k}-valor`).value=v;
  if($(`vf-${k}-tabla`))$(`vf-${k}-tabla`).open=true;
  $(`vf-${k}-fuente`).focus();
}
function vfLeer(){
  const out=[],numero=(x,n)=>{const v=Number(x);if(String(x).trim()===''||!Number.isFinite(v)||v<0)throw Error(n);return v;};
  for(const k of Object.keys(FISC.nombres)){
    const n=FISC.nombres[k],g=c=>String($(`vf-${k}-${c}`)?.value??'').trim(),a=valoresFiscalesDe(k).slice().sort((x,y)=>x.hasta<y.hasta?-1:1).at(-1);let valor;
    if(esTarifaIsr(k)||k==='CEAV'){
      const cols=k==='CEAV'?[1]:[0,2,3],celdas=a.valor.flatMap((t,i)=>cols.map(j=>g(i+'-'+j)));if(celdas.every(x=>x===''))continue;
      const malo=i=>`${n}: completa el renglón ${i+1}`;
      valor=k==='CEAV'?a.valor.map((t,i)=>[t[0],numero(g(i+'-1'),malo(i))]):a.valor.map((t,i)=>[numero(g(i+'-0'),malo(i)),null,numero(g(i+'-2'),malo(i)),numero(g(i+'-3'),malo(i))]);
      if(esTarifaIsr(k))valor.forEach((t,i)=>{if(i<valor.length-1)t[1]=redondearCentavos(valor[i+1][0]-.01);});
    }else{if(g('valor')==='')continue;valor=numero(g('valor'),`${n}: revisa el importe`);if(!valor)throw Error(`${n}: el valor debe ser mayor que cero`);}
    const desde=g('desde'),hasta=g('hasta'),fuente=g('fuente'),fecha_publicacion=g('publicacion');
    if(!desde||!hasta||hasta<desde)throw Error(`${n}: revisa las fechas de vigencia`);
    if(fuente.length<8)throw Error(`${n}: escribe la fuente oficial (por ejemplo, el Diario Oficial y su fecha)`);
    if(!fecha_publicacion||fecha_publicacion>today())throw Error(`${n}: indica la fecha en que se publicó; no puede ser futura`);
    out.push({clave:k,desde,hasta,valor,fuente,fecha_publicacion,anterior:a.valor});
  }
  if(!out.length)throw Error('Captura al menos un valor.');
  return out;
}
function vfPrevia(){
  let xs;try{xs=vfLeer();$('vf-error').textContent='';}catch(e){$('vf-error').textContent=e.message;toast(e.message,'err');return;}
  VF.captura=xs;const tabla=k=>esTarifaIsr(k)||k==='CEAV';
  const filas=xs.map(x=>{
    const t=tabla(x.clave),n=t?x.valor.filter((r,i)=>r.some((c,j)=>j!==(x.clave==='CEAV'?0:1)&&c!==x.anterior[i]?.[j])).length:0,pct=t?null:(x.valor/x.anterior-1)*100;
    const raro=!t&&(pct<0||pct>30);
    return `<tr><td><b>${esc(FISC.nombres[x.clave])}</b></td><td>${vfTexto(x.clave,x.anterior)}</td><td><b>${vfTexto(x.clave,x.valor)}</b></td><td>${t?(n?`${n} renglón(es) cambian`:'Sin cambio'):`<span ${raro?'style="color:var(--red)"':''}>${pct>0?'+':''}${pct.toFixed(2)}%${raro?' · revisa la cifra':''}</span>`}</td><td>${fmtD(x.desde)} al ${fmtD(x.hasta)}</td><td>${esc(x.fuente)} · publicado ${fmtD(x.fecha_publicacion)}</td></tr>`;});
  const sm=xs.find(x=>x.clave==='SM_GENERAL'),cargado=typeof OBRA_CARGA_COMPLETA!=='undefined'&&OBRA_CARGA_COMPLETA,bajo=sm&&cargado?WORKERS.filter(w=>w.estatus==='ACTIVO'&&Number(w.sd)>0&&Number(w.sd)<sm.valor).length:0,isr=xs.filter(x=>esTarifaIsr(x.clave));
  $('vf-previa').innerHTML=`<div class="sect">Vista previa · todavía no se guarda nada</div>${ctrlTabla(['Valor','Último','Nuevo','Cambio','Vigencia','Fuente'],filas)}
    ${isr.map(x=>`<details style="margin-top:10px"><summary>${esc(FISC.nombres[x.clave])} capturada</summary>${vfTablaIsr(x.valor)}</details>`).join('')}
    ${sm?`<p class="fhint" style="margin-top:10px">${cargado?`En ${esc(OBRA?.nombre||'el centro abierto')}, ${bajo} trabajador(es) activo(s) tienen un salario diario menor al nuevo mínimo. `:''}Guardar aquí no cambia el sueldo de nadie: desde esa fecha, quien quede por debajo aparece en Alertas de su centro para actualizar su ficha.</p>`:''}
    <p class="fhint">Se aplicará sólo a cálculos con fecha dentro de cada vigencia. Queda registrado con tu usuario y no se puede editar; si hay un error se anula con motivo.</p>`;
  $('vf-form').hidden=true;$('vf-previa').hidden=false;$('vf-cuerpo').scrollTop=0;
  vfPie(`<button class="btn" onclick="vfCorregir()">Corregir</button><button class="btn dark" id="vf-guardar" onclick="vfGuardar()">Guardar ${xs.length} valor(es)</button>`);
}
function vfCorregir(){$('vf-form').hidden=false;$('vf-previa').hidden=true;vfPie(`<button class="btn" onclick="openValoresFiscales()">Volver</button><button class="btn dark" onclick="vfPrevia()">Ver vista previa</button>`);}
async function vfGuardar(){
  const xs=VF?.captura;if(!Array.isArray(xs)||!xs.length)return;
  if(!confirm(`¿Guardar ${xs.length} valor(es) fiscales? Confirma que los cotejaste con la publicación oficial.`))return;
  $('vf-guardar').disabled=true;
  try{
    const {error}=await sb.rpc('control_valores_fiscales',{p_accion:'GUARDAR',p:{confirmar:true,valores:xs.map(({anterior,...x})=>x)}});if(error)throw error;
    toast('Valores fiscales guardados.','ok');await openValoresFiscales();if(typeof updateAlertas==='function'&&OBRA)updateAlertas();
  }catch(e){toast(e.message,'err');if($('vf-guardar'))$('vf-guardar').disabled=false;}
}
async function vfAnular(id){
  const x=VF?.valores.find(v=>Number(v.id)===Number(id));if(!x)return;
  const motivo=prompt(`Anular «${FISC.nombres[x.clave]}» del ${fmtD(x.desde)} al ${fmtD(x.hasta)}. Los cálculos de esas fechas se detendrán hasta capturarlo de nuevo.\n\nEscribe el motivo (al menos 10 letras):`);
  if(motivo==null)return;
  try{const {error}=await sb.rpc('control_valores_fiscales',{p_accion:'ANULAR',p:{confirmar:true,id:Number(id),motivo}});if(error)throw error;toast('Valor anulado.','ok');await openValoresFiscales();}
  catch(e){toast(e.message,'err');}
}
