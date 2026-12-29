/* ISR de la nómina quincenal (LISR arts. 96 y 97), con el mismo procedimiento de NOI y las tarifas oficiales vigentes:
   · Primera quincena (MENSUAL): el gravable se lleva a un mes, se aplica la tarifa mensual y se regresa a la quincena.
   · Segunda quincena (AJUSTADO): impuesto del mes completo con lo pagado en ambas quincenas menos lo ya retenido.
   · Segunda de diciembre (ANUAL): impuesto del ejercicio con los acumulados del año menos lo ya retenido. A quien no le
     corresponde el anual (no trabajó el año completo, o así se marcó en la pantalla) se le hace la retención normal de la
     quincena, con el mismo cálculo MENSUAL de la primera.
   La plataforma lo calcula sola; el «Desglose de ISR» de NOI se puede importar y manda mientras no cambien los datos.
   Composición exclusiva de quincenas: no sustituye nominaPeriodo, tarifas semanales, créditos ni importes sellados. */
function isrQNumero(v,nombre){
  if(v==null||v===''||typeof v==='boolean'||!Number.isFinite(Number(v))||Number(v)<0)throw Error('Falta o es inválido '+nombre+'.');
  return Number(v);
}
/* A centavos con la mitad hacia arriba, como el servidor: sin el margen, 874.935 en binario quedaría un centavo abajo. */
function isrQCentavos(v){return Math.round(v*100+1e-5)/100;}
/* Datos de una quincena completa del calendario: 01–15 o 16–fin de mes. */
function isrQQuincena(desde,hasta){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(desde||''))throw Error('Fechas fiscales inválidas.');
  const mes=desde.slice(0,7),dia=desde.slice(8),fin=new Date(Date.UTC(+mes.slice(0,4),+mes.slice(5,7),0)).getUTCDate(),segunda=dia==='16',h=mes+'-'+(segunda?String(fin):'15');
  if(!(+mes.slice(5,7)>=1&&+mes.slice(5,7)<=12)||dia!=='01'&&!segunda||hasta!=null&&hasta!==h)throw Error('El periodo no es una quincena completa (01–15 o 16–fin de mes).');
  return {desde,hasta:h,mes,segunda,dias:segunda?fin-15:15,q1desde:mes+'-01',q1hasta:mes+'-15',diciembre:segunda&&mes.endsWith('-12')};
}
function isrQPeriodo(desde,hasta){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(desde||'')||!/^\d{4}-\d{2}-\d{2}$/.test(hasta||''))throw Error('Fechas fiscales inválidas.');
  const a=new Date(desde+'T12:00:00Z'),b=new Date(hasta+'T12:00:00Z');
  if(!Number.isFinite(+a)||!Number.isFinite(+b)||a.toISOString().slice(0,10)!==desde||b.toISOString().slice(0,10)!==hasta||desde.slice(0,7)!==hasta.slice(0,7)||a.getUTCDate()!==16||b.getUTCDate()!==new Date(Date.UTC(a.getUTCFullYear(),a.getUTCMonth()+1,0)).getUTCDate())throw Error('El ajuste corresponde únicamente a la segunda quincena completa del mes.');
  FISC(desde,true).tarifa; // se detiene desde aquí si falta capturar la tarifa de esa fecha
  return {desde,hasta,mes:desde.slice(0,7)};
}
/* Impuesto de una base con la tarifa indicada, sin redondear. NOI resta el límite superior del tramo anterior
   (NOI_SUPERIOR_ANTERIOR); se guarda por fuente y no altera tarifas semanales ni fuentes con el otro criterio. */
function isrQImpuesto(base,tarifa,criterio,nombre){
  if(!['TARIFA_SAT','NOI_SUPERIOR_ANTERIOR'].includes(criterio))throw Error('Criterio de límite ISR no validado.');
  let tramo=null;for(const t of tarifa)if(base>=t[0])tramo=t;
  if(base>0&&!tramo)throw Error('Base fuera de la tarifa '+nombre+'.');
  const limite=tramo?(criterio==='NOI_SUPERIOR_ANTERIOR'&&tramo[0]>.01?redondearCentavos(tramo[0]-.01):tramo[0]):0;
  return {limite,tasa:tramo?.[3]||0,cuota:tramo?.[2]||0,impuesto:tramo?tramo[2]+(base-limite)*tramo[3]/100:0};
}
function isrQCalcular(j){
  const metodo=j.metodo||'AJUSTADO';
  if(metodo==='MENSUAL')return isrQCalcularMensual(j);
  if(metodo==='ANUAL')return isrQCalcularAnual(j);
  if(metodo!=='AJUSTADO')throw Error('Método de cálculo del ISR no reconocido.');
  // Valores exactos del mes: sin tarifa, UMA o subsidio capturados para esa fecha el cálculo se detiene.
  const p=isrQPeriodo(j.desde,j.hasta),r=redondearCentavos,v=FISC(p.desde,true);
  const acumulado=isrQNumero(j.gravable_acumulado,'gravable acumulado'),actual=isrQNumero(j.gravable_actual,'gravable actual'),local=isrQNumero(j.impuesto_local,'impuesto local');
  const retenido=isrQNumero(j.isr_acumulado,'ISR retenido previo'),ordinario=isrQNumero(j.isr_ordinario,'ISR ordinario sin ajuste'),dias=isrQNumero(j.dias_subsidio,'días para subsidio');
  if(dias>30.4||local>acumulado+actual||local>r((acumulado+actual)*.05))throw Error('Revisa días de subsidio o impuesto local: no son válidos.');
  const base=r(acumulado+actual-local),criterio=j.criterio_limite_inferior||'TARIFA_SAT',t=isrQImpuesto(base,v.tarifa,criterio,'mensual');
  const subsidio=base>0&&base<=v.subsidio_tope_mensual?r(v.subsidio_mensual*Math.min(1,dias/30.4)):0;
  const mensualRaw=Math.max(0,t.impuesto-subsidio);
  return {version:'ISR_MENSUAL_QUINCENAL_2026_V1',metodo,...p,...isrQComun(j,criterio,t),base_mensual:base,subsidio_mensual:subsidio,isr_mensual_raw:mensualRaw,isr_mensual:isrQCentavos(mensualRaw),
    ...isrQRetencion(mensualRaw,retenido,ordinario)};
}
function isrQComun(j,criterio,t){
  if(j.compensar_prevision===false&&j.confirmar_sin_compensacion!==true)throw Error('Confirma la excepción sin compensación de previsión.');
  return {criterio_limite_inferior:criterio,compensar_prevision:j.compensar_prevision!==false,limite_inferior:t.limite,tasa:t.tasa,cuota_fija:t.cuota,impuesto_raw:t.impuesto};
}
/* Lo que falta retener: impuesto determinado menos lo ya retenido. Nunca es negativo; si ya se retuvo de más queda saldo a favor. */
function isrQRetencion(total,retenido,ordinario){
  const r=redondearCentavos,raw=total-retenido,isr=isrQCentavos(Math.max(0,raw));
  return {isr_acumulado:retenido,isr_ordinario:ordinario,isr_quincenal_raw:raw,isr_quincenal:isr,delta_isr:r(isr-ordinario),saldo_favor:isrQCentavos(Math.max(0,-raw))};
}
/* Retención normal de una quincena: gravable × (días del mes / días de la nómina), tarifa mensual y de regreso a la quincena.
   Es la de la primera quincena y la de diciembre de quien no lleva ajuste anual. */
function isrQCalcularMensual(j){
  const q=isrQQuincena(j.desde,j.hasta),r=redondearCentavos;if(q.segunda&&!q.diciembre)throw Error('En la segunda quincena se ajusta el mes; la retención normal es de la primera quincena o de diciembre.');
  const v=FISC(q.desde,true),actual=isrQNumero(j.gravable_actual,'gravable actual'),local=isrQNumero(j.impuesto_local,'impuesto local'),ordinario=isrQNumero(j.isr_ordinario,'ISR ordinario sin ajuste');
  const factor=isrQNumero(j.dias_fiscales,'días de la nómina')/isrQNumero(j.divisor_isr,'días del mes');
  if(!(factor>0&&factor<=1)||local>r(actual*.05))throw Error('Revisa los días de la nómina o el impuesto local: no son válidos.');
  const base=(actual-local)/factor,criterio=j.criterio_limite_inferior||'TARIFA_SAT',t=isrQImpuesto(base,v.tarifa,criterio,'mensual');
  const subsidio=base>0&&base<=v.subsidio_tope_mensual?Math.min(t.impuesto,v.subsidio_mensual):0,mensualRaw=Math.max(0,t.impuesto-subsidio);
  return {version:'ISR_QUINCENA_MENSUAL_V1',metodo:'MENSUAL',desde:q.desde,hasta:q.hasta,mes:q.mes,...isrQComun(j,criterio,t),base_mensual:Math.round(base*1e4)/1e4,subsidio_mensual:subsidio,isr_mensual_raw:mensualRaw,isr_mensual:isrQCentavos(mensualRaw),
    ...isrQRetencion(mensualRaw*factor,0,ordinario)};
}
/* Segunda quincena de diciembre: gravable e ISR de todo el ejercicio, tarifa anual y subsidio al empleo aplicado en el año. */
function isrQCalcularAnual(j){
  const p=isrQPeriodo(j.desde,j.hasta),r=redondearCentavos;if(!p.mes.endsWith('-12'))throw Error('El ajuste anual corresponde a la segunda quincena de diciembre.');
  const v=FISC(p.desde,true),acumulado=isrQNumero(j.gravable_acumulado,'gravable acumulado del año'),actual=isrQNumero(j.gravable_actual,'gravable actual'),local=isrQNumero(j.impuesto_local,'impuesto local');
  const retenido=isrQNumero(j.isr_acumulado,'ISR retenido en el año'),ordinario=isrQNumero(j.isr_ordinario,'ISR ordinario sin ajuste'),subsidio=isrQNumero(j.subsidio_acumulado,'subsidio aplicado en el año');
  if(local>r((acumulado+actual)*.05))throw Error('Revisa el impuesto local acumulado: no es válido.');
  const base=r(acumulado+actual-local),criterio=j.criterio_limite_inferior||'TARIFA_SAT',t=isrQImpuesto(base,v.tarifa_anual,criterio,'anual'),anualRaw=Math.max(0,t.impuesto-subsidio);
  return {version:'ISR_ANUAL_QUINCENAL_V1',metodo:'ANUAL',...p,...isrQComun(j,criterio,t),base_anual:base,subsidio_anual:subsidio,isr_anual_raw:anualRaw,isr_anual:isrQCentavos(anualRaw),...isrQRetencion(anualRaw,retenido,ordinario)};
}
const ISRQ_METODOS={MENSUAL:'Retención normal',AJUSTADO:'Ajuste del mes',ANUAL:'Ajuste anual'};
function isrQResumen(a){return a.metodo==='ANUAL'?{base:a.base_anual,subsidio:a.subsidio_anual,total:a.isr_anual}:{base:a.base_mensual,subsidio:a.subsidio_mensual,total:a.isr_mensual};}
function nominaQuincenalAjustada(w,opts,fuente){
  if(periodoPago(w)!=='QUINCENAL')return nominaSemanal(w,opts);
  return nominaQuincenal(w,{...opts,fuenteISR:fuente});
}

/* ---------- Cálculo automático ---------- */
/* Fecha desde la que la persona trabaja (alta o reingreso, la última). Con la quincena q: un reingreso posterior no cuenta si
   trabajó la quincena completa antes de salir, porque es del ciclo que ya terminó. Si salió antes, lo trabajado va en su finiquito. */
function isrQIngreso(w,q){
  const f=k=>String(w[k]||'').slice(0,10),alta=f('fecha_alta'),re=f('fecha_reingreso');
  if(q&&re>q.hasta&&f('fecha_baja')>=q.hasta)return alta;
  return [alta,re].filter(Boolean).sort().at(-1)||'';
}
/* Gravable e ISR ordinario de una quincena, con el mismo motor que forma el sueldo y las mismas incidencias que se le
   descuentan. d.incidencias: descuentos del periodo; d.ingreso: importe confirmado de quien entró a media quincena;
   d.sd: salario diario que tenía en esa quincena, si después cambió. */
function isrQBaseQuincena(w,q,d={}){
  const r=redondearCentavos,notas=[],perfil=perfilNominaQuincenal(w),cambioSd=Number(d.sd)>0&&Number(d.sd)!==Number(w.sd);
  const x=cambioSd?{...w,sd:Number(d.sd),sdi:r(Number(w.sdi)*Number(d.sd)/Number(w.sd)),sal_semanal:null}:w,c={desde:q.desde,hasta:q.hasta,dias:q.dias};
  const cero={gravable:0,isr_ordinario:0,subsidio_raw:0,notas},ini=isrQIngreso(w,q);if(ini>q.hasta){notas.push('no trabajó la quincena: entró el '+isrQFecha(ini));return cero;}
  const N=nominaQuincenal(x,c),registrado=Number(x.sal_semanal)||N.neto;
  let razon=1;
  if(ini>q.desde){
    const i=d.ingreso;
    if(i&&Number(i.sueldo_registrado)>0)razon=Math.min(1,Number(i.importe)/Number(i.sueldo_registrado));
    else razon=(Math.round((new Date(q.hasta+'T12:00:00Z')-new Date(ini+'T12:00:00Z'))/864e5)+1)/q.dias;
    if(razon<1)notas.push('entró el '+isrQFecha(ini)+': ISR en proporción a lo pagado');
  }
  const sueldo=registrado*razon,xs=d.incidencias||[],descuento=r(xs.reduce((n,i)=>n+(Number(i.monto)||0),0));
  let gravable=r(N.bruto*razon);
  if(descuento>0){
    // Primero, los días: con casi toda la quincena sin pago el descuento de la segunda puede pasar del sueldo, porque conserva su ISR.
    let exacto=razon===1?isrQPorDias(x,c,xs,descuento):null;
    if(exacto==null&&isrQSinTrabajar(x,c,xs,r(sueldo),razon<1?(new Date(q.hasta+'T12:00:00Z')-new Date(ini+'T12:00:00Z'))/864e5+1:c.dias))exacto=0;
    if(exacto==null&&razon===1)exacto=isrQPorDias(x,c,xs,descuento,true);
    if(exacto!=null)gravable=exacto;
    else if(Math.abs(descuento-r(sueldo))<=.01||descuento>=r(sueldo+(q.segunda?N.isr*razon:0))-.01)gravable=0;
    else{
      // Descuento que no equivale a días completos: gravable que deja exactamente ese neto.
      const imss=N.obrDia/N.sd,isrDe=b=>q.segunda?N.isr*razon:isrOrdinarioQuincenal(b,perfil.dias_fiscales*razon,perfil,{mes:q.mes}).isr;
      let lo=0,hi=N.bruto*razon;for(let i=0;i<60;i++){const m=(lo+hi)/2;if(m*(1-imss)-isrDe(m)>sueldo-descuento)hi=m;else lo=m;}
      gravable=r(hi);notas.push('descuento de $'+money(descuento)+' que no corresponde a días completos: gravable según lo pagado');
    }
  }
  if(!gravable)return cero;
  // Quien entró a la mitad se lleva al mes por sus días, igual que en el ISR que muestra y guarda la primera quincena.
  const o=isrOrdinarioQuincenal(gravable,perfil.dias_fiscales*(q.segunda?1:razon),perfil,{mes:q.mes});
  // En la segunda quincena el descuento por faltas conserva el ISR de la quincena completa; el cambio de ISR lo da este ajuste.
  const isr=q.segunda?r(N.isr*razon):o.isr;
  return {gravable,isr_ordinario:isr,subsidio_raw:o.subsidio_raw,neto_motor:cambioSd?null:N.neto,razon,notas};
}
/* ¿No trabajó ningún día? Lo dicen las ausencias por sí solas; otro descuento encima no le da nada que gravar. */
function isrQSinTrabajar(x,c,xs,sueldo,dias){
  const n=(i,k)=>Math.max(0,Math.trunc(Number(i[k])||0)),mayor=k=>Math.max(0,...xs.map(i=>n(i,k))),f=mayor('faltas'),i=mayor('incapacidad'),nada=(f,i)=>f+i>=dias||!(nominaQuincenal(x,{...c,faltas:f,incapacidadIMSS:i}).bruto>0);
  return f+i>0&&nada(f,i)||xs.some(k=>!n(k,'faltas')&&!n(k,'incapacidad')&&Math.abs((Number(k.monto)||0)-sueldo)<=.02);
}
/* Faltas e incapacidades enteras que producen ese descuento en el motor: las que dejó escritas el calendario o, con buscar,
   cualquiera que dé ese importe. */
function isrQPorDias(x,c,xs,descuento,buscar=false){
  const mayor=k=>xs.reduce((n,i)=>Math.max(n,Math.trunc(Number(i[k])||0)),0),premios=xs.reduce((n,i)=>Math.max(n,Number(i.premios)||0),0);
  const prueba=(f,i,p)=>{if(f+i<1||f+i>c.dias)return null;const z=descuentoFaltasQuincenal(x,f,p,c.dias,i,c);return Math.abs(z.monto-descuento)<=.02?z.conFaltas.bruto:null;};
  if(!buscar)return prueba(mayor('faltas'),mayor('incapacidad'),premios);
  for(let n=1;n<=c.dias;n++)for(let f=n;f>=0;f--){const b=prueba(f,n-f,0);if(b!=null)return b;}
  return null;
}
function isrQFecha(f){return String(f||'').slice(0,10).split('-').reverse().join('/');}
/* Un acumulado es de NOI si se importó, aunque después la plataforma recalculara la quincena con él. */
function isrQDeNOI(s){return !!s&&(s.origen!=='PLATAFORMA'||s.acumulado_origen==='NOI');}
/* Lo importado está en este mismo renglón (y ahí se quita), no en la primera quincena de la que tomó sus acumulados. */
function isrQImportado(s){return !!s&&(s.origen!=='PLATAFORMA'||s.fuente_tipo==='NOI_AJUSTADO'||!!s.noi_anual);}
/* Lo pagado y retenido en la primera quincena del mes: 1) desglose de NOI mientras no cambien sus incidencias, 2) el Ajustado
   importado para esta segunda, 3) lo que se guardó al generar esa nómina, 4) el motor con el salario e incidencias de entonces. */
function isrQPrimera(w,p,data,q){
  const q1=isrQQuincena(q.q1desde,q.q1hasta),perfil=perfilNominaQuincenal(w),ini=isrQIngreso(w,q1);
  const con=(gravable,isr,origen,notas=[])=>({gravable,isr,origen,notas,subsidio:gravable>0?isrOrdinarioQuincenal(gravable,perfil.dias_fiscales,perfil,{mes:q.mes}).subsidio_raw:0});
  const s=(data.primera||[]).find(x=>x.trabajador_id===w.id),z=(data.filas||[]).find(x=>x.trabajador_id===w.id&&(x.metodo||'AJUSTADO')==='AJUSTADO'),guardado=(n,notas)=>con(Number(s.gravable_actual),Number(s.resultado.isr_quincenal),n,notas);
  if(isrQDeNOI(s)&&s.incidencias_iguales!==false)return guardado('NOI');
  // Cambiaron las ausencias de la primera después de importar el Ajustado: la marca conserva el aviso en los cálculos siguientes.
  const dejo=isrQDeNOI(z)&&isrQImportado(z)&&z.q1_iguales===false||z?.fuente_tipo==='NOI_AJUSTADO_ANTERIOR',marca=x=>dejo?{...x,fuente_tipo:'NOI_AJUSTADO_ANTERIOR'}:x;
  if(isrQDeNOI(z)&&isrQImportado(z)&&!dejo)return {...con(Number(z.gravable_acumulado),Number(z.isr_acumulado),'NOI'),fuente_tipo:'NOI_AJUSTADO'};
  const cambio=isrQDeNOI(s)?['la primera quincena se importó de NOI y después cambiaron sus incidencias: se calculó con las de hoy; si NOI ya las trae, impórtala otra vez']
    :dejo?['después de importar su «Ajustado» cambiaron las incidencias de la primera quincena: se calculó con las de hoy; si NOI ya las trae, impórtalo otra vez']:[];
  // Baja y reingreso dentro del mes: lo que cobró antes de salir también es del mes.
  const f=k=>String(w[k]||'').slice(0,10),baja=f('fecha_baja'),re=f('fecha_reingreso'),nada=notas=>({gravable:0,isr:0,subsidio:0,origen:'SIN_PERIODO',notas});
  if(f('fecha_alta')<=q1.hasta&&re>q1.hasta&&re<=q.hasta&&(!baja||baja>=q1.desde&&baja<q1.hasta))return s?marca(guardado('GUARDADO',cambio)):nada(!baja?[]:['salió el '+isrQFecha(baja)+' y reingresó en el mes: lo que cobró en la primera quincena no está guardado; importa su «Ajustado» de NOI para que cuente']);
  // Lo guardado de quien, según su ficha, todavía no entraba (se corrigió su fecha) no es de esa quincena.
  if(ini>q1.hasta)return nada(Number(s?.gravable_actual)>0?['tiene guardada la primera quincena, pero su ficha dice que entró el '+isrQFecha(ini)+': no se cuenta; si sí la cobró, corrige su fecha']:[]);
  const ingreso=(p.ingresos||[]).find(i=>i.desde===q1.desde&&i.ingreso===ini);
  if(s&&s.incidencias_iguales===true&&!ingreso)return marca(guardado('GUARDADO',cambio));
  const sd=isrQSdAnterior(p),b=isrQBaseQuincena(w,q1,{incidencias:p.incidencias_q1,ingreso,sd}),notas=[...cambio,...b.notas.map(n=>'primera quincena: '+n)];
  if(sd)notas.push(isrQNotaSd(p,'la primera quincena'));
  return marca(con(b.gravable,b.isr_ordinario,'MOTOR',notas));
}
/* Salario diario que tenía en la primera quincena, si se le cambió después de terminar. */
function isrQSdAnterior(p){const c=p?.sd_cambio;return c&&Number(c.antes)>0?Number(c.antes):null;}
function isrQNotaSd(p,que){const c=p.sd_cambio;return `el salario diario cambió de $${money(c.antes)} a $${money(c.despues)} el ${isrQFecha(c.fecha)}: ${que} se calculó con $${money(c.antes)}`;}
/* Acumulados del año importados de NOI. Se conservan aunque después se marque a la persona sin ajuste anual. */
function isrQAnualNOI(w,data){
  const x=(data.filas||[]).find(f=>f.trabajador_id===w.id);if(!x)return null;
  return x.noi_anual||(x.metodo==='ANUAL'&&isrQDeNOI(x)?Object.fromEntries(['gravable_acumulado','isr_acumulado','subsidio_acumulado','impuesto_local'].map(k=>[k,Number(x[k])||0])):null);
}
/* ¿Lleva ajuste anual? Primero lo que alguien marcó para ese año en la pantalla; si no, lo importado de NOI; si no, la regla
   de la LISR (art. 97): no se hace a quien empezó después del 1 de enero. */
function isrQLlevaAnual(w,p,data,q){
  if(typeof p?.anual_aplica==='boolean')return {aplica:p.anual_aplica,elegido:true,motivo:p.anual_aplica?null:'marcado sin ajuste anual'};
  if(isrQAnualNOI(w,data))return {aplica:true};
  const ini=isrQIngreso(w,q);
  return ini>q.desde.slice(0,4)+'-01-01'?{aplica:false,motivo:'entró el '+isrQFecha(ini)+' y no trabajó el año completo'}:{aplica:true};
}
/* Acumulados del ejercicio: los de NOI si se importaron; si no, los que guardó la plataforma mes a mes. */
function isrQAcumulado(w,p,data,q,q1,actual){
  const r=redondearCentavos,lleva=isrQLlevaAnual(w,p,data,q);if(!lleva.aplica)return {motivo:lleva.motivo};
  const noi=isrQAnualNOI(w,data);
  if(noi)return {gravable:r(noi.gravable_acumulado),isr:noi.isr_acumulado,subsidio:noi.subsidio_acumulado,local:noi.impuesto_local,origen:'NOI',noi};
  // Los meses se cuentan desde el alta, no desde el reingreso: lo pagado antes de una baja también es del ejercicio.
  const anio=q.desde.slice(0,4),alta=String(w.fecha_alta||isrQIngreso(w,q)).slice(0,10),a=data.anual?.[w.id],desde=alta.slice(0,4)===anio?+alta.slice(5,7):1,tiene=new Set(a?.meses||[]);
  if(a?.otros_incompletos)return {motivo:'tuvo horas extra o descansos laborados en el año: falta su «Desglose de ISR Anual» de NOI',importar:true};
  if(a?.aguinaldo_incompleto)return {motivo:'su aguinaldo del año no está timbrado completo en PLATINUM: falta su «Desglose de ISR Anual» de NOI',importar:true};
  for(let m=desde;m<=11;m++)if(!tiene.has(m))return {motivo:'PLATINUM no tiene completos sus acumulados del año: falta su «Desglose de ISR Anual» de NOI',importar:true};
  const gravable=r(Number(a?.gravable||0)+Number(a?.aguinaldo_gravado||0)+q1.gravable);
  if(!lleva.elegido&&gravable+actual.gravable>400000)return {motivo:'sus ingresos del año pasan de $400,000 (LISR art. 97)'};
  return {gravable,isr:r(Number(a?.isr||0)+Number(a?.aguinaldo_isr||0)+q1.isr),subsidio:Number(a?.subsidio||0)+q1.subsidio+actual.subsidio_raw,local:0,origen:'PLATAFORMA'};
}
function isrQAutomatico(w,p,data,q){
  const r=redondearCentavos,perfil=perfilNominaQuincenal(w),ini=isrQIngreso(w,q),sd=q.segunda?null:isrQSdAnterior(p),b=isrQBaseQuincena(w,q,{incidencias:p.incidencias,ingreso:(p.ingresos||[]).find(i=>i.desde===q.desde&&i.ingreso===ini),sd}),notas=[...b.notas];
  if(sd)notas.push(isrQNotaSd(p,'esta quincena'));
  if(b.neto_motor!=null&&Number(w.sal_semanal)>0&&Math.abs(b.neto_motor-Number(w.sal_semanal))>.05)notas.push(`el sueldo registrado ($${money(w.sal_semanal)}) no es el neto que da el motor con su salario diario ($${money(b.neto_motor)}): revísalo en la ficha`);
  const comun={trabajador_id:w.id,no_trab:w.no_trab,nombre:[w.nombres,w.primer_apellido,w.segundo_apellido].filter(Boolean).join(' '),sd:Number(w.sd),desde:q.desde,hasta:q.hasta,origen:'PLATAFORMA',
    gravable_actual:b.gravable,impuesto_local:0,isr_ordinario:b.isr_ordinario,dias_subsidio:30.4,criterio_limite_inferior:perfil.criterio_limite_inferior,perfil:perfil.codigo};
  const normal=extra=>({...comun,metodo:'MENSUAL',gravable_acumulado:0,isr_acumulado:0,dias_fiscales:perfil.dias_fiscales*(q.segunda?1:b.razon??1),divisor_isr:perfil.divisor_isr,acumulado_origen:'MOTOR',notas,...extra});
  // La primera quincena de quien entró a la mitad se lleva al mes por sus días; en diciembre la quincena es todo su mes.
  if(!q.segunda)return normal();
  const q1=isrQPrimera(w,p,data,q),anual=q.diciembre?isrQAcumulado(w,p,data,q,q1,b):null;
  if(anual&&!anual.origen){const noi=isrQAnualNOI(w,data);return normal({motivo_sin_anual:anual.motivo,...(anual.importar?{importar_anual:true}:{}),...(noi?{noi_anual:noi}:{})});}
  if(anual){
    const antes=Number(anual.noi?.gravable_quincena);
    if(anual.noi?.gravable_quincena!=null&&r(antes)!==r(b.gravable))notas.push(`lo gravado de la quincena cambió de $${money(antes)} a $${money(b.gravable)} después de importar el Anual: si NOI ya traía ese cambio, impórtalo otra vez`);
    return {...comun,metodo:'ANUAL',gravable_acumulado:anual.gravable,impuesto_local:anual.local,isr_acumulado:anual.isr,subsidio_acumulado:Math.round(anual.subsidio*1e4)/1e4,acumulado_origen:anual.origen,...(anual.noi?{noi_anual:anual.noi}:{}),notas};
  }
  if(p.jornada_mes===true)notas.push('tuvo horas extra o descansos laborados gravados en el mes: importa su «Ajustado» de NOI para que cuenten en el ISR del mes');
  // Subsidio del mes: completo, salvo quien entró durante el mes (sólo los días trabajados).
  const dias=ini>q.q1desde?Math.min(30.4,Math.max(0,Math.round((new Date(q.hasta+'T12:00:00Z')-new Date(ini+'T12:00:00Z'))/864e5)+1)+(ini>q.q1hasta&&q1.gravable>0?15:0)):30.4;
  return {...comun,metodo:'AJUSTADO',gravable_acumulado:r(q1.gravable),isr_acumulado:r(q1.isr),dias_subsidio:dias,acumulado_origen:q1.origen,...(q1.fuente_tipo?{fuente_tipo:q1.fuente_tipo}:{}),notas:[...notas,...q1.notas]};
}
/* Fuente que vale para una persona: lo importado de NOI mientras sus datos no cambien; si no, el cálculo automático. Si sólo
   cambió su previsión, lo importado se queda y al guardar se pone al día su respaldo (renovar).
   Un periodo ya terminado no se recalcula solo si el resultado cambió: lo pide una persona (op.recalcular). */
function isrQElegir(w,p,data,q,op={}){
  const s=(data.filas||[]).find(x=>x.trabajador_id===w.id),pasada=q.hasta<today();
  // Una primera quincena ya pagada se queda como se guardó: un aumento posterior no la cambia.
  if(s?.vigente===true&&!q.segunda&&pasada&&!op.recalcular)return {fuente:s,nueva:false};
  const auto=()=>{const a=isrQAutomatico(w,p,data,q);a.resultado=isrQCalcular(a);return a;},dic=!!p&&q.diciembre?auto():null;
  // En diciembre lo guardado deja de valer si es un ajuste del mes (versión anterior) o si hoy le toca el otro método: se marcó
  // «Ajuste anual» o llegaron sus acumulados. Ya terminada la quincena, sólo si alguien lo marcó.
  const cambio=!!s&&!!dic&&((s.metodo||'AJUSTADO')==='AJUSTADO'||(s.metodo==='ANUAL')!==(dic.metodo==='ANUAL')&&(typeof p.anual_aplica==='boolean'||!pasada));
  const motivo=a=>a?.motivo_sin_anual?{motivo_sin_anual:a.motivo_sin_anual,importar_anual:a.importar_anual}:{};
  if(s?.vigente===true&&(s.origen!=='PLATAFORMA'||!p)&&!op.recalcular&&!cambio)return {fuente:s.metodo==='MENSUAL'?{...s,...motivo(dic)}:s,nueva:s.origen!=='PLATAFORMA'&&s.renovar===true};
  if(!p)throw Error(s?'sus datos cambiaron; hay que revisarlo otra vez':'sin capturar');
  const a=dic||auto();
  for(const k of ['prevision_referencia','prevision_reservada','prevision_descuadre'])a[k]=p[k]??null;
  if(s){
    // Antes de terminar también cuentan los acumulados: aunque el ISR salga igual, después forman el del año.
    const igual=['isr_quincenal','delta_isr'].every(k=>Math.abs(Number(s.resultado?.[k])-a.resultado[k])<.0101)&&(s.metodo||'AJUSTADO')===a.metodo
      &&(pasada||['gravable_acumulado','gravable_actual','isr_acumulado'].every(k=>Math.abs(Number(s[k]||0)-Number(a[k]||0))<.0101));
    if(igual&&s.vigente===true&&!op.recalcular)return {fuente:{...s,notas:a.notas,...motivo(a)},nueva:false};
    if(!igual&&pasada&&!op.recalcular&&!cambio)throw Error('sus datos cambiaron después de guardarlo y la quincena ya terminó; hay que revisarlo otra vez');
  }
  return {fuente:a,nueva:true,anterior:s||null};
}
async function isrQLeer(g){
  const {data,error}=await sb.rpc('control_isr_quincenal',{p_accion:'LEER',p_datos:g});
  if(error||!Array.isArray(data?.filas))throw Error('No se verificó el ajuste mensual ISR: '+(error?.message||'respuesta incompleta'));
  return data;
}
/* Guarda los cálculos automáticos con quien genera la nómina como responsable; el servidor los vuelve a calcular. */
async function isrQGuardarAutomatico(obra_id,q,fuentes,extra={}){
  const filas=fuentes.map(f=>{const x={};for(const [k,v] of Object.entries(f))if(!['resultado','prevision_referencia','prevision_reservada','prevision_descuadre','id','revision','vigente','renovar'].includes(k))x[k]=v;x.isr_calculado=f.resultado.isr_quincenal;return x;});
  const {error}=await sb.rpc('control_isr_quincenal',{p_accion:'GUARDAR',p_datos:{obra_id,desde:q.desde,hasta:q.hasta,automatico:true,confirmado:true,filas,...extra}});
  if(error)throw Error(sinRespuesta(error)?avisoDudoso('el ISR calculado'):'No se guardó el ISR calculado: '+error.message);
}

/* ---------- Aplicación a la nómina ---------- */
function isrQAplicarFila(f,s){
  if(f.fin||periodoPago(f.w)!=='QUINCENAL')return f;
  if(f.isr_mensual){if(f.isr_mensual.fuente_id!==(s.id??null))throw Error('La fila ya tiene otro ajuste ISR.');return f;}
  const a=isrQCalcular(s),r=redondearCentavos;
  const previsionOrigen=s.prevision_referencia!=null?'CONTROL_INTERNO_QUINCENAL':'DIFERENCIAL_CAPTURADO';
  if(s.prevision_referencia!=null){
    const prevision=r(isrQNumero(s.prevision_referencia,'previsión del control interno'));
    f=proyRepartirRetenciones({...f,prevision,neto:r(Math.max(0,f.sueldo+prevision-f.incidencias-f.creditos-f.otras))});
  }
  if(s.resultado){
    if(!(Math.abs(Number(s.resultado.isr_quincenal)-a.isr_quincenal)<.0101))throw Error('El cálculo fiscal difiere del respaldo guardado.');
    for(const k of ['isr_quincenal','delta_isr','saldo_favor'])if(s.resultado[k]!=null)a[k]=Number(s.resultado[k]); // manda el importe del servidor, que es el que valida la fotografía
  }
  if(!(f.prevision>0)){
    if(s.prevision_reservada)throw Error(`#${f.w.no_trab}: incluye previsión que tu cuenta no puede ver.`);
    if(s.prevision_descuadre)throw Error(`#${f.w.no_trab}: su sueldo en el control interno salarial no es el de la ficha; actualízalo para no perder su previsión.`);
  }
  // El cambio de ISR lo absorbe la previsión y el neto no cambia. Sin previsión, o si no alcanza, el neto refleja el ISR correcto.
  const compensa=a.compensar_prevision&&f.prevision>0,sueldo=r(f.sueldo-a.delta_isr),prevision=compensa?r(Math.max(0,f.prevision+a.delta_isr)):f.prevision;
  if(r(sueldo-f.incidencias)<0&&a.delta_isr>0)throw Error(`#${f.w.no_trab}: ${a.metodo==='ANUAL'?`el ajuste anual le retiene $${money(a.isr_quincenal)} y en esta quincena no le alcanza. Cambia su «Ajuste anual» a No para hacerle la retención normal, o revísalo con contabilidad`:'neto fiscal insuficiente para el ISR. Revisión requerida.'}`);
  const neto=r(Math.max(0,sueldo+prevision-f.incidencias-f.creditos-f.otras));
  if(compensa&&f.prevision+a.delta_isr>=0&&neto!==f.neto)throw Error('El ajuste ISR no conservó el neto previo.');
  return proyRepartirRetenciones({...f,sueldo,prevision,costo:r(Math.max(0,sueldo-f.incidencias)),neto,
    isr_mensual:{...a,compensar_prevision:compensa||a.delta_isr===0&&a.compensar_prevision,fuente_id:s.id??null,fuente_sha256:s.archivo_sha256??null,revision:s.revision??null,...isrQOrigen(s),sueldo_sin_ajuste:f.sueldo,prevision_sin_ajuste:f.prevision,prevision_origen:previsionOrigen}});
}
function isrQOrigen(s){
  return {origen:s.origen==='PLATAFORMA'?'PLATAFORMA':'NOI',...(s.acumulado_origen?{acumulado_origen:s.acumulado_origen}:{}),...(s.motivo_sin_anual?{motivo_sin_anual:s.motivo_sin_anual}:{}),...(s.importar_anual?{importar_anual:true}:{}),...(s.notas?.length?{notas:s.notas}:{})};
}
/* Aplica el ISR de cada quincena al modelo. La segunda ajusta el sueldo; la primera sólo lo documenta, porque el sueldo ya
   lo trae con el mismo cálculo.
   op.reunir (vista previa): devuelve los demás ya calculados y los pendientes en isr_pendientes; sin esa opción (exportar o
   fotografiar) se detiene y nombra a TODOS. op.guardar: conserva en el servidor los cálculos automáticos usados;
   op.solo (ids): sólo los de esas personas. Sin op.guardar no se escribe nada. */
async function isrQAplicarModelo(modelo,op={}){
  const candidatas=modelo.filas.filter(f=>!f.fin&&periodoPago(f.w)==='QUINCENAL');
  if(!candidatas.length)return modelo;
  const grupos=new Map(),semF=w=>modelo.semDe?.(w)||modelo.sem,clave=w=>{const [desde]=rangoRetencion(w,semF(w));return w.obra_id+'|'+desde;}; // con varios centros, el periodo del centro de cada quien
  for(const f of candidatas){
    const [desde,hasta]=rangoRetencion(f.w,semF(f.w));
    if(desde<'2026-10-01'||!['01','16'].includes(desde.slice(-2)))continue;
    const k=f.w.obra_id+'|'+desde; if(!grupos.has(k))grupos.set(k,{q:isrQQuincena(desde,hasta),datos:{obra_id:f.w.obra_id,desde,hasta,semana:semF(f.w)}});
  }
  // La primera quincena se documenta si se puede; nunca detiene una nómina cuyo sueldo ya trae su ISR.
  const leer=async g=>{try{g.data=await isrQLeer(g.datos);}catch(e){if(g.q.segunda)throw e;g.data=null;}};
  await Promise.all([...grupos.values()].map(leer));
  if(![...grupos.values()].some(g=>g.data&&(g.q.segunda||Array.isArray(g.data.personal))))return modelo;
  let pendientes,porGuardar;
  const aplicar=()=>{
    pendientes=[];porGuardar=new Map();
    return modelo.filas.map(f=>{
      if(f.fin||periodoPago(f.w)!=='QUINCENAL')return f;
      const k=clave(f.w),g=grupos.get(k);if(!g?.data||f.ingreso_por_confirmar)return f;
      const s=g.data.filas.find(x=>x.trabajador_id===f.w.id),p=(g.data.personal||[]).find(x=>x.id===f.w.id),quien=`#${f.w.no_trab} ${fullName(f.w)}`,delta=s?.resultado?.delta_isr??null;
      try{
        const {fuente,nueva,anterior}=isrQElegir(p||f.w,p,g.data,g.q);
        if(!g.q.segunda){const a=isrQCalcular(fuente);if(nueva)porGuardar.set(k,[...(porGuardar.get(k)||[]),fuente]);return {...f,isr_quincena:{...a,fuente_id:fuente.id??null,revision:fuente.revision??null,...isrQOrigen(fuente)}};}
        // Semana terminada: sin permiso para ver la previsión del control interno no se propone un importe sin ella.
        if(op.reservada&&fuente.prevision_reservada){pendientes.push({id:f.w.id,delta,quien,motivo:'incluye previsión que tu cuenta no puede ver',reservada:true,desde:g.q.desde});return f;}
        const out=isrQAplicarFila(f,fuente);if(nueva){porGuardar.set(k,[...(porGuardar.get(k)||[]),fuente]);if(anterior)out.isr_mensual.delta_guardado=anterior.resultado?.delta_isr??null;if(fuente.id&&fuente.renovar)out.isr_mensual.renovar=true;}return out;
      }catch(e){if(g.q.segunda)pendientes.push({id:f.w.id,delta,quien,motivo:e.message.replace(/^#\S+: /,'').replace(/\.$/,''),desde:g.q.desde});return f;}
    });
  };
  let filas=aplicar();
  const detener=()=>{if(pendientes.length&&!op.reunir)throw Error(`${pendientes.length===1?'A 1 persona le':'A '+pendientes.length+' personas les'} falta un ajuste ISR mensual vigente para ${pendientes[0].desde.slice(0,7)}: ${pendientes.map(p=>`${p.quien} (${p.motivo})`).join('; ')}. Revísalo en «ISR mensual quincenal».`);};
  detener();
  if(op.guardar&&porGuardar.size&&puedeEditarTrabajador()){
    for(const [k,todos] of porGuardar){const g=grupos.get(k),xs=op.solo?todos.filter(x=>op.solo.includes(x.trabajador_id)):todos;if(!xs.length)continue;try{await isrQGuardarAutomatico(g.datos.obra_id,g.q,xs);await leer(g);}catch(e){if(g.q.segunda)throw e;}}
    filas=aplicar();detener();
  }
  return {...modelo,...(pendientes.length?{isr_pendientes:pendientes}:{}),filas,items:filas.flatMap(f=>f.items),costo:redondearCentavos(filas.reduce((n,f)=>n+f.costo,0)),neto:redondearCentavos(filas.reduce((n,f)=>n+f.neto,0))};
}
function isrQVistaPendientes(m){
  const xs=(m.isr_pendientes||[]).filter(p=>!p.anual);if(!xs.length)return '';
  return `<div class="fhint" data-isrq-pendientes style="margin-top:10px;border:1px solid var(--red);border-radius:8px;padding:10px 12px;color:var(--txt)"><b style="color:var(--red)">Falta el ISR mensual de ${xs.length} persona${xs.length===1?'':'s'}</b><p style="margin:4px 0">No se puede generar el archivo hasta completarlo. ${xs.length===1?'El importe de esta persona aún no está ajustado':'Los importes de estas personas aún no están ajustados'}${m.filas.length>xs.length?'; los demás ya están calculados':''}.</p><ul style="margin:4px 0 8px 18px">${xs.map(p=>`<li>${esc(p.quien)}: ${esc(p.motivo)}</li>`).join('')}</ul>${puedeEditarTrabajador()?`<button type="button" class="btn dark" onclick="isrQDesdeProyeccion('${esc(xs[0].desde)}')">Revisar en ISR mensual quincenal</button>`:'Lo completa una persona con permiso de captura.'}</div>`;
}
/* Resumen del ISR que trae la proyección y avisos que no detienen el pago. */
function isrQVistaResumen(m){
  const xs=m.filas.map(f=>[f,f.isr_mensual||f.isr_quincena]).filter(([,a])=>a);if(!xs.length)return '';
  const suma=k=>redondearCentavos(xs.reduce((n,[,a])=>n+a[k],0)),quien=([f])=>`#${f.w.no_trab} ${fullName(f.w)}`,sinAnual=xs.filter(([,a])=>a.importar_anual),otros=xs.filter(([,a])=>a.notas?.length||a.saldo_favor>0);
  const cuenta=k=>xs.filter(([,a])=>a.metodo===k).length,metodos=Object.keys(ISRQ_METODOS).filter(cuenta).map(k=>`${ISRQ_METODOS[k].toLowerCase()}: ${cuenta(k)}`).join(' · ');
  const lista=ys=>`<ul style="margin:4px 0 0 18px">${ys.join('')}</ul>`;
  return `<div class="fhint" data-isrq-resumen style="margin-top:10px;border:1px solid var(--border);border-radius:8px;padding:10px 12px;color:var(--txt)"><b>ISR de la quincena · ${xs.length} persona${xs.length===1?'':'s'}: $${money(suma('isr_quincenal'))}</b> (${metodos}). El sueldo registrado incluía $${money(suma('isr_ordinario'))}${xs.some(([f])=>f.isr_mensual)?`; diferencia ${suma('delta_isr')<0?'−':''}$${money(Math.abs(suma('delta_isr')))}`:''}. <button type="button" class="btn" style="padding:3px 9px" onclick="isrQDesdeProyeccion('${esc(xs[0][1].desde)}')">Ver el cálculo</button>
    ${sinAnual.length?`<div style="margin-top:8px;color:var(--amber)"><b>${sinAnual.length===1?'A 1 persona le falta':'A '+sinAnual.length+' personas les faltan'} los acumulados del año para el ajuste anual.</b> Por ahora llevan la retención normal de la quincena: ${esc(sinAnual.map(quien).join(', '))}. Importa su «Desglose de ISR Anual» o márcalos sin ajuste anual en «Ver el cálculo».</div>`:''}
    ${otros.length?lista(otros.map(x=>`<li>${esc(quien(x))}: ${esc([...(x[1].notas||[]),...(x[1].saldo_favor>0?['ya se le retuvo de más: ISR de la quincena $0.00 y saldo a favor de $'+money(x[1].saldo_favor)]:[])].join('; '))}</li>`)):''}</div>`;
}
/* Abre la ventana en la misma quincena y conserva la proyección para volver a ella. */
function isrQDesdeProyeccion(desde){
  let ctx=null;try{ctx={semana:Number(pySemanaSel('py')),periodo:$('py-periodo').value,desde:$('py-d1').value,hasta:$('py-d2').value};}catch(e){}
  return openISRQuincenal(desde,ctx);
}
function isrQHoja(modelo){
  const filas=modelo.filas.filter(f=>f.isr_mensual||f.isr_quincena),rows=[['ISR DE LA QUINCENA'],['NO.','TRABAJADOR','PERIODO','CÁLCULO','BASE GRAVABLE','SUBSIDIO AL EMPLEO','ISR DETERMINADO','ISR YA RETENIDO','ISR DE LA QUINCENA','ISR INCLUIDO EN EL SUELDO','DIFERENCIA ISR','PREVISIÓN ANTERIOR','PREVISIÓN AJUSTADA','NETO A PAGAR','ORIGEN']];
  for(const f of filas){const a=f.isr_mensual||f.isr_quincena,z=isrQResumen(a);rows.push([f.w.no_trab,fullName(f.w),a.desde+' / '+a.hasta,ISRQ_METODOS[a.metodo||'AJUSTADO'],redondearCentavos(z.base),redondearCentavos(z.subsidio),z.total,a.isr_acumulado,a.isr_quincenal,a.isr_ordinario,a.delta_isr,a.prevision_sin_ajuste??f.prevision,f.prevision,f.neto,isrQEtiquetaOrigen(a)+(a.revision?' · revisión '+a.revision:'')]);}
  return filas.length?buildSheet(rows,[ST.title,ST.head,...filas.map(()=>[ST.cellC,ST.cell,ST.cell,ST.cell,...Array(10).fill(ST.money),ST.cell])],[8,38,26,18,...Array(10).fill(18),42],[{s:{r:0,c:0},e:{r:0,c:14}}]):null;
}
function isrQEtiquetaOrigen(s){
  if(s.origen==='PLATAFORMA')return s.acumulado_origen==='NOI'?'Calculado con acumulados de NOI':'Calculado por PLATINUM';
  return 'NOI'+(s.archivo_nombre?' · '+s.archivo_nombre:'');
}

/* ---------- Pantalla «ISR mensual quincenal» ---------- */
/* Quincenas desde octubre de 2026 hasta la siguiente a la de hoy, la más reciente primero. */
function isrQQuincenas(hoy){
  const out=[];let a=2026,m=10,s=false;
  for(let i=0;i<400;i++){
    const d=`${a}-${String(m).padStart(2,'0')}-${s?'16':'01'}`;if(d>hoy&&out[0]>hoy)break;
    out.unshift(d);if(s){m++;if(m>12){m=1;a++;}}s=!s;
  }
  return out;
}
function isrQNombre(desde){
  const q=isrQQuincena(desde),mes=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'][+q.mes.slice(5)-1];
  return `${q.segunda?'2.ª':'1.ª'} quincena de ${mes} de ${q.mes.slice(0,4)}`;
}
async function openISRQuincenal(desde,volver){
  if(!OBRA)return;
  const obra=OBRA.id,hoy=today(),lista=isrQQuincenas(hoy),actual=hoy.slice(0,8)+(hoy.slice(8)>'15'?'16':'01'),fecha=lista.includes(desde)?desde:lista.includes(actual)?actual:lista[0];
  modal(ctrlNav('🧮 ISR mensual quincenal')+`<div class="m-body">${volver?'<p><button type="button" class="btn" onclick="openProyeccion(window._ISRQ?.volver)">← Volver a la proyección</button></p>':''}
    <p style="margin-bottom:12px">PLATINUM calcula solo el ISR de cada quincena con las tarifas oficiales vigentes: en la primera lo proyecta al mes, en la segunda ajusta el mes completo y en la segunda de diciembre ajusta todo el año a quien le corresponde. Entra a la nómina sin que tengas que importar nada.</p>
    <div class="grid"><div><label for="iq-quincena">Quincena</label><select id="iq-quincena" onchange="isrQCargar()">${lista.map(d=>`<option value="${d}"${d===fecha?' selected':''}>${isrQNombre(d)}</option>`).join('')}</select></div>
    ${puedeEditarTrabajador()?'<div><label for="iq-file">Importar «Desglose de ISR» de NOI (opcional)</label><input type="file" id="iq-file" accept=".xls,.xlsx" multiple onchange="isrQLeerArchivo()"></div>':''}</div>
    ${puedeEditarTrabajador()?'<p class="fhint">Acepta el Mensual, el Ajustado y el Anual, uno o varios a la vez; cada archivo se reconoce por su tipo y su periodo. Lo importado manda sobre el cálculo mientras no cambien el sueldo o las incidencias de la persona.</p>':''}<div id="iq-out"></div></div>`,'lg');
  window._ISRQ={obra,volver:volver||null};await isrQCargar();
}
async function isrQCargar(){
  const st=window._ISRQ;if(!st||OBRA?.id!==st.obra||!$('iq-quincena'))return;
  delete st.propuestas;
  try{const q=isrQQuincena($('iq-quincena').value);$('iq-out').innerHTML='<div class="empty"><span class="spin"></span> Calculando…</div>';
    const data=await isrQLeer({obra_id:st.obra,desde:q.desde,hasta:q.hasta});
    if(OBRA?.id!==st.obra||!$('iq-out')||q.desde!==$('iq-quincena').value)return;
    st.data=data;st.q=q;$('iq-out').innerHTML=isrQTabla(data,q);
  }catch(e){if($('iq-out'))$('iq-out').textContent=textoError(e);}
}
function isrQTabla(data,q){
  if(!Array.isArray(data.personal))return '<div class="empty">Actualiza la plataforma para ver el cálculo automático.</div>';
  const editar=puedeEditarTrabajador(),dic=q.diciembre,r=redondearCentavos,tot={isr_quincenal:0,isr_ordinario:0,delta_isr:0},importar=[];
  const filas=data.personal.map(p=>{
    const s=data.filas.find(x=>x.trabajador_id===p.id),boton=(texto,op)=>`<button type="button" class="btn" style="padding:3px 9px" onclick="isrQRecalcular(this,${argJs(p.id)},${op})">${texto}</button>`,nombre=[p.nombres,p.primer_apellido,p.segundo_apellido].filter(Boolean).join(' '),lleva=dic?isrQLlevaAnual(p,p,data,q):null,
      // «No» también para quien la regla deja fuera (pasa de $400,000); si sólo falta su acumulado sigue en «Sí».
      quien=(aplica=lleva?.aplica)=>`<td>${esc(p.no_trab)}</td><td>${esc(nombre)}</td>${dic?`<td>${editar?`<select aria-label="Ajuste anual de ${esc(nombre)}" onchange="isrQMarcarAnual(this,${argJs(p.id)})"><option value="si"${aplica?' selected':''}>Sí</option><option value="no"${aplica?'':' selected'}>No</option></select>`:aplica?'Sí':'No'}</td>`:''}`;
    try{
      const {fuente}=isrQElegir(p,p,data,q),a={...isrQCalcular(fuente),...(fuente.resultado||{})},z=isrQResumen(a),notas=[...(fuente.motivo_sin_anual?[fuente.motivo_sin_anual]:[]),...(fuente.notas||[]),...(a.saldo_favor>0?['saldo a favor de $'+money(a.saldo_favor)+': no se retiene en esta quincena']:[]),...(isrQDeNOI(fuente)&&!isrQImportado(fuente)?['usa el «Mensual» importado en la primera quincena; se quita o recalcula ahí']:[])];
      for(const k in tot)tot[k]=r(tot[k]+a[k]);if(fuente.importar_anual)importar.push('#'+p.no_trab);
      return `<tr>${quien(dic&&lleva.aplica&&!(a.metodo==='MENSUAL'&&fuente.motivo_sin_anual&&!fuente.importar_anual))}<td>${ISRQ_METODOS[a.metodo||'AJUSTADO']}</td><td>$${money(z.base)}</td><td>$${money(z.total)}</td><td>$${money(a.isr_acumulado)}</td><td><b>$${money(a.isr_quincenal)}</b></td><td>$${money(a.isr_ordinario)}</td><td>${a.delta_isr<0?'−':''}$${money(Math.abs(a.delta_isr))}</td><td style="white-space:normal;min-width:260px">${esc(isrQEtiquetaOrigen(fuente))}${notas.length?`<br><small>${esc(notas.join('; '))}</small>`:''}${editar&&isrQImportado(s)?'<br>'+boton('Quitar lo importado','{quitar:true}'):''}</td></tr>`;
    }catch(e){return `<tr>${quien()}<td colspan="7" style="color:var(--red)">${esc(e.message.replace(/^#\S+: /,''))}</td><td>${editar&&s?boton('Recalcular con los datos de hoy','{}'):''}</td></tr>`;}
  });
  return (importar.length?`<div style="background:var(--amber-bg);border-radius:10px;padding:10px 12px;margin-top:10px"><b>Falta el acumulado del año de ${importar.length} persona${importar.length===1?'':'s'}</b> (${esc(importar.join(', '))}). Por ahora llevan la retención normal de la quincena. Importa su «Desglose de ISR Anual» de NOI o, si no les toca, cambia su «Ajuste anual» a No.</div>`:'')
    +ctrlTabla(['No.','Trabajador',...(dic?['Ajuste anual']:[]),'Cálculo',dic?'Base del año o llevada al mes':q.segunda?'Base del mes':'Base llevada al mes','ISR de esa base','Ya retenido','ISR de la quincena','Incluido en el sueldo','Diferencia','Origen y notas'],[...filas,...(data.personal.length?[`<tr><td></td><td><b>Total</b></td><td colspan="${dic?5:4}"></td><td><b>$${money(tot.isr_quincenal)}</b></td><td>$${money(tot.isr_ordinario)}</td><td>${tot.delta_isr<0?'−':''}$${money(Math.abs(tot.delta_isr))}</td><td></td></tr>`]:[])],'Sin personal quincenal en este periodo.')
    +(dic?'<p class="fhint">«Ajuste anual» ya viene marcado: No para quien entró después del 1 de enero y para quien pasa de $400,000 en el año. Cámbialo a quien haga falta; se guarda para este año. En «No» se hace la retención normal de la segunda quincena.</p>':'')
    +(q.segunda?'<p class="fhint">La diferencia se aplica al sueldo de la nómina y la compensa la previsión social, si la persona la tiene; así su neto no cambia.</p>':`<p class="fhint">La primera quincena no cambia el sueldo: ya incluye su ISR. Si NOI retuvo otro importe, ${isrQTextoPrimera(q)}.</p>`);
}
/* En diciembre no hay ajuste del mes: la diferencia de la primera quincena sólo la recoge el anual. */
function isrQTextoPrimera(q){return q.mes.endsWith('-12')?'la diferencia sólo se corrige con el ajuste anual; a quien no lo lleva, la segunda le hace la retención normal':'la diferencia se corrige en el ajuste de la segunda';}
/* Guarda para el año a quién se le hace el ajuste anual y recalcula. */
async function isrQMarcarAnual(sel,id){
  const st=window._ISRQ,q=st?.q,p=st?.data?.personal?.find(x=>x.id===id);if(!p||!q?.diciembre||OBRA?.id!==st.obra||!exigeEdicion())return;
  sel.disabled=true;
  try{
    const {error}=await sb.rpc('control_isr_quincenal',{p_accion:'ANUAL',p_datos:{obra_id:st.obra,desde:q.desde,hasta:q.hasta,trabajador_id:id,aplica:sel.value==='si',confirmado:true}});if(error)throw error;
    toast(`#${p.no_trab}: ${sel.value==='si'?'con':'sin'} ajuste anual.`,'ok');
  }catch(e){toast(typeof textoError==='function'?textoError(e):e.message,'err');}
  await isrQCargar();
}
/* Sustituye lo guardado de una persona por el cálculo de hoy. Con quitar:true deja fuera también los acumulados importados. */
async function isrQRecalcular(btn,id,op){
  return unaVez(btn,async()=>{
    const st=window._ISRQ,p=st?.data?.personal?.find(x=>x.id===id),q=st?.q;if(!p||OBRA?.id!==st.obra||!puedeEditarTrabajador())return;
    try{
      const data=op.quitar?{...st.data,filas:st.data.filas.filter(x=>x.trabajador_id!==id)}:st.data,{fuente}=isrQElegir(p,p,data,q,{recalcular:true});
      if(!confirm(`¿${op.quitar?'Quitar lo importado de NOI y usar':'Usar'} el cálculo de PLATINUM para #${p.no_trab}? ISR de la quincena: $${money(fuente.resultado.isr_quincenal)}.`))return;
      await isrQGuardarAutomatico(st.obra,q,[fuente],{reemplazar:true});toast('ISR recalculado.','ok');await isrQCargar();
    }catch(e){toast(e.message,'err');}
  });
}

/* ---------- Importación de los desgloses de NOI ---------- */
function isrQNormalizar(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');}
function isrQPalabras(s){return String(s||'').split(/\s+/).map(isrQNormalizar).filter(Boolean).sort().join(' ');}
/* Fechas «Del 01/Nov/26 al 15/Nov/26» del encabezado NOI. */
function isrQFechasNOI(texto){
  return [...String(texto||'').matchAll(/(\d{1,2})\/([A-Za-zÁÉÍÓÚáéíóú]+)\/(\d{2,4})/g)].map(m=>{const mes=['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC'].indexOf(isrQNormalizar(m[2]).slice(0,3))+1;
    if(mes<1)throw Error('Mes no reconocido en el periodo del archivo: '+m[2]);return (m[3].length===2?'20':'')+m[3]+'-'+String(mes).padStart(2,'0')+'-'+m[1].padStart(2,'0');});
}
/* Lee los tres tipos de «Desglose de ISR» de NOI y su periodo. NOI escribe el factor de cada renglón con cuatro decimales
   (1.9998) aunque calcula con el del encabezado (1.999781): aquí se toman los días del encabezado y el ISR del periodo.
   Columnas: Mensual 3 gravable, 4 local, 22 ISR; Ajustado 3 acumulado, 4 actual, 5 local, 21 retenido, 22 ISR;
   Anual 3 acumulado con esta quincena, 4 local, 19 subsidio aplicado en el año, 23 retenido, 24 ISR. */
function isrQLeerLibro(wb){
  const out=[];
  for(const nombre of wb.SheetNames){
    const rows=XLSX.utils.sheet_to_json(wb.Sheets[nombre],{header:1,defval:''}),linea=t=>String(rows.find(x=>isrQNormalizar(x[0]).startsWith(t))?.[0]||''),dato=t=>{const m=linea(t).match(/:\s*([\d.]+)\s*$/);return m?Number(m[1]):NaN;};
    const tipo=isrQNormalizar(linea('TIPODECALCULODEISR')).replace('TIPODECALCULODEISR','');
    if(!['MENSUAL','AJUSTADO','ANUAL'].includes(tipo))continue;
    const fechas=isrQFechasNOI(linea('PERIODODEPAGO'));let q=null;try{q=isrQQuincena(fechas[0],fechas[1]);}catch(e){}
    if(fechas.length!==2||!q)throw Error('El desglose no trae el periodo de una quincena completa. Si es de una nómina semanal, impórtalo en «Ajuste anual de ISR semanal».');
    if(q.desde<'2026-10-01')throw Error('El desglose es de una quincena anterior a octubre de 2026.');
    if(tipo==='MENSUAL'&&q.segunda&&!q.diciembre)throw Error(`El desglose «Mensual» del ${isrQFecha(q.desde)} al ${isrQFecha(q.hasta)} es de la segunda quincena sin el ajuste del mes. En NOI genera el «Ajustado».`);
    if(tipo==='AJUSTADO'&&q.diciembre)throw Error('El desglose «Ajustado» no se usa en la segunda quincena de diciembre: ahí va el ajuste anual o la retención normal. En NOI genera el «Anual»; a quien no le toca, déjalo en «Ajuste anual: No».');
    if(tipo==='AJUSTADO'&&!q.segunda)throw Error('El desglose «Ajustado» corresponde a la segunda quincena del mes.');
    if(tipo==='ANUAL'&&!q.diciembre)throw Error('El desglose «Anual» corresponde a la segunda quincena de diciembre.');
    const col=tipo==='MENSUAL'?{t:'GRAVABLEDELPERIODO',isr:22}:tipo==='AJUSTADO'?{t:'GRAVABLEACUMULADO',isr:22}:{t:'GRAVABLEACUMULADO',isr:24};
    const h=rows.findIndex(x=>isrQNormalizar(x[0])==='TRABAJADOR'&&isrQNormalizar(x[3]).startsWith(col.t)&&/^ISR/.test(isrQNormalizar(x[col.isr])));
    if(h<0)throw Error('No se encontraron las columnas del desglose '+tipo.toLowerCase()+'.');
    const factor=dato(tipo==='ANUAL'?'FACTORANUAL':'FACTORMENSUAL');
    if(tipo!=='MENSUAL'&&factor!==1)throw Error(`El archivo usa otro factor ${tipo==='ANUAL'?'anual':'mensual'} (${factor||'sin dato'}). Debe revisarse antes de aplicar el ajuste.`);
    const dias=dato('DIASDELANOMINA')||NaN,mes=dato('DIASDELMES')||NaN;
    if(tipo==='MENSUAL'&&!(factor>1))throw Error('El desglose mensual no trae un factor mensual válido.');
    const filas=[];
    for(let i=h+1;i<rows.length;i++){
      const x=rows[i],n=(c,t)=>isrQNumero(x[c],t+' en la fila '+(i+1));if(!String(x[0]).trim()&&!x[1])continue;
      if(!/^\d+$/.test(String(x[0]).trim()))continue; // totales y leyendas al pie
      const f={fila:i+1,no_trab:Number(x[0]),nombre:String(x[1]).trim(),sd:n(2,'el salario diario'),isr_noi_raw:Number(x[col.isr])};
      if(x[col.isr]===''||!Number.isFinite(f.isr_noi_raw))throw Error('Falta o es inválido el ISR del periodo en la fila '+(i+1)+'.');
      if(tipo==='MENSUAL')Object.assign(f,{gravable_actual:n(3,'el gravable del periodo'),impuesto_local:n(4,'el impuesto local')});
      else if(tipo==='AJUSTADO')Object.assign(f,{gravable_acumulado:n(3,'el gravable acumulado'),gravable_actual:n(4,'el gravable actual'),impuesto_local:n(5,'el impuesto local'),isr_acumulado:n(21,'el ISR previo')});
      else Object.assign(f,{gravable_total:n(3,'el gravable acumulado'),impuesto_local:n(4,'el impuesto local'),subsidio_acumulado:n(19,'el subsidio aplicado'),isr_acumulado:n(23,'el ISR acumulado')});
      filas.push(f);
    }
    if(!filas.length)throw Error('El desglose no trae trabajadores.');
    if(new Set(filas.map(f=>f.no_trab)).size!==filas.length)throw Error('El desglose trae trabajadores repetidos.');
    out.push({tipo,q,dias,mes,filas});
  }
  if(!out.length)throw Error('El archivo no es un «Desglose de ISR» de NOI (Tipo de cálculo Mensual, Ajustado o Anual).');
  return out;
}
/* Cruza el desglose con el personal del centro y comprueba cada renglón con la tarifa oficial. Lo que no cuadra no detiene
   a los demás: queda en «omitidas» con su motivo. */
function isrQProponer(d,data){
  const r=redondearCentavos,q=d.q,filas=[],omitidas=[],personal=data.personal||[],vienen=new Set();
  for(const x of d.filas){
    const quien=`#${x.no_trab} ${x.nombre}`,fuera=m=>omitidas.push({quien,motivo:m,fila:x.fila});
    const ps=personal.filter(p=>Number(p.no_trab)===x.no_trab&&isrQPalabras([p.nombres,p.primer_apellido,p.segundo_apellido].join(' '))===isrQPalabras(x.nombre));
    if(ps.length!==1){fuera('su número y nombre no corresponden a una persona quincenal de este centro');continue;}
    const p=ps[0];vienen.add(p.id);if(Number(p.sd)!==x.sd){fuera(`su salario diario es $${money(x.sd)} en NOI y $${money(p.sd)} en PLATINUM`);continue;}
    try{
      const perfil=perfilNominaQuincenal(p),auto=isrQAutomatico(p,p,{...data,filas:[],primera:data.primera},q),notas=[];
      if(d.tipo==='MENSUAL'&&(Math.abs(d.dias-perfil.dias_fiscales)>.0001||Math.abs(d.mes-perfil.divisor_isr)>.0001)){fuera(`el archivo usa ${d.dias} días de nómina y ${r(d.mes)} del mes; el centro está configurado con ${perfil.dias_fiscales} y ${r(perfil.divisor_isr)}`);continue;}
      const comun={trabajador_id:p.id,no_trab:p.no_trab,nombre:x.nombre,sd:x.sd,desde:q.desde,hasta:q.hasta,metodo:d.tipo,origen:'NOI',impuesto_local:x.impuesto_local,isr_noi_raw:x.isr_noi_raw,dias_subsidio:30.4,perfil:perfil.codigo};
      let f;
      if(d.tipo==='ANUAL'&&p.anual_aplica===false){fuera('está marcado sin ajuste anual; cámbialo a «Sí» si quieres usar el de NOI');continue;}
      // El Mensual de la segunda de diciembre puede traer a todos: no quita el anual a quien lo lleva ni borra sus acumulados.
      if(d.tipo==='MENSUAL'&&q.diciembre){
        const noi=isrQAnualNOI(p,data);
        let hoy;try{hoy=isrQElegir(p,p,data,q).fuente;}catch(e){hoy=(data.filas||[]).find(f=>f.trabajador_id===p.id);} // terminada y con datos distintos: vale lo guardado
        if(noi&&p.anual_aplica!==false||hoy?.metodo==='ANUAL'){fuera(`${noi?'ya tiene importado su Anual':'PLATINUM le hace el ajuste anual con sus acumulados'}; si no le toca, cambia su «Ajuste anual» a No e importa otra vez el Mensual`);continue;}
        if(noi)comun.noi_anual=noi;
      }
      if(d.tipo==='MENSUAL')f={...comun,gravable_acumulado:0,isr_acumulado:0,gravable_actual:x.gravable_actual,isr_ordinario:auto.isr_ordinario,dias_fiscales:perfil.dias_fiscales,divisor_isr:perfil.divisor_isr};
      else if(d.tipo==='AJUSTADO')f={...comun,gravable_acumulado:x.gravable_acumulado,isr_acumulado:x.isr_acumulado,gravable_actual:x.gravable_actual,isr_ordinario:auto.isr_ordinario};
      else{const previo=r(x.gravable_total-auto.gravable_actual);if(previo<0){fuera('su gravable acumulado del año es menor que el de la quincena');continue;}
        f={...comun,gravable_acumulado:previo,isr_acumulado:x.isr_acumulado,subsidio_acumulado:x.subsidio_acumulado,gravable_actual:auto.gravable_actual,isr_ordinario:auto.isr_ordinario};
        // El Anual sólo trae el total del año: se guarda con qué quincena se separó, para avisar si después cambia.
        f.noi_anual={gravable_acumulado:previo,isr_acumulado:x.isr_acumulado,subsidio_acumulado:x.subsidio_acumulado,impuesto_local:x.impuesto_local,gravable_quincena:auto.gravable_actual};}
      const noi=r(Math.max(0,x.isr_noi_raw));let a=null;
      for(const criterio of [perfil.criterio_limite_inferior,'TARIFA_SAT']){const z=isrQCalcular({...f,criterio_limite_inferior:criterio});if(!a)a=z;if(Math.abs(z.isr_quincenal-noi)<=.0101){f.criterio_limite_inferior=criterio;a=z;break;}}
      if(!f.criterio_limite_inferior){fuera(`NOI retiene $${money(noi)} y con la tarifa oficial salen $${money(a.isr_quincenal)}`);continue;}
      if(d.tipo!=='ANUAL'&&r(x.gravable_actual)!==auto.gravable_actual)notas.push(`NOI gravó $${money(x.gravable_actual)} y PLATINUM $${money(auto.gravable_actual)}: revisa faltas, premios o sueldo de la quincena`);
      const queda=r((Number(p.sal_semanal)||0)-(p.incidencias||[]).reduce((n,i)=>n+(Number(i.monto)||0),0));
      if(d.tipo==='ANUAL'&&queda>0&&r(queda-a.delta_isr)<0)notas.push(`el ajuste anual le retiene $${money(a.isr_quincenal)} y en esta quincena no le alcanza: cambia su «Ajuste anual» a No o revísalo con contabilidad`);
      if(notas.length)f.notas=notas;
      filas.push({fila:f,resultado:a,notas});
    }catch(e){fuera(e.message);}
  }
  const faltan=personal.filter(p=>!vienen.has(p.id));
  return {tipo:d.tipo,q,filas,omitidas,faltan,vienen:[...vienen],ausentes:isrQAusentes(faltan,data,q)};
}
/* Qué ISR llevarán en diciembre quienes no vienen en el archivo. */
function isrQAusentes(faltan,data,q){
  const x={noi:[],anual:[],acumulado:[],normal:[]};if(!q.diciembre)return x;
  for(const p of faltan){
    let f=null;try{f=isrQElegir(p,p,data,q).fuente;}catch(e){}
    if(f?.metodo==='ANUAL')x[isrQDeNOI(f)?'noi':'anual'].push({p,isr:f.resultado?.isr_quincenal??0});
    else x[f?.importar_anual?'acumulado':'normal'].push({p});
  }
  return x;
}
/* Varios archivos a la vez (un registro patronal en cada uno, o Mensual y Anual de la misma quincena). «No vienen» sale una
   sola vez por quincena, y quien está en el Anual no se guarda también con el Mensual. */
function isrQJuntarPropuestas(ps){
  ps.sort((a,b)=>a.q.desde!==b.q.desde?(a.q.desde<b.q.desde?-1:1):Number(a.tipo==='ANUAL')-Number(b.tipo==='ANUAL'));
  for(const desde of new Set(ps.map(p=>p.q.desde))){
    const xs=ps.filter(p=>p.q.desde===desde),anual=new Set(xs.filter(p=>p.tipo==='ANUAL').flatMap(p=>p.filas.map(x=>x.fila.trabajador_id))),vienen=new Set(xs.flatMap(p=>p.vienen));
    for(const p of xs){
      if(p.tipo!=='ANUAL')p.filas=p.filas.filter(({fila:f})=>!anual.has(f.trabajador_id)||void p.omitidas.push({quien:`#${f.no_trab} ${f.nombre}`,motivo:'también viene en el Anual, que es el que se guarda',fila:f.fila}));
      p.faltan=p===xs.at(-1)?p.faltan.filter(w=>!vienen.has(w.id)):[];
      p.ausentes=isrQAusentes(p.faltan,p.data,p.q);
    }
  }
  return ps;
}
async function isrQLeerArchivo(){
  const st=window._ISRQ,files=[...($('iq-file')?.files||[])];if(!st||!files.length||!puedeEditarTrabajador())return;
  const errores=[],propuestas=[];$('iq-out').innerHTML='<div class="empty"><span class="spin"></span> Leyendo…</div>';
  for(const file of files){
    try{const bytes=await file.arrayBuffer(),hash=await sha256Hex(new Uint8Array(bytes));
      for(const d of isrQLeerLibro(XLSX.read(bytes,{type:'array'}))){
        const data=await isrQLeer({obra_id:st.obra,desde:d.q.desde,hasta:d.q.hasta});if(!Array.isArray(data.personal))throw Error('Actualiza la plataforma para importar.');
        const nueva=isrQProponer(d,data),antes=new Set(propuestas.filter(p=>p.q.desde===d.q.desde&&p.tipo===d.tipo).flatMap(p=>p.vienen)),repetidos=data.personal.filter(p=>nueva.vienen.includes(p.id)&&antes.has(p.id));
        if(repetidos.length)throw Error('otro archivo de esta selección, del mismo tipo y periodo, ya trae a '+repetidos.map(p=>'#'+p.no_trab).join(', '));
        propuestas.push({...nueva,data,archivo_nombre:file.name,archivo_sha256:hash});
      }
    }catch(e){errores.push(file.name+': '+(typeof textoError==='function'?textoError(e):e.message));}
  }
  if(OBRA?.id!==st.obra||!$('iq-out'))return;
  isrQJuntarPropuestas(propuestas);st.propuestas=propuestas;$('iq-file').value='';
  $('iq-out').innerHTML=errores.map(e=>`<p style="color:var(--red)">${esc(e)}</p>`).join('')+propuestas.map(isrQVistaPropuesta).join('')
    +(propuestas.some(p=>p.filas.length)?`<div style="display:flex;gap:8px;margin-top:12px"><button class="btn primary" id="iq-confirmar" onclick="isrQConfirmar()">Guardar ${[...new Set(propuestas.filter(p=>p.filas.length).map(p=>p.q.desde))].map(d=>`${propuestas.filter(p=>p.q.desde===d).reduce((n,p)=>n+p.filas.length,0)} de la ${isrQNombre(d)}`).join(' y ')}</button><button type="button" class="btn" onclick="isrQCargar()">Cancelar</button></div>`:'<p><button type="button" class="btn" onclick="isrQCargar()">Volver al cálculo</button></p>');
}
function isrQVistaPropuesta(p){
  const anual=p.tipo==='ANUAL',lista=(xs,texto)=>xs.length?`<p class="fhint">No vienen en el archivo; ${texto}: ${esc(xs.map(x=>nombre(x.p)+(x.isr!=null?' $'+money(x.isr):'')).join(', '))}.</p>`:'',nombre=w=>`#${w.no_trab} ${[w.nombres,w.primer_apellido,w.segundo_apellido].filter(Boolean).join(' ')}`;
  return `<section data-isrq-propuesta="${p.tipo}" style="margin-top:12px"><b>${ISRQ_METODOS[p.tipo]} · ${isrQNombre(p.q.desde)}</b> <span class="fhint">${esc(p.archivo_nombre)}</span>
    <p class="fhint">${p.filas.length} persona${p.filas.length===1?'':'s'} con el mismo ISR en NOI y en la tarifa oficial.${!p.q.segunda?` El sueldo de la primera no cambia. Si NOI retuvo otro importe, ${isrQTextoPrimera(p.q)}.`:' La diferencia se aplicará al sueldo de esta quincena.'}</p>
    ${ctrlTabla(['No.','Trabajador',anual?'Gravable del año':p.tipo==='AJUSTADO'?'Gravable del mes':'Gravable de la quincena',anual?'ISR del año':'ISR del mes','Ya retenido','ISR en NOI','ISR con la tarifa','Incluido en el sueldo','Diferencia','Notas'],p.filas.map(({fila:f,resultado:a,notas})=>`<tr><td>${esc(f.no_trab)}</td><td>${esc(f.nombre)}</td><td>$${money(anual?a.base_anual:p.tipo==='AJUSTADO'?a.base_mensual:f.gravable_actual)}</td><td>$${money(isrQResumen(a).total)}</td><td>$${money(a.isr_acumulado)}</td><td>$${money(redondearCentavos(Math.max(0,f.isr_noi_raw)))}</td><td>$${money(a.isr_quincenal)}</td><td>$${money(a.isr_ordinario)}</td><td>${a.delta_isr<0?'−':''}$${money(Math.abs(a.delta_isr))}</td><td style="white-space:normal;min-width:120px">${esc(notas.join('; '))}</td></tr>`),'Ningún renglón se puede guardar.')}
    ${p.omitidas.length?`<p style="color:var(--red)">No se guardarán: ${esc(p.omitidas.map(o=>`${o.quien} (${o.motivo})`).join('; '))}.</p>`:''}
    ${p.q.diciembre?lista(p.ausentes.noi,'conservan su ajuste anual ya importado')+lista(p.ausentes.anual,'PLATINUM les hará el ajuste anual con sus acumulados (cambia «Ajuste anual» a No si no les toca)')+lista(p.ausentes.acumulado,'llevan la retención normal mientras no se importe su acumulado del año')+lista(p.ausentes.normal,'llevan la retención normal de la quincena')
      :lista(p.faltan.map(p=>({p})),'PLATINUM los calcula')}</section>`;
}
async function isrQConfirmar(){
  const st=window._ISRQ,xs=(st?.propuestas||[]).filter(p=>p.filas.length),btn=$('iq-confirmar');if(!xs.length||!btn||btn.disabled)return;
  btn.disabled=true;let guardadas=0;
  try{
    if(OBRA?.id!==st.obra)throw Error('Cambió el centro. Vuelve a importar.');
    for(const p of xs){
      const {data,error}=await sb.rpc('control_isr_quincenal',{p_accion:'GUARDAR',p_datos:{obra_id:st.obra,desde:p.q.desde,hasta:p.q.hasta,archivo_nombre:p.archivo_nombre,archivo_sha256:p.archivo_sha256,filas:p.filas.map(x=>x.fila),confirmado:true}});
      if(error)throw Error(`${isrQNombre(p.q.desde)}: ${error.message}`);guardadas+=p.filas.length;if(data?.segunda_autorizada)toast(`La segunda quincena de ese mes ya está autorizada y no cambió. Si el ISR debe corregirse, pide su reapertura.`,'err');
    }
    toast(`Se guardó el ISR de ${guardadas} renglón(es). Prepara nuevamente las fotografías abiertas.`,'ok');$('iq-quincena').value=xs.at(-1).q.desde;await isrQCargar();
  }catch(e){toast((guardadas?`Se guardaron ${guardadas}; lo demás no: `:'')+e.message,'err');}finally{if($('iq-confirmar'))$('iq-confirmar').disabled=false;}
}
