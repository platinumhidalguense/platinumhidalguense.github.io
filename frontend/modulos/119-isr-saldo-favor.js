/* Saldo a favor del ajuste anual de ISR semanal (LISR art. 97), 2026-12-29.
   A quien se le retuvo de más en el año no se le paga la diferencia: se descuenta del ISR de sus nóminas semanales del año siguiente hasta
   agotarla, en orden de pago. El saldo es el de la fotografía de la última nómina del año (o, mientras no la haya, el del archivo de NOI). Al generar
   una nómina se aparta lo que compensa; al preparar su fotografía, ella es el registro. */
async function isrSLeer(obra_id,ejercicio){
  const {data,error}=await sb.rpc('control_isr_saldo_favor',{p_accion:'LEER',p_datos:{obra_id,ejercicio}});
  if(error||!Array.isArray(data?.filas))throw Error('No se pudo comprobar el saldo a favor de ISR: '+(error?.message||'respuesta incompleta'));
  return data;
}
/* En pantalla: los del último ajuste anual y, mientras ése no deje ninguno, los del anterior que aún se estén compensando. */
async function isrSLeerPantalla(obra_id,ejercicio){
  const d=await isrSLeer(obra_id,ejercicio);return d.filas.length||ejercicio<=2026?d:isrSLeer(obra_id,ejercicio-1);
}
/* Periodo semanal de una persona si se paga en un año en el que ya puede haber saldo por compensar. */
function isrSPeriodo(w,sem){
  if(periodoPago(w)==='QUINCENAL')return null;
  let c=null;try{c=calendarioNominaDe(w,sem);}catch(e){return null;}
  return c?.fecha_pago>='2027-01-01'?c:null;
}
/* Lo que ya tiene esta misma nómina: es lo que se vuelve a calcular. Con fotografía manda su número, aunque sus días hayan cambiado. */
function isrSPropia(s,c,sem){
  const n=parseInt(String(sem||'').replace(/\D/g,'')),mia=x=>x.fija?x.semana===n:x.desde<=c.hasta&&x.hasta>=c.desde;
  return s.compensado.find(x=>x.propia&&x.fija&&mia(x))||s.compensado.find(x=>x.propia&&mia(x));
}
/* Cuenta lo de las nóminas que terminan antes y lo que ya tiene fotografía o ya se pagó; lo demás sólo está apartado y cede, igual que otra
   captura de esta misma nómina (la persona cambió de centro o cambiaron los días).
   Una nómina con fotografía o ya pagada conserva lo que compensó mientras su ISR no cambie: lo que sobre pasa a la siguiente. La que se pagó
   antes de guardar el ajuste anual no compensó nada. conFoto: su archivo no compensa más que lo que trae la fotografía. */
function isrSAplicarFila(f,s,c,sem,conFoto=false){
  const r=redondearCentavos,suya=isrSPropia(s,c,sem),otras=r(s.compensado.filter(x=>x!==suya&&(x.fija||(x.hasta<c.desde||x.pagada)&&!(x.desde<=c.hasta&&x.hasta>=c.desde&&(x.propia||x.desde===c.desde)))).reduce((n,x)=>n+x.importe,0)),libre=r(Math.max(0,s.saldo-otras));
  if(!(libre>0)&&!suya)return f;
  // Esos días ya se los pagó, con su compensación, el centro del que se fue después.
  if(!suya&&s.compensado.some(x=>x.quedo&&!x.propia&&x.desde<=c.hasta&&x.hasta>=c.desde))return f;
  const tarde=!suya&&!!s.guardado&&c.fecha_pago<s.guardado;
  const b=isrABase(f.w,c,sueldoDelPeriodo(f.w,sem),r(f.sueldo-f.incidencias)),conserva=!!suya&&(suya.fija||suya.pagada)&&r(suya.isr_normal)===b.isr_ordinario,toca=conserva?suya.importe:tarde?0:r(Math.min(b.isr_ordinario,libre)),importe=conFoto?r(Math.min(b.isr_ordinario,suya?.fija?suya.importe:0)):toca,sueldo=r(f.sueldo+importe);
  const dato={ejercicio:Number(c.fecha_pago.slice(0,4))-1,desde:c.desde,hasta:c.hasta,fecha_pago:c.fecha_pago,saldo:s.saldo,origen:s.origen,otras_nominas:otras,isr_normal:b.isr_ordinario,importe,apartado:suya?.importe||0,restante:r(Math.max(0,libre-importe)),sueldo_sin_compensar:f.sueldo,neto_sin_compensar:f.neto,...(tarde?{pagada_antes:true}:{}),...(conFoto&&toca!==importe?{con_datos_de_hoy:toca}:{})};
  if(!importe)return {...f,isr_compensacion:dato};
  return proyRepartirRetenciones({...f,sueldo,costo:r(Math.max(0,sueldo-f.incidencias)),neto:r(Math.max(0,sueldo+f.prevision-f.incidencias-f.creditos-f.otras)),isr_compensacion:dato});
}
/* op.guardar aparta la compensación usada; sin permiso de captura no se intenta. op.solo: sólo las de esas personas. op.fotografia: la que se
   prepara va a ser el registro. Fuera de eso, una nómina con fotografía compensa lo que ésta trae, y si con los datos de hoy tocaría otra cosa
   se avisa que hay que prepararla otra vez. */
async function isrSAplicarModelo(modelo,op={}){
  const semF=w=>modelo.semDe?.(w)||modelo.sem,grupos=new Map(),clave=(w,c)=>w.obra_id+'|'+(Number(c.fecha_pago.slice(0,4))-1);
  for(const f of modelo.filas){const c=isrSPeriodo(f.w,semF(f.w));if(c&&!grupos.has(clave(f.w,c)))grupos.set(clave(f.w,c),{obra:f.w.obra_id,anio:Number(c.fecha_pago.slice(0,4))-1});}
  if(!grupos.size)return modelo;
  await Promise.all([...grupos.values()].map(async g=>{g.data=await isrSLeer(g.obra,g.anio);}));
  if(![...grupos.values()].some(g=>g.data.filas.length))return modelo;
  const guardar=new Map(),conNomina=new Set(modelo.filas.filter(f=>!f.fin).map(f=>f.w.id)),filas=modelo.filas.map(f=>{
    const c=isrSPeriodo(f.w,semF(f.w)),g=c&&grupos.get(clave(f.w,c)),s=g?.data.filas.find(x=>x.trabajador_id===f.w.id);if(!s||!periodoPropioDe(f.w,semF(f.w))&&s.hasta>=c.desde||f.ingreso_por_confirmar||f.fin&&conNomina.has(f.w.id))return f;
    // Finiquito o ajuste anual nuevo: aquí no compensa, y lo que hubiera apartado para esta nómina se libera.
    const conFoto=!op.fotografia&&(g.data.fotografias||[]).includes(parseInt(String(semF(f.w)).replace(/\D/g,''))),sin=f.fin||!!f.isr_anual,ya=isrSPropia(s,c,semF(f.w)),out=sin?f:isrSAplicarFila(f,s,c,semF(f.w),conFoto),a=sin?{isr_normal:0,importe:0}:out.isr_compensacion;
    const igual=ya&&ya.desde===c.desde&&ya.hasta===c.hasta&&ya.importe===a?.importe&&ya.isr_normal===a.isr_normal&&ya.fecha_pago===c.fecha_pago;
    if(a&&(a.importe>0||ya)&&!igual&&!ya?.fija&&!conFoto&&(!op.solo||op.solo.includes(f.w.id))){
      const k=clave(f.w,c)+'|'+c.desde;if(!guardar.has(k))guardar.set(k,{obra_id:g.obra,ejercicio:g.anio,desde:c.desde,hasta:c.hasta,filas:[]});
      const xs=guardar.get(k).filas;if(!xs.some(x=>x.trabajador_id===f.w.id))xs.push({trabajador_id:f.w.id,isr_normal:a.isr_normal,importe:a.importe});
    }
    return out;
  });
  if(op.guardar&&puedeEditarTrabajador())for(const p_datos of guardar.values()){
    const {data,error}=await sb.rpc('control_isr_saldo_favor',{p_accion:'GUARDAR',p_datos});if(error)throw Error('No se pudo registrar la compensación del saldo a favor de ISR: '+error.message);
    if(data?.fotografia&&!op.fotografia)throw Error(`La fotografía de la nómina del ${isrQFecha(p_datos.desde)} al ${isrQFecha(p_datos.hasta)} se preparó mientras se generaba este archivo: genéralo otra vez.`);
  }
  return {...modelo,filas,items:filas.flatMap(f=>f.items),costo:redondearCentavos(filas.reduce((n,f)=>n+f.costo,0)),neto:redondearCentavos(filas.reduce((n,f)=>n+f.neto,0))};
}
/* Mientras la última nómina del año no tenga fotografía, el saldo es el del archivo y una falta de esos días todavía puede cambiarlo. */
function isrSNotaOrigen(xs){return xs.some(x=>x.origen==='ARCHIVO')?'El saldo sale del archivo de NOI; cuando se prepare la fotografía de la última nómina del año se toma de ella, y puede cambiar hasta que se autorice.':'';}
/* Propuesta de corrección ya enviada: su compensación debe seguir cabiendo en el saldo, como lo exige la base, antes de aprobarla. */
function isrSPropuestaCabe(f,hoy){
  const a=f?.isr_compensacion;if(!(a?.importe>0)||!hoy)return true;
  const h=hoy.isr_compensacion;return !!h&&(a.importe===h.apartado||a.importe<=redondearCentavos(h.saldo-h.otras_nominas));
}
function isrSVistaResumen(m){
  const xs=m.filas.filter(f=>f.isr_compensacion);if(!xs.length)return '';
  return `<div class="fhint" data-isrs-resumen style="margin-top:10px;border:1px solid var(--border);border-radius:8px;padding:10px 12px;color:var(--txt)"><b>Saldo a favor de ISR de ${esc(xs[0].isr_compensacion.ejercicio)}</b><ul style="margin:4px 0 0 18px">${xs.map(f=>{const a=f.isr_compensacion;
    return `<li>#${esc(f.w.no_trab)} ${esc(fullName(f.w))}: ${a.importe>0?`su ISR es $${money(a.isr_normal)} y se le compensan $${money(a.importe)}`:a.pagada_antes?`su ISR es $${money(a.isr_normal)} y no se le compensa, porque esta nómina se pagó antes de guardar su ajuste anual`:a.con_datos_de_hoy>0?`su ISR es $${money(a.isr_normal)} y la fotografía de esta nómina no le compensa`:a.isr_normal>0?`su ISR es $${money(a.isr_normal)} y ya no le queda saldo para esta nómina`:'en esta nómina no lleva ISR'}; le ${a.restante>0?`quedan $${money(a.restante)} por compensar`:'queda en $0.00'}.${a.con_datos_de_hoy==null?'':` <b style="color:var(--amber)">Con los datos de hoy le tocan $${money(a.con_datos_de_hoy)}: prepara otra vez la fotografía en Conciliador General antes de generar los archivos.</b>`}</li>`;}).join('')}</ul>${isrSNotaOrigen(xs.map(f=>f.isr_compensacion))}</div>`;
}
function isrSHoja(modelo){
  const filas=modelo.filas.filter(f=>f.isr_compensacion),rows=[['SALDO A FAVOR DE ISR COMPENSADO EN ESTA NÓMINA'],['NO.','TRABAJADOR','PERIODO','AÑO DEL SALDO','SALDO A FAVOR','COMPENSADO EN OTRAS NÓMINAS','ISR NORMAL','COMPENSADO EN ÉSTA','ISR A RETENER','POR COMPENSAR','NETO SIN COMPENSAR','NETO A PAGAR']];
  for(const f of filas){const a=f.isr_compensacion;rows.push([f.w.no_trab,fullName(f.w),a.desde+' / '+a.hasta,a.ejercicio,a.saldo,a.otras_nominas,a.isr_normal,a.importe,redondearCentavos(a.isr_normal-a.importe),a.restante,a.neto_sin_compensar,f.neto]);}
  return filas.length?buildSheet(rows,[ST.title,ST.head,...filas.map(()=>[ST.cellC,ST.cell,ST.cell,ST.cellC,...Array(8).fill(ST.money)])],[8,38,26,14,...Array(8).fill(18)],[{s:{r:0,c:0},e:{r:0,c:11}}]):null;
}
/* La tabla del ajuste se calcula con los datos de hoy. Si la fotografía de esa nómina dejó otro saldo (por ejemplo, el salario subió después),
   el que se compensa es el de la fotografía. */
function isrSNotasFotografia(m,d){
  const de=new Map((d?.filas||[]).filter(x=>x.origen==='NOMINA').map(x=>[x.trabajador_id,x]));
  return {...m,filas:m.filas.map(f=>{
    const a=f.isr_anual,s=de.get(f.w.id);if(!s||a?.saldo_favor==null||s.hasta!==a.hasta||s.saldo===a.saldo_favor)return f;
    return {...f,isr_anual:{...a,notas:[...a.notas.filter(n=>!/^(ya se le retuvo de más en el año|lo que gana en esta nómina cambió)/.test(n)),`este renglón es con los datos de hoy; el saldo a favor que se compensa es el de la fotografía de esa nómina: $${money(s.saldo)}`]}};
  })};
}
/* Tabla de saldos en «Ajuste anual de ISR semanal». */
function isrSVistaSaldos(d){
  if(!d?.filas?.length)return '';
  const r=redondearCentavos;
  return `<h3 style="margin:16px 0 6px">Saldos a favor por compensar</h3><p class="fhint">No se pagan en la última nómina del año: se descuentan del ISR de las nóminas de ${esc(d.ejercicio+1)} hasta agotarse. Lo compensado se aparta al generar la proyección de cada nómina y queda fijo al preparar su fotografía. ${isrSNotaOrigen(d.filas)}</p>`
    +ctrlTabla(['No.','Trabajador','Saldo a favor','Ya compensado','Por compensar','Nóminas'],d.filas.map(x=>{const ya=r(x.compensado.reduce((n,c)=>n+c.importe,0)),demas=r(ya-x.saldo);
      return `<tr><td>${esc(x.no_trab)}</td><td>${esc(fullName(WORKERS.find(w=>w.id===x.trabajador_id)||{})||x.nombre||'—')}${x.estatus==='BAJA'?' (baja)':''}</td><td>$${money(x.saldo)}</td><td>$${money(ya)}</td><td><b>$${money(Math.max(0,r(x.saldo-ya)))}</b>${demas>0?`<div style="color:var(--amber)">Se compensaron $${money(demas)} de más: revísalo con contabilidad</div>`:''}</td><td style="white-space:normal">${esc(x.compensado.map(c=>`${isrQFecha(c.desde)} al ${isrQFecha(c.hasta)}: $${money(c.importe)}`).join('; ')||'—')}</td></tr>`;}),'');
}
