/* ================= AJUSTE DE SALARIOS (29/12/2026) =================
   Salario nuevo de cada persona de un centro: al mínimo de su puesto (CONASAMI, módulo 112), con pesos de más, en porcentaje o
   escrito a mano; a una persona, a las marcadas o a toda la lista. De aquí salen el TXT de incremento de salarios de NOI, las
   modificaciones de salario de IDSE (111) y, cuando ya rige, el cambio en las fichas.
   El ajuste es un borrador compartido: config «salarios_plan_<centro>» = {v, vigencia, personas, noi, txt, aplicados, idse, fechas}.
     personas[id]={sd,de,sdi_de,sdi?,t,a?,q?} sd: salario nuevo; de/sdi_de: los de su ficha antes del cambio; sdi: sólo si se escribió a
                                         mano; t: cuándo se escribió; a: el aumento anterior de este ajuste, ya en su ficha;
                                         q: su ficha cambió por otro lado mientras se ajustaba
     noi[id]={s,f,t,d?,i?,ap?,no?,c?}       s: salario que tiene NOI mientras su ficha diga s o alguno de f (null: no se sabe); t: cuándo
                                         se anotó; d: cuándo se descargó el TXT que se contestó; i: lo confirmó alguien; ap: día en que la ficha cambió sin que NOI lo tuviera;
                                         no: número con que salió, si ya era otro al contestar; c: número al que NOI se lo sumó
     txt={f,por,x:{id:[base,nuevo,ficha,número]}}  último TXT descargado, hasta que se diga si se importó
     aplicados[id]=[{sd,sdi,desde,t,ap}]  aumentos ya puestos en la ficha: IDSE los presenta con la fecha en que rigen, no con la
                                         del día en que se aplicaron, aunque el ajuste ya se haya vaciado
     idse[id]=[{sdi,fecha,t}]             con qué SDI y fecha salió en cada DISPMAG: dice de qué importe es el acuse que se archiva después
     fechas=[...]                         fechas en que este mismo ajuste regía antes de cambiarle «Rige desde»
   NOI no recibe el salario nuevo: recibe los pesos que le suma al que tiene. Por eso lo que NOI ya tiene se guarda aparte: vaciar el
   ajuste, aplicarlo a las fichas o que otra persona cambie un salario no lo borra. */
(function(root){
 'use strict';
 const CLAVE='salarios_plan_',POR_PAGINA=100,CAMBIO_TABLA='2027-01-01',TOPE=99999;
 const COLS='id,obra_id,no_trab,primer_apellido,segundo_apellido,nombres,puesto,estatus,sd,sdi,sal_semanal,periodo_pago,fecha_alta,fecha_reingreso,registro_patronal,prima_rt,updated_at';
 /* Encabezado y renglones de «IncrementoSalario.txt», el ejemplo que instala NOI 11: tabulador, CRLF y dd/mm/aaaa. Tipo 1 =
    porcentaje, 2 = pesos que se suman (en su ejemplo son 54 y 65 en 2018, menos que el mínimo de entonces: no es el salario). */
 const ENCABEZADO=['Clave de trabajador ','Tipo de incremento','Cantidad o porcentaje','Fecha inicio'],EN_PESOS='2';
 const cent=v=>Math.round((Number(v)+Number.EPSILON)*100)/100,igual=(a,b)=>a!=null&&b!=null&&Math.abs(Number(a)-Number(b))<.005;
 const dmy=f=>f?f.slice(8,10)+'/'+f.slice(5,7)+'/'+f.slice(0,4):'',normal=t=>root.PLATINUM_PUESTOS.normal(t),mxn=v=>'$'+money(v);

 /* ---------- Cálculo (sin pantalla ni red) ---------- */
 /* En noviembre y diciembre se prepara el 1 de enero; en enero sigue siendo ese día; después, hoy. */
 function vigenciaInicial(hoy){const a=Number(hoy.slice(0,4)),m=hoy.slice(5,7);return m>'10'?(a+1)+'-01-01':m==='01'?a+'-01-01':hoy;}
 function minimoDe(puesto,fecha,guardados={}){
  const C=root.PLATINUM_COMPARADOR,o=C.oficioDe(normal(String(puesto||'').trim()||'SIN PUESTO'),guardados),k=fecha<CAMBIO_TABLA?'antes':'nuevo';
  return {oficio:o.oficio,dudoso:o.dudoso,minimo:o.oficio[k],general:C.TABLA[0][k]};
 }
 const ingresoDe=w=>String(w.fecha_reingreso||w.fecha_alta||'').slice(0,10);
 const sdiLey=(w,sd,fecha)=>Number(sdiInicialSugerido(sd,ingresoDe(w),fecha));
 function netoEn(w,sd,sdi,fecha,motivo){
  try{
   const x={...w,sd,sdi},q=periodoPago(w)==='QUINCENAL'?calendarioNominaQuincenal(fecha,fecha):null;
   return cent(nominaPeriodo(x,{faltas:0,...(q?{desde:q.desde,hasta:q.hasta}:{fecha})}).neto);
  }catch(e){motivo?.(String(e?.message||''));return null;}
 }
 /* La ficha es la que vio el ajuste o ya tiene el salario nuevo. */
 const vale=(p,ficha)=>igual(p.de,ficha)||igual(p.sd,ficha);
 const enFicha=(p,ficha)=>!!p&&igual(p.sd,ficha)&&!igual(p.de,ficha);
 /* Salario nuevo de una persona, a partir de lo que gana hoy. null = queda fuera del ajuste. Si su ficha ya tiene el aumento de este
    ajuste, otro empieza desde ahí y «a» guarda el anterior, por si se quita. */
 function poner(p,w,sd){
  const ficha=cent(w.sd),ya=enFicha(p,ficha),sigue=p&&igual(p.de,ficha),q=!!p&&(!!p.q||!vale(p,ficha)),a=ya?{sd:p.sd,de:p.de,sdi_de:p.sdi_de,...(p.sdi!=null?{sdi:p.sdi}:{}),t:p.t}:sigue?p.a:null;
  if(sigue&&igual(cent(sd),p.sd))return p; // el mismo salario: conserva su SDI escrito a mano
  if(igual(cent(sd),ficha))return ya?p:p?.a&&igual(p.a.sd,ficha)?p.a:null;
  return {sd:cent(sd),de:ficha,sdi_de:sigue?p.sdi_de:Number(w.sdi)||null,t:new Date().toISOString(),...(a?{a}:{}),...(q?{q}:{})};
 }
 /* Lo que NOI tiene se sabe mientras la ficha no cambie por otro lado. */
 const ahora=()=>new Date().toISOString(),conoce=(e,ficha)=>e.s!=null&&[e.s,...e.f].some(v=>igual(v,ficha)),distintos=xs=>[...new Set(xs.filter(v=>v!=null).map(cent))];
 /* Lo último que otros centros anotaron de cada persona: quien cambia de centro trae allá lo que se mandó a NOI. Un TXT sin contestar
    pesa más que lo anotado en su mismo centro. */
 function deOtros(configs,ids){
  const r={};
  for(const {centro,noi,txt} of configs)for(const id of ids){
   const e=noi?.[id],x=txt?.x?.[id];if(!e&&!x)continue;
   const o=x?{centro,pend:true,s:x[0],nuevo:x[1],t:[txt.f||'',e?.t||''].sort()[1]}:{centro,s:e.s,t:e.t||'',...(e.d?{d:e.d}:{})};if(!r[id]||r[id].t<o.t)r[id]=o;
  }
  return r;
 }
 /* Vale lo más reciente. otro: lo anotó otro centro y no coincide con su ficha, así que se pregunta. También si aquí se anotó algo entre
    que el otro centro descargó su TXT y contestó, o al revés: no se sabe qué fue primero. */
 function enNoi(id,ficha,noi,o){
  const e=noi?.[id];if(!o||e&&(e.d||e.t||'')>=o.t)return {e,otro:null};
  return {e:null,otro:o.pend||o.s==null||e&&(e.t||'')>(o.d||o.t)||!igual(o.s,ficha)?o:null};
 }
 /* NOI le sumó el aumento a ese número: si hoy es otro, pudo caerle a otra persona. */
 const otroNumero=(e,no)=>e?.c!=null&&Number(no)!==e.c,textoNumero=(antes,hoy)=>'Salió en el TXT con el #'+antes+' y ahora es el #'+(hoy??'—')+': revisa en NOI a quién se le sumó';
 const textoOtro=o=>o.pend?'Va en un TXT de NOI de '+o.centro+', de '+mxn(o.s)+' a '+mxn(o.nuevo)+', y falta contestar allá si se importó':o.s==null?'En '+o.centro+' quedó sin saberse cuánto tiene en NOI':'En '+o.centro+' quedó anotado que en NOI tiene '+mxn(o.s);
 /* Se contestó si el TXT se importó: rechazadas = a quienes no se les sumó; null = no se importó. A ésas les queda en NOI lo que
    tenían al descargarlo. claves: número de hoy; si salió con otro, el aumento pudo caerle a otra persona. Si después su ficha
    cambió por otro lado (e no parte de esa base), sus valores no cuentan; y si se anotó que no se sabe, contestar no lo aclara. A quien
    NOI no aceptó ya no se le da por confirmado. */
 function trasTxt(noi,txt,rechazadas,claves=new Map(),t=ahora()){
  const n={...noi};
  for(const [id,[base,nuevo,ficha,clave]] of Object.entries(txt.x)){
   const e=noi[id],entro=!!rechazadas&&!rechazadas.has(id);if(e&&e.s==null&&(e.t||'')>(txt.f||''))continue;
   if(entro&&clave!=null&&claves.has(id)&&claves.get(id)!==clave){n[id]={s:null,f:[],t,d:txt.f,no:clave};continue;}
   n[id]={s:entro?nuevo:base,f:distintos([...(e&&igual(e.s,base)?e.f:[]),ficha]),t,d:txt.f,...(e?.ap&&!entro?{ap:e.ap}:{}),...(entro||e?.i&&!rechazadas?{i:1}:{}),...(entro&&clave!=null?{c:clave}:e?.c!=null?{c:e.c}:{})};
  }
  return n;
 }
 /* Antes de cambiar fichas: NOI se queda con lo que tenía, aunque la ficha ya diga el salario nuevo. Si su ficha había
    cambiado por otro lado ya no se sabe cuánto tiene, y se sigue preguntando. */
 function trasFichas(noi,van,hoy,t=ahora()){
  const n={...noi};
  for(const r of van)if(!igual(r.ficha,r.nuevo)){
   const {e,otro}=enNoi(r.id,r.ficha,noi,r.o);if(otro)continue;
   if(e?!conoce(e,r.ficha):r.ajena){n[r.id]={s:null,f:[],t,...(e?.no!=null?{no:e.no}:{})};continue;}
   const {d,...antes}=e||{s:r.de};n[r.id]={...antes,f:distintos([r.ficha,r.nuevo]),t,ap:e?.ap&&!igual(e.s,r.ficha)?e.ap:hoy};
  }
  return n;
 }
 /* Con las fichas de ahora a la vista ya no hacen falta sus valores anteriores: si una vuelve a alguno, fue por otro lado. */
 const cenir=(noi,filas)=>{const n={...noi};for(const r of filas){const e=n[r.id];if(e&&conoce(e,r.ficha))n[r.id]={...e,f:[r.ficha]};}return n;};
 /* Lo que NOI tiene según lo contestado en su ventana: respuesta 'no', 'si', 'parte' (con rechazadas) o 'nada'; dichos: id → salario. */
 function segun(noi,txt,{respuesta,rechazadas=new Set(),dichos=new Map()},filas,t=ahora()){
  const n=respuesta==='nada'?{...noi}:trasTxt(noi,txt,respuesta==='no'?null:respuesta==='si'?new Set():rechazadas,new Map(filas.map(r=>[r.id,Number(r.no)])),t);
  for(const r of filas)if(dichos.has(r.id))n[r.id]={s:dichos.get(r.id),f:[r.ficha],t,i:1};
  return cenir(n,filas);
 }
 /* Al empezar otro ajuste sólo hace falta recordar a quien tiene en NOI algo distinto de su ficha, o en otro centro algo distinto. */
 function depurar(noi,fichas,otros={}){
  const f=new Map(fichas.map(w=>[w.id,Number(w.sd)>0?cent(w.sd):null])),no=new Map(fichas.map(w=>[w.id,w.no_trab]));
  return Object.fromEntries(Object.entries(noi||{}).filter(([id,e])=>!f.has(id)||!igual(e.s,f.get(id))||otros[id]||otroNumero(e,no.get(id))));
 }
 /* Aumentos en la ficha: se recuerdan los tres últimos de cada persona, medio año. */
 function anotarAplicados(aplicados,van,desde,t=ahora()){
  const lim=new Date(Date.parse(t)-183*864e5).toISOString(),n={};
  for(const [id,xs] of Object.entries(aplicados||{})){const q=xs.filter(h=>h.ap>lim);if(q.length)n[id]=q;}
  for(const r of van)if(!(n[r.id]||[]).some(h=>h.t===r.p.t&&h.sdi===r.sdi))n[r.id]=[...(n[r.id]||[]),{sd:r.nuevo,sdi:r.sdi,desde,t:r.p.t||t,ap:t}].slice(-3);
  return n;
 }
 /* Alguien más ya puso aumentos de este ajuste en las fichas: la fecha en que rigen no se mueve, cambiaría lo que ya se presentó. */
 const fechaFija=a=>Object.entries(a?.personas||{}).some(([id,p])=>(a.aplicados?.[id]||[]).some(h=>(igual(h.sd,p.sd)||igual(h.sd,p.a?.sd))&&h.desde===a.vigencia));
 /* Un renglón: lo que tiene, lo que tendrá y qué falta revisar. errores: no va a NOI, a IDSE ni a su ficha. */
 function renglon(w,p,x){
  const m=minimoDe(w.puesto,x.vigencia,x.guardados),ficha=Number(w.sd)>0?cent(w.sd):null,ingreso=ingresoDe(w),errores=[],avisos=[],o=x.otros?.[w.id],{e,otro}=enNoi(w.id,ficha,x.noi,o),iguales4=(a,b)=>Math.abs(Number(a)-Number(b))<.00005;
  // Si la ficha tiene otro valor que puso este mismo ajuste (lo aplicó otra persona mientras se corregía), el aumento parte de ése.
  const ve=!!p&&vale(p,ficha),ok=!p||ve||!!e&&conoce(e,ficha),de=ve?p.de:ficha,nuevo=p?p.sd:ficha,sube=!!p&&!igual(nuevo,de),fechaNeto=[x.hoy,x.vigencia].sort()[1];
  const r={w,p,id:w.id,no:w.no_trab,nombre:fullName(w),puesto:w.puesto||'SIN PUESTO',...m,ficha,de,nuevo,sube,vencido:!ok,aumento:de==null?null:cent(nuevo-de),pct:de>0?(nuevo/de-1)*100:null,errores,avisos,o,otro};
  // encima: ya tiene otro aumento de este ajuste en su ficha y se capturó uno más. faltaNoi: NOI no tiene (o no se sabe) lo que dice su ficha.
  r.encima=!!p?.a&&igual(p.a.sd,ficha);r.ajena=r.encima||!!p?.q;r.faltaNoi=!!otro||!e||!conoce(e,ficha)||otroNumero(e,w.no_trab)||e.s<ficha-.004;
  r.sdiAntes=ve?p.sdi_de:Number(w.sdi)||null;
  // Ya aplicado, manda el SDI de su ficha si alguien lo corrigió ahí, salvo que después se haya escrito otro aquí.
  const suyo=!p?r.sdiAntes:p.sdi??sdiLey(w,nuevo,x.vigencia),h=(x.aplicados?.[w.id]||[]).at(-1);
  r.sdiFicha=enFicha(p,ficha)&&Number(w.sdi)>0&&![p.sdi_de||0,suyo].some(v=>iguales4(w.sdi,v))&&(p.sdi==null||!!h&&(p.t||'')<=h.ap);
  r.sdiPropio=!!p&&p.sdi!=null&&!r.sdiFicha;r.sdi=r.sdiFicha?Number(w.sdi):suyo;
  let sinNeto='';r.neto=!p?Number(w.sal_semanal)||null:netoEn(w,nuevo,r.sdi,fechaNeto,m=>sinNeto=m);
  r.falta=nuevo!=null&&nuevo<m.minimo?cent(m.minimo-nuevo):0;
  if(ficha==null)errores.push('Su ficha no tiene salario diario: captúralo ahí');
  else if(!ok)errores.push('Su ficha cambió a '+mxn(ficha)+' después de este ajuste: vuelve a escribir su salario nuevo y presiona Enter');
  else if(p){
   if(nuevo<ficha)errores.push('Es menos que los '+mxn(ficha)+' que gana: para bajarlo, corrige su ficha y NOI');
   if(nuevo<m.general)errores.push('Es menos que el salario mínimo de '+mxn(m.general));
   else if(sube&&nuevo<m.minimo)avisos.push('Es menos que el mínimo de su oficio, '+mxn(m.minimo));
   if(ingreso>=x.vigencia)errores.push('Ingresa el '+dmy(ingreso)+', cuando ya rige: su salario se corrige en su ficha');
   if(r.sdiPropio&&p.sdi<nuevo)errores.push('El SDI no puede ser menos que el salario');
   if(r.neto==null)avisos.push('No se puede aplicar a su ficha porque falta su neto. '+(sinNeto||'Revisa su SDI y su periodo de pago'));
   if(r.pct>50)avisos.push('Sube '+r.pct.toFixed(0)+' %: revisa que no sobre un dígito');
   const f0=r.sdiAntes/de,f1=r.sdi/nuevo;
   if(!ingreso)avisos.push('Sin fecha de ingreso: su SDI va con 12 días de vacaciones. Captúrala en su ficha');
   if(r.sdiFicha){const ley=sdiLey(w,nuevo,x.vigencia);if(Math.abs(ley-r.sdi)>=.005)avisos.push('A IDSE va el SDI de su ficha; el calculado son '+mxn(ley));}
   else if(r.sdiPropio){const ley=sdiLey(w,nuevo,x.vigencia);if(Math.abs(ley-p.sdi)>=.005)avisos.push('SDI escrito a mano; por ley serían '+mxn(ley));}
   else if(r.sdiAntes&&Math.abs(f1-f0)>.0002)avisos.push('Su factor de integración pasa de '+f0.toFixed(4)+' a '+f1.toFixed(4)+': compáralo con NOI');
   r.pactado=sube&&igual(ficha,de)&&Number(w.sal_semanal)>0&&![x.hoy,...(x.antes??=vigenciasAnterioresNeto(x.hoy))].some(f=>{const n=netoEn(w,ficha,Number(w.sdi)||sdiLey(w,ficha,f),f);return n==null||Math.abs(n-w.sal_semanal)<=1;});
   if(r.pactado)avisos.push('Hoy cobra '+mxn(w.sal_semanal)+', distinto del neto que da su salario: revisa si es un sueldo pactado');
  }else if(r.falta)avisos.push('Gana '+mxn(r.falta)+' menos que el mínimo de su puesto');
  if(otro)avisos.push(textoOtro(otro));else if(otroNumero(e,w.no_trab))avisos.push(textoNumero(e.c,w.no_trab));
  if(r.encima&&r.faltaNoi)avisos.push('Su aumento anterior, a '+mxn(ficha)+', aún no está en NOI y saldría junto con éste, desde el '+dmy(x.vigencia)+'. Si éste rige desde otra fecha, déjalo en blanco, manda primero el anterior y vacía el ajuste');
  if(!p&&e&&e.s!=null&&!igual(e.s,ficha))avisos.push(conoce(e,ficha)?'En NOI tiene '+mxn(e.s):'En NOI tenía '+mxn(e.s)+' y su ficha cambió después por otro lado: revisa cuánto tiene allá');
  r.estado=!p?'':errores.length?'REVISAR':enFicha(p,ficha)?'EN_FICHA':r.neto==null?'REVISAR':'PENDIENTE';
  // Ya tiene el salario nuevo, pero su SDI o su neto no son los calculados: sólo se cambian si se pide.
  r.recalcula=r.estado==='EN_FICHA'&&r.neto!=null&&(Math.abs((Number(w.sdi)||0)-(r.sdi||0))>=.00005||Math.abs((Number(w.sal_semanal)||0)-r.neto)>=.005);
  return r;
 }
 /* Acciones a varias personas. Nunca bajan a nadie: quien ya gana más se queda igual. */
 const ACCIONES={
  MINIMO:{texto:'Subir al mínimo de su puesto',a:r=>r.minimo},
  MAS:{texto:'Subir al mínimo de su puesto y pesos de más',unidad:'pesos',a:(r,n)=>r.minimo+n},
  SUMAR:{texto:'Sumar pesos a lo que gana hoy',unidad:'pesos',otra:true,a:(r,n)=>r.ficha+n},
  PORCENTAJE:{texto:'Subir un porcentaje',unidad:'%',otra:true,a:(r,n)=>r.ficha*(1+n/100)},
  FIJO:{texto:'Poner este salario diario',unidad:'pesos',a:(r,n)=>n},
  QUITAR:{texto:'Dejar como está'}
 };
 /* Renglones para NOI: de lo que NOI tiene (base) a lo que debe quedar. De quien no se sabe cuánto tiene en NOI se pide (pide).
    todas: el centro completo, porque un número repetido lo es aunque la otra persona no vaya. */
 function paraNoi(filas,noi={},todas=filas){
  const van=[],no=[],iguales=[],numeros=new Map();for(const r of todas)if(r.no!=null)numeros.set(Number(r.no),(numeros.get(Number(r.no))||0)+1);
  for(const r of filas){
   const {e,otro}=enNoi(r.id,r.ficha,noi,r.o),sabe=!!e&&conoce(e,r.ficha)&&!otroNumero(e,r.no);if(!r.p&&!e&&!otro)continue;
   const base=sabe?e.s:e||otro||r.ajena?null:r.de,x={trabajador_id:r.id,clave:Number(r.no),no:r.no,nombre:r.nombre,desde:'',ficha:r.ficha,nuevo:r.nuevo,base,enFicha:r.estado==='EN_FICHA',confirmado:!!e?.i,ap:sabe&&!igual(base,r.ficha)&&e.ap||''};
   x.cantidad=base==null?0:cent(x.nuevo-base);
   if(!r.p&&(sabe?!x.cantidad:r.ficha==null))continue;
   const fuera=(c,pide=true)=>no.push({...x,causa:c,pide});
   if(r.p&&r.errores.length)fuera(r.errores[0],false);
   else if(otro)fuera(textoOtro(otro));
   else if(e&&!sabe)fuera(e.no!=null||otroNumero(e,r.no)?textoNumero(e.no??e.c,r.no):e.s==null?'Su ficha cambió por otro lado antes de aplicarle este aumento':'Su ficha cambió a '+mxn(r.ficha)+' por otro lado');
   else if(!e&&(x.enFicha||r.ajena))fuera('Su ficha ya decía '+mxn(r.ficha)+' sin aplicarse desde aquí: puede que NOI también lo tenga');
   else if(!x.cantidad)iguales.push(x);
   else if(x.cantidad<0)fuera('NOI ya tiene '+mxn(base)+' y aquí queda en '+mxn(x.nuevo)+': corrígelo allá y escribe aquí cómo quedó');
   else if(!Number.isInteger(x.clave)||x.clave<1||x.clave>999999999)fuera('No tiene número de trabajador: captúralo en su ficha');
   else van.push(x);
  }
  const unicos=van.filter(x=>numeros.get(x.clave)===1);
  no.push(...van.filter(x=>numeros.get(x.clave)>1).map(x=>({...x,pide:true,causa:'Su número está repetido en el centro: corrígelo en la ficha'})));
  return {filas:unicos.sort((a,b)=>a.clave-b.clave),excluidas:no.sort((a,b)=>(a.no??0)-(b.no??0)),iguales};
 }
 /* Un alta reciente, o quien acaba de llegar de otro centro, puede no estar aún en NOI o haber entrado ya con el salario nuevo. Sólo un
    recibo de antes de que cambiara su ficha, o que alguien lo diga, prueba con qué salario está. La nómina de la semana en que cambió se
    calcula después: su recibo no prueba nada. reciente(x): qué es, o ''; recibo(x): último día de su primer recibo aquí, o ''. */
 function sinAltasNuevas(d,reciente,recibo){
  const duda=x=>!x.confirmado&&reciente(x)&&!(recibo(x)&&recibo(x)<(x.ap?retSumarDias(x.ap,-7):'9999')),que=x=>{const q=reciente(x);return typeof q==='string'?q:'Alta reciente';},
   causa=x=>({...x,pide:true,alta:igual(x.base,x.ficha),causa:que(x)+(x.ap?': pudo entrar a NOI con '+mxn(x.base)+' o ya con '+mxn(x.ficha):' sin recibo: confirma que ya está en NOI y con qué salario')});
  return {...d,filas:d.filas.filter(x=>!duda(x)),excluidas:[...d.excluidas,...d.filas.filter(duda).map(causa)]};
 }
 const textoNoi=(filas,fecha)=>[ENCABEZADO,...filas.map(x=>[x.clave,EN_PESOS,x.cantidad,dmy(fecha)])].map(r=>r.join('\t')).join('\r\n')+'\r\n';

 /* ---------- Pantalla ---------- */
 const st={turno:0,usuario:null,obra:null,plan:null,base:{},v:0,noi:{},txt:null,aplicados:{},baseFecha:null,otros:{},idos:[],visibles:null,tocadas:new Set(),fechaPropia:false,escribiendo:false,leyendo:'',fichas:[],filas:[],guardados:{},marcadas:new Set(),ver:'TODOS',texto:'',pagina:0,accion:'MAS',cantidad:'',guardando:false,aplicando:false};
 const el=id=>document.getElementById(id),plural=(n,uno,varios)=>n.toLocaleString('es-MX')+' '+(n===1?uno:varios),A=()=>root.PLATINUM_ARCHIVOS;
 const puede=()=>typeof esVip==='function'&&esVip()&&puedeEditarTrabajador(),sucio=()=>st.tocadas.size>0||st.fechaPropia;
 /* La coma sólo separa miles: «10,50» no se adivina. */
 const numero=t=>{const x=String(t).replace(/[$%\s]/g,'');return /^(\d+|\d{1,3}(,\d{3})+)(\.\d*)?$|^\.\d+$/.test(x)?Number(x.replace(/,/g,'')):NaN;};
 const maloNumero=(t,quien='')=>toast((quien?quien+': ':'')+(/,\d{0,2}$/.test(String(t).trim())?'Usa punto para los centavos: 10.50':'Escribe un importe en pesos por día, sin letras.'),'err');
 const vigente=t=>t===st.turno&&el('aj-root')?.dataset.turno===String(t);
 const VER={TODOS:'Todos',CON:'Con aumento',SIN:'Sin aumento',BAJO:'Bajo el mínimo de su puesto',REVISAR:'Con algo por revisar',PENDIENTE:'Falta en su ficha'};
 const pasa={TODOS:()=>true,CON:r=>r.sube,SIN:r=>!r.sube,BAJO:r=>r.falta>0,REVISAR:r=>r.errores.length||r.avisos.length,PENDIENTE:r=>r.estado==='PENDIENTE'};
 const contexto=()=>({vigencia:st.plan.vigencia,hoy:today(),guardados:st.guardados,noi:st.noi,otros:st.otros,aplicados:st.aplicados});
 /* Quien ya se capturó sigue en la lista hasta volver a filtrar o guardar: si saliera, al cambiar de página se saltarían personas. */
 const lista=()=>st.visibles?st.filas.filter(r=>st.visibles.has(r.id)):st.filas;
 function filtrar(ancla){
  const t=normal(st.texto).split(' ').filter(Boolean),i=ancla?lista().slice(st.pagina*POR_PAGINA).map(r=>r.id):[];
  st.visibles=st.ver==='TODOS'&&!t.length?null:new Set(st.filas.filter(r=>pasa[st.ver](r)&&t.every(q=>normal([r.no,r.nombre,r.puesto].join(' ')).includes(q))).map(r=>r.id));
  const xs=lista(),n=xs.findIndex(r=>r.id===i.find(id=>!st.visibles||st.visibles.has(id)));st.pagina=n>0?Math.floor(n/POR_PAGINA):0;
 }
 const fechaValida=f=>/^20\d\d-\d\d-\d\d$/.test(f);
 const BOTONES=[['vaciar','Vaciar'],['guardar','Guardar ajuste'],['noi','TXT para NOI','dark'],['idse','DISPMAG para IDSE','dark'],['fichas','Aplicar a las fichas']];
 function abrir(obra){
  if(!OBRA){toast('Selecciona un centro de trabajo.','err');return;}
  if(st.usuario!==USER?.id||st.abierto!==OBRA.id)Object.assign(st,{obra:OBRA,ver:'TODOS',accion:'MAS',cantidad:''});
  if(obra)st.obra=obra;
  Object.assign(st,{usuario:USER?.id,abierto:OBRA.id});
  const op=(xs,v)=>Object.entries(xs).map(([k,t])=>`<option value="${k}"${k===v?' selected':''}>${esc(t.texto||t)}</option>`).join('');
  modal(`<div class="m-head"><h2>Ajuste de salarios</h2><span class="idse-contexto" id="aj-contexto"></span><button type="button" class="x" aria-label="Cerrar" onclick="closeModal()">×</button></div>
   <div class="m-body" id="aj-root" data-sin-guardar data-captura="">
    ${A().barra('NOI','SALARIOS')}
    <div class="idse-filtros aj-filtros">
     <div class="idse-filtro-semana"><label for="aj-centro">Centro</label><select id="aj-centro">${A().centros(st.obra.id)}</select></div>
     <div class="idse-filtro-semana"><label for="aj-fecha">Rige desde</label><input type="date" id="aj-fecha" disabled></div>
     <div class="idse-filtro-semana"><label for="aj-buscar">Buscar</label><input type="search" id="aj-buscar" placeholder="Nombre, número o puesto" autocomplete="off"></div>
     <div class="idse-filtro-semana"><label for="aj-ver">Ver</label><select id="aj-ver">${op(VER,st.ver)}</select></div>
    </div>
    <form class="idse-filtros aj-varios" id="aj-varios" hidden>
     <div class="idse-filtro-semana"><label for="aj-accion">Cambiar a varios</label><select id="aj-accion">${op(ACCIONES,st.accion)}</select></div>
     <div class="idse-filtro-semana" id="aj-cuanto"><label for="aj-cantidad">Cuánto</label><input id="aj-cantidad" inputmode="decimal" autocomplete="off" value="${esc(st.cantidad)}"></div>
     <div class="idse-generar"><button type="button" class="btn" id="aj-desmarcar" hidden></button> <button type="submit" class="btn dark" id="aj-hacer" disabled>Aplicar</button></div>
    </form>
    <div class="stats cmp-stats" id="aj-stats"></div>
    <p id="aj-estado" class="idse-estado" role="status" aria-live="polite"></p>
    <div class="idse-avisos" id="aj-arriba"><p class="idse-aviso" role="note" id="aj-bajo" hidden><span></span> <button type="button" class="btn" data-aj="automatico"></button></p><div id="aj-avisos"></div></div>
    <div class="tbl-card idse-tabla" id="aj-tabla" tabindex="0" aria-labelledby="aj-estado"></div>
    <nav id="aj-pagina" class="idse-pagina" aria-label="Páginas de personas" hidden></nav>
   </div>
   <div class="m-foot aj-pie"><span class="fhint cmp-pie" id="aj-pie" role="status"></span><span id="aj-botones"${puede()?'':' hidden'}>${BOTONES.map(([k,t,c])=>`<button type="button" class="btn ${c||''}" data-aj="${k}" disabled>${t}</button>`).join('')}</span><button type="button" class="btn" onclick="closeModal()">Cerrar</button></div>`,'xl idse-modal');
  el('aj-centro').onchange=e=>{const o=OBRAS.find(x=>x.id===e.target.value);if(!o)return;if(!salir()){e.target.value=st.obra.id;return;}st.obra=o;return cargar();};
  // Al teclear el año o el mes el campo pasa por fechas incompletas: no se tocan hasta salir de él.
  const fecha=el('aj-fecha');let previa='';
  fecha.onfocus=()=>{previa=st.plan?.vigencia||'';};
  const ponerFecha=f=>{if(!st.plan||f===st.plan.vigencia)return;st.plan.vigencia=f;st.fechaPropia=true;recalcular();pintar();};
  fecha.onchange=()=>{if(fechaValida(fecha.value))ponerFecha(fecha.value);};
  fecha.onblur=()=>{if(!st.plan||fechaValida(fecha.value)||!previa)return;fecha.value=previa;ponerFecha(previa);toast('Esa fecha no es válida: se dejó el '+dmy(previa)+'.','err');};
  el('aj-buscar').oninput=e=>{st.texto=e.target.value;if(!st.plan)return;filtrar();pintar();};
  el('aj-ver').onchange=e=>{st.ver=e.target.value;if(!st.plan)return;filtrar();pintar();};
  el('aj-accion').onchange=e=>{st.accion=e.target.value;pintarVarios();};el('aj-cantidad').oninput=e=>{st.cantidad=e.target.value;pintarVarios();};
  el('aj-varios').onsubmit=e=>{e.preventDefault();varios();};
  el('aj-desmarcar').onclick=()=>{st.marcadas.clear();pintar();el('aj-hacer').focus();};
  const t=el('aj-tabla');t.onchange=editar;t.onkeydown=mover;
  const ventana=el('aj-root').closest('.modal');ventana.addEventListener('keydown',()=>{rechazo=null;},true);
  ventana.addEventListener('pointerdown',()=>{rechazo=null;pulsado=true;const suelta=()=>{for(const k of ['pointerup','pointercancel'])removeEventListener(k,suelta,true);pulsado=false;setTimeout(()=>{if(pulsado)return;const xs=cola.splice(0);if(el('aj-root')&&st.plan)for(const f of xs)f();});};for(const k of ['pointerup','pointercancel'])addEventListener(k,suelta,true);},true);
  // «Guardar» se enciende desde que se escribe: si esperara a salir de la celda, su primer clic se perdería.
  t.oninput=e=>{if(e.target.type!=='checkbox'&&!st.escribiendo){st.escribiendo=true;pintarPie();}};
  t.addEventListener('focusout',()=>{if(st.escribiendo){st.escribiendo=false;if(st.plan)pintarPie();}});
  el('aj-arriba').onclick=el('aj-botones').onclick=e=>{const b=e.target.closest('[data-aj]');if(!b||b.disabled)return;if(rechazo)return maloNumero(...rechazo);return ({guardar:()=>guardar(),noi:abrirNoi,idse:abrirIdse,fichas:abrirFichas,vaciar,automatico:()=>varios('MINIMO',st.filas.filter(r=>r.falta)),valores:()=>{if(salir())openValoresFiscales();},comparador:()=>{if(salir())root.PLATINUM_COMPARADOR.abrir();},reintentar:()=>cargar()})[b.dataset.aj]();};
  return cargar();
 }
 const salir=()=>{if(sucio()&&!confirm('Hay cambios de salario sin guardar. ¿Descartarlos?'))return false;st.tocadas.clear();st.fechaPropia=false;marcarCaptura();return true;};
 const APLICANDO='Se están aplicando los salarios a las fichas. ¿Cerrar de todos modos?';
 const marcarCaptura=()=>{const r=el('aj-root');if(r)r.dataset.captura=st.aplicando?APLICANDO:sucio()?'Hay cambios de salario sin guardar. ¿Cerrar y descartarlos?':'';};
 const copia=p=>JSON.parse(JSON.stringify(p||{}));
 async function leer(obraId){
  const [f,c,o]=await Promise.all([fetchAllRows(()=>sb.from('trabajadores').select(COLS).eq('obra_id',obraId).eq('eliminado',false).in('estatus',['ACTIVO','PENDIENTE']),'id'),sb.from('config').select('clave,valor').in('clave',[CLAVE+obraId,'conasami_puestos']),
   sb.from('config').select('clave,noi:valor->noi,txt:valor->txt').like('clave',CLAVE+'%').neq('clave',CLAVE+obraId)]);
  if(f.error||c.error||o.error)throw f.error||c.error||o.error;
  const v=k=>c.data.find(x=>x.clave===k)?.valor,oficios=v('conasami_puestos')?.puestos||{},plan=v(CLAVE+obraId)||null;
  const otros=deOtros(o.data.map(x=>({...x,centro:OBRAS.find(y=>CLAVE+y.id===x.clave)?.nombre||'otro centro'})),f.data.map(w=>w.id));
  const estan=new Set(f.data.map(w=>w.id)),faltan=[...new Set([...Object.keys(plan?.personas||{}),...Object.keys(plan?.txt?.x||{})])].filter(id=>!estan.has(id));let idos=[];
  if(faltan.length){const r=await sb.from('trabajadores').select('id,no_trab,nombres,primer_apellido,segundo_apellido,estatus,obra_id').in('id',faltan);if(r.error)throw r.error;idos=r.data;}
  return {fichas:f.data,plan,guardados:oficios,otros,idos};
 }
 /* Un ajuste sin personas no fija la fecha: se propone la que toca hoy, no la del ajuste anterior. */
 const recibirPlan=p=>{
  const con=Object.keys(p?.personas||{}).length>0,v=p?.vigencia;
  st.plan={vigencia:v&&(con||v>=today())?v:vigenciaInicial(today()),personas:copia(p?.personas)};Object.assign(st,{baseFecha:v||null,base:copia(p?.personas),v:Number(p?.v)||0,noi:copia(p?.noi),txt:p?.txt||null,aplicados:copia(p?.aplicados)});
 };
 function recibir(d){
  Object.assign(st,{guardados:d.guardados,otros:d.otros,idos:d.idos,fichas:d.fichas.filter(w=>w.estatus==='ACTIVO').sort((a,b)=>(a.no_trab??1e9)-(b.no_trab??1e9)||fullName(a).localeCompare(fullName(b),'es')),pendientes:d.fichas.filter(w=>w.estatus!=='ACTIVO').length});
  const estan=new Set(st.fichas.map(w=>w.id));st.marcadas=new Set([...st.marcadas].filter(id=>estan.has(id)));recibirPlan(d.plan);
 }
 async function cargar(){
  const t=++st.turno,obra=st.obra;el('aj-root').dataset.turno=String(t);
  Object.assign(st,{guardando:false,plan:null,base:{},v:0,noi:{},txt:null,aplicados:{},baseFecha:null,otros:{},idos:[],visibles:null,fichas:[],filas:[],marcadas:new Set(),pagina:0,texto:'',aplicando:false,escribiendo:false,leyendo:''});st.tocadas.clear();st.fechaPropia=false;marcarCaptura();
  el('aj-contexto').textContent=razonSocialEmpresa(empresaDeObra(obra));el('aj-buscar').value='';el('aj-fecha').disabled=true;el('aj-varios').hidden=true;
  for(const id of ['aj-stats','aj-avisos','aj-tabla','aj-pie'])el(id).innerHTML='';el('aj-pagina').hidden=el('aj-bajo').hidden=true;for(const b of el('aj-botones').children)b.disabled=true;
  el('aj-estado').setAttribute('role','status');el('aj-estado').textContent='Consultando empleados del centro…';
  let d;try{d=await leer(obra.id);}catch(e){if(!vigente(t))return;el('aj-estado').setAttribute('role','alert');el('aj-estado').textContent='No se pudo consultar: '+textoError(e);el('aj-avisos').innerHTML='<p><button type="button" class="btn" data-aj="reintentar">Reintentar</button></p>';return;}
  if(!vigente(t))return;
  recibir(d);
  el('aj-varios').hidden=!puede();
  recalcular();ponerVigencia();filtrar();pintar();
 }
 const recalcular=()=>{const x=contexto();st.filas=st.fichas.map(w=>renglon(w,st.plan.personas[w.id],x));};
 function cambiarA(r,sd){
  const n=sd==null?null:poner(r.p,r.w,sd);
  if(n)st.plan.personas[r.id]=n;else delete st.plan.personas[r.id];
  tocar(r.id);
 }
 const mismo=(a,b,ks=['sd','sdi','de','sdi_de'])=>!a===!b&&(!a||ks.every(k=>(a[k]??null)===(b[k]??null)));
 function tocar(id){
  if(mismo(st.plan.personas[id],st.base[id])){st.tocadas.delete(id);if(st.base[id])st.plan.personas[id]=copia(st.base[id]);}else st.tocadas.add(id);
  const i=st.filas.findIndex(r=>r.id===id);if(i>=0)st.filas[i]=renglon(st.filas[i].w,st.plan.personas[id],contexto());
  return st.filas[i];
 }
 const COLUMNAS=[['No.'],['Trabajador'],['Gana hoy','idse-num'],['Mínimo de su puesto','idse-num'],['Pesos de más','idse-num'],['Salario nuevo','idse-num'],['Aumento','idse-num'],['SDI','idse-num'],['Neto del periodo','idse-num'],['Revisión']];
 function celdas(r){
  const arriba=r.nuevo!=null&&r.nuevo>=r.minimo?cent(r.nuevo-r.minimo):null,texto={'':'',EN_FICHA:'Ya está en su ficha',PENDIENTE:'Listo',REVISAR:''}[r.estado];
  return {hoy:(r.ficha==null?'—':mxn(r.ficha))+(r.estado==='EN_FICHA'?`<small>Antes ${mxn(r.de)}</small>`:''),mas:r.p&&arriba!=null?String(arriba):'',masSug:arriba==null?'':String(arriba),nuevo:r.p?r.nuevo.toFixed(2):'',nuevoSug:r.ficha==null?'':r.ficha.toFixed(2),
   aumento:r.sube&&r.aumento!=null?(r.aumento>0?'+':'')+mxn(r.aumento).replace('$-','-$')+' · '+r.pct.toFixed(1)+' %':'—',sdi:r.p?String(r.sdi):'',sdiSug:r.sdiAntes?String(r.sdiAntes):'',neto:r.neto==null?'—':mxn(r.neto),
   mal:esc(r.errores[0]||''),rev:esc([...r.errores,...r.avisos].join(' · ')||texto),clase:r.errores.length?'idse-mal':r.sube?'aj-sube':r.falta?'aj-falta':''};
 }
 function filaHtml(r){
  const c=celdas(r),id=esc(r.id),no=puede()&&r.ficha!=null?'':' disabled',quien=esc(r.nombre);
  const campo=(k,v,sug,titulo,off=no)=>`<td class="idse-control"><input data-aj-campo="${k}" inputmode="decimal" autocomplete="off" value="${esc(v)}" placeholder="${esc(sug)}" aria-label="${titulo} de ${quien}"${off}></td>`;
  return `<tr data-aj-id="${id}" class="${c.clase}"><td class="idse-marca"><input type="checkbox" data-aj-campo="marca" aria-label="Marcar a ${quien}"${st.marcadas.has(r.id)?' checked':''}${no}></td><td>${esc(r.no??'—')}</td>
   <td class="cmp-celda">${quien}<small>${esc(r.puesto)}${r.dudoso?' · <b>oficio por confirmar</b>':''}</small><small class="aj-mal" data-aj-c="mal">${c.mal}</small></td><td class="idse-num" data-aj-c="hoy">${c.hoy}</td><td class="idse-num" title="${esc(r.oficio.nombre)}">${mxn(r.minimo)}<small>${r.oficio.no?'Tabla No. '+r.oficio.no:'General'}</small></td>
   ${campo('mas',c.mas,c.masSug,'Pesos de más')}${campo('nuevo',c.nuevo,c.nuevoSug,'Salario nuevo')}<td class="idse-num cmp-sube" data-aj-c="aumento">${c.aumento}</td>${campo('sdi',c.sdi,c.sdiSug,'SDI',no||(r.p?'':' disabled'))}<td class="idse-num" data-aj-c="neto">${c.neto}</td><td class="idse-rev" data-aj-c="rev">${c.rev}</td></tr>`;
 }
 /* Actualiza un renglón sin rehacerlo: el cursor puede estar pasando a otra de sus celdas. */
 function refrescarFila(r,salvo){
  const tr=[...el('aj-tabla').querySelectorAll('tr[data-aj-id]')].find(x=>x.dataset.ajId===r.id);if(!tr)return;
  const c=celdas(r);tr.className=c.clase;
  for(const td of tr.querySelectorAll('[data-aj-c]'))td.innerHTML=c[td.dataset.ajC];
  for(const [k,v] of [['mas',c.mas],['nuevo',c.nuevo],['sdi',c.sdi]]){const x=tr.querySelector(`[data-aj-campo="${k}"]`);if(x.value!==v&&x!==salvo)x.value=v;x.placeholder=c[k+'Sug'];}
  tr.querySelector('[data-aj-campo="sdi"]').disabled=!puede()||!r.p;
 }
 const enCelda=()=>{const a=document.activeElement;return a?.dataset?.ajCampo&&a.type!=='checkbox'&&el('aj-tabla').contains(a)?a:null;};
 /* Después de guardar: si alguien está escribiendo en la tabla, se actualiza sin quitarle el cursor ni lo escrito. */
 function repintar(){
  const a=enCelda();if(!a)return pintar();
  for(const tr of el('aj-tabla').querySelectorAll('tr[data-aj-id]')){const r=st.filas.find(x=>x.id===tr.dataset.ajId);if(r)refrescarFila(r,a);}
  resumir();
 }
 const paginas=()=>Math.max(1,Math.ceil(lista().length/POR_PAGINA));
 function pintar(){
  const xs=lista(),total=paginas();st.pagina=Math.min(st.pagina,total-1);
  const i=st.pagina*POR_PAGINA,pag=xs.slice(i,i+POR_PAGINA),caja=el('aj-tabla'),y=caja.scrollTop;
  caja.innerHTML=`<table class="idse cmp aj"><thead><tr><th scope="col" class="idse-marca"><input type="checkbox" id="aj-todas" data-aj-campo="todas" aria-label="Marcar a todas las personas de la lista"${puede()?'':' disabled'}></th>${COLUMNAS.map(([t,c])=>`<th scope="col"${c?` class="${c}"`:''}>${t}</th>`).join('')}</tr></thead><tbody>${pag.map(filaHtml).join('')||`<tr><td colspan="${COLUMNAS.length+1}"><div class="empty">${st.filas.length?'Nadie coincide con lo que buscas.':'No hay empleados activos en este centro.'}</div></td></tr>`}</tbody></table>`;
  caja.scrollTop=y;
  const nav=el('aj-pagina');nav.hidden=total===1;
  nav.innerHTML=total===1?'':`<button type="button" class="btn" data-p="-1"${st.pagina?'':' disabled'}>Anterior</button><span aria-live="polite">${i+1}–${Math.min(xs.length,i+POR_PAGINA)} de ${xs.length}</span><button type="button" class="btn" data-p="1"${st.pagina<total-1?'':' disabled'}>Siguiente</button>`;
  for(const b of nav.querySelectorAll('[data-p]'))b.onclick=()=>{st.pagina+=Number(b.dataset.p);pintar();caja.scrollTop=0;caja.focus();};
  resumir();
 }
 const persona=w=>'#'+(w.no_trab??'—')+' '+fullName(w),algunas=(xs,n=12)=>xs.slice(0,n).join(', ')+(xs.length>n?' y '+(xs.length-n)+' más':'');
 function resumir(){
  const f=st.filas,n=x=>f.filter(x).length,suben=f.filter(r=>r.sube&&!r.errores.length),antes=suben.reduce((s,r)=>s+r.de,0),total=cent(suben.reduce((s,r)=>s+r.aumento,0)),bajo=n(r=>r.falta>0),mal=n(r=>r.p&&r.errores.length);
  const dato=(v,l,c='')=>`<div class="stat ${c}"><div class="n">${v}</div><div class="l">${l}</div></div>`;
  el('aj-stats').innerHTML=dato(f.length,'Empleados activos')+dato(suben.length,'Con aumento',suben.length?'b':'')+dato(bajo,'Siguen bajo el mínimo de su puesto',bajo?'r':'')+dato(antes?(total/antes*100).toFixed(1)+' %':'—','Aumento promedio')+dato(mxn(total),'Más por día, sólo salario')+(mal?dato(mal,'Por corregir','r'):'');
  const xs=lista();el('aj-estado').textContent=plural(xs.length,'persona','personas')+(xs.length===f.length?'':' de '+f.length)+' · '+VER[st.ver];
  // Este botón no se rehace: se actualiza al salir de una celda y, si se rehiciera, se perdería el clic que la cerró.
  const b=el('aj-bajo');b.hidden=!bajo||!puede();b.firstElementChild.innerHTML=`<strong>${plural(bajo,'persona queda','personas quedan')} por debajo del mínimo de su puesto</strong> desde el ${dmy(st.plan.vigencia)}.`;b.lastElementChild.textContent=bajo===1?'Subirla a su mínimo':'Subirlas a su mínimo';
  const av=[],mas=[],boton=(k,t)=>` <button type="button" class="btn" data-aj="${k}">${t}</button>`,dudosos=[...new Set(f.filter(r=>r.dudoso).map(r=>r.puesto))],faltan=provisional();
  if(!puede())av.push('Tu usuario sólo consulta el ajuste. Para cambiarlo, generar el TXT de NOI o aplicarlo a las fichas se necesita una cuenta con acceso total.');
  const viejos=fechaVieja();if(viejos)av.push(viejos);
  if(dudosos.length)mas.push('Oficio por confirmar: '+esc(dudosos.join(', '))+'. Su mínimo es una propuesta.'+boton('comparador','Confirmar en el Comparador'));
  if(st.plan.vigencia>='2028')mas.push('La tabla de mínimos de la plataforma es la de 2027: revisa si ya hay una más reciente.');
  if(faltan.length&&f.some(r=>r.p))mas.push('El neto es provisional: falta capturar '+esc(faltan.join(', '))+' de '+st.plan.vigencia.slice(0,4)+'.'+boton('valores','Abrir Valores fiscales'));
  if(st.pendientes)mas.push(plural(st.pendientes,'alta pendiente no aparece aquí: corrige su salario en su ficha antes de darla','altas pendientes no aparecen aquí: corrige su salario en su ficha antes de darlas')+' de alta.');
  if(fija())mas.push('La fecha en que rige ya no se cambia porque hay fichas con este aumento. Para otra fecha, primero vacía este ajuste.');
  const idos=st.idos.filter(w=>st.plan.personas[w.id]);if(idos.length)mas.push('Tenían aumento y ya no están en este centro: '+esc(algunas(idos.map(w=>persona(w)+(w.estatus==='BAJA'?' (baja)':w.obra_id!==st.obra.id?' (ahora en '+(OBRAS.find(o=>o.id===w.obra_id)?.nombre||'otro centro')+')':''))))+'. Su aumento ya no sale de aquí.');
  // Lo que se resuelve en otro momento va plegado: la tabla es lo que se trabaja.
  const html=av.map(x=>'<p class="idse-aviso" role="note">'+x+'</p>').join('')+(mas.length?`<details class="idse-aviso" id="aj-mas"><summary>${plural(mas.length,'aviso','avisos')} antes de aplicar</summary>${mas.map(x=>'<p>'+x+'</p>').join('')}</details>`:''),caja=el('aj-avisos');
  if(caja.dataset.html!==html||!caja.innerHTML){const abierto=el('aj-mas')?.open;caja.innerHTML=html;caja.dataset.html=html;if(abierto&&el('aj-mas'))el('aj-mas').open=true;}
  pintarVarios();pintarPie();
 }
 /* Un aumento más, meses después y sin vaciar, saldría con la fecha del ajuste anterior. */
 function fechaVieja(){
  const n=st.filas.filter(r=>r.sube&&r.estado!=='EN_FICHA').length;if(!n||st.plan.vigencia>=retSumarDias(today(),-31))return '';
  return plural(n,'aumento saldría','aumentos saldrían')+' con fecha '+dmy(st.plan.vigencia)+(fija()?', la del ajuste anterior. Si rigen desde otro día, quítalos y primero vacía este ajuste.':'. Si rigen desde otro día, cambia «Rige desde».');
 }
 function provisional(){const f=FISC([today(),st.plan.vigencia].sort()[1]);void [f.uma,f.tarifa,f.subsidio_pct,f.subsidio_tope_mensual];return f.provisional.map(k=>FISC.nombres[k]);}
 /* A quién se aplica: a los marcados que se ven o, si no hay ninguno marcado, a toda la lista. */
 function destino(){const xs=lista().filter(r=>r.ficha!=null),m=xs.filter(r=>st.marcadas.has(r.id));return {personas:st.marcadas.size?m:xs,marcadas:m.length,de:xs.length};}
 function pintarVarios(){
  const d=destino(),a=ACCIONES[st.accion],m=st.marcadas.size,todas=el('aj-todas'),b=el('aj-hacer');
  el('aj-cuanto').hidden=!a.unidad;el('aj-cuanto').querySelector('label').textContent=a.unidad==='%'?'Porcentaje':'Pesos por día';
  b.disabled=!d.personas.length||!!a.unidad&&!st.cantidad.trim();
  b.textContent=!m?'Aplicar a '+plural(d.personas.length,'persona','personas')+' de la lista':d.marcadas?'Aplicar a '+plural(d.marcadas,'marcado','marcados')+(m>d.marcadas?' de esta lista':''):'Los marcados no están en esta lista';
  el('aj-desmarcar').hidden=!m;el('aj-desmarcar').textContent='Quitar marcas ('+m+')';
  if(todas){todas.checked=!!d.marcadas&&d.marcadas===d.de;todas.indeterminate=!!d.marcadas&&d.marcadas<d.de;todas.disabled=!puede()||!d.de;}
 }
 function pintarPie(){
  marcarCaptura();
  const f=st.filas,hay=Object.keys(st.plan.personas).length,falta=paraNoi(f,st.noi),noi=f.some(r=>r.p)||st.txt||falta.filas.length||falta.excluidas.length,ficha=f.some(r=>r.estado==='PENDIENTE'||r.recalcula),enFichas=f.some(r=>r.p)&&f.every(r=>!r.p||r.estado==='EN_FICHA');
  const si={vaciar:hay,guardar:sucio()||st.escribiendo,noi:noi||st.escribiendo,idse:f.some(r=>r.sube&&!r.errores.length)||st.escribiendo,fichas:ficha||st.escribiendo};
  el('aj-pie').textContent=st.leyendo?st.leyendo:st.aplicando?'Aplicando a las fichas…':st.guardando?'Guardando…':sucio()?'Hay cambios sin guardar.':enFichas?'Todas las fichas ya tienen el salario nuevo. Para empezar otro ajuste, primero vacía éste.':hay?'Ajuste guardado. Los salarios de las fichas no cambian hasta que los apliques.':'Aún no hay cambios.';
  for(const b of el('aj-botones').children)b.disabled=!si[b.dataset.aj]||st.guardando||st.aplicando||!!st.leyendo;
 }
 const avisar=t=>{el('aj-estado').textContent=t;};
 /* Mientras se presiona el ratón no se mueve nada: si la tabla subiera entre presionar y soltar, el clic caería en otro lado. Si ya se presionó otra vez,
    lo pendiente espera a ese otro clic.
    rechazo: importe mal escrito que este mismo clic sacó de su celda; el botón no se ejecuta, porque guardaría sin él. */
 let pulsado=false,rechazo=null;const cola=[],alSoltar=f=>pulsado?cola.push(f):f();
 function editar(e){
  const x=e.target,k=x.dataset.ajCampo;if(!k||!st.plan)return;
  if(k==='todas'){for(const r of lista())if(r.ficha!=null)x.checked?st.marcadas.add(r.id):st.marcadas.delete(r.id);pintar();el('aj-todas').focus();return;}
  const id=x.closest('tr').dataset.ajId,r=st.filas.find(y=>y.id===id);if(!r)return;
  if(k==='marca'){x.checked?st.marcadas.add(id):st.marcadas.delete(id);pintarVarios();return;}
  const v=x.value.trim(),n=numero(v);
  if(v&&!(n>=0&&n<=TOPE&&(k!=='nuevo'&&k!=='sdi'||n>0))){refrescarFila(r);rechazo=[v,persona(r.w)];maloNumero(...rechazo);return;}
  if(k==='sdi'){const p=st.plan.personas[id];if(!p)return;const ley=sdiLey(r.w,p.sd,st.plan.vigencia);p.sdi=v?Math.round(n*1e4)/1e4:ley;if(Math.abs(p.sdi-ley)<.00005&&!r.sdiFicha)delete p.sdi;p.t=new Date().toISOString();tocar(id);}
  else if(!v){if(!quitar(r))toast('Su ficha ya tiene este aumento. Para cambiarlo, escribe otro salario.','err');}else cambiarA(r,k==='mas'?r.minimo+n:n);
  alSoltar(()=>{const q=st.filas.find(y=>y.id===id);if(q)refrescarFila(q);resumir();});
 }
 /* Quien ya tiene el salario nuevo en su ficha no se puede «dejar como está»: se perdería su renglón de IDSE. */
 function quitar(r){if(!r.p||r.estado==='EN_FICHA')return false;cambiarA(r,r.ficha);return true;}
 /* Enter y flechas pasan a la misma columna de la persona de arriba o de abajo, aunque esté en otra página; Escape deja la celda como estaba. */
 function mover(e){
  const paso={Enter:1,ArrowDown:1,ArrowUp:-1}[e.key],x=e.target,k=x.dataset?.ajCampo;if(!['mas','nuevo','sdi'].includes(k))return;
  if(e.key==='Escape'){
   const r=st.filas.find(y=>y.id===x.closest('tr').dataset.ajId);if(!r||x.value===celdas(r)[k])return;
   e.preventDefault();e.stopPropagation();x.value=celdas(r)[k];st.escribiendo=false;pintarPie();return;
  }
  if(!paso)return;
  // Su ficha cambió: volver a escribir el mismo salario y Enter lo confirma, aunque el campo no haya cambiado.
  if(e.key==='Enter'&&k!=='sdi'&&x.value.trim()&&st.filas.find(y=>y.id===x.closest('tr').dataset.ajId)?.vencido)editar({target:x});
  e.preventDefault();const campos=()=>[...el('aj-tabla').querySelectorAll(`[data-aj-campo="${k}"]`)].filter(y=>!y.disabled||y===x),s=campos();let y=s[s.indexOf(x)+paso];
  if(!y){x.blur();if(st.pagina+paso>=0&&st.pagina+paso<paginas()){st.pagina+=paso;pintar();el('aj-tabla').scrollTop=0;y=campos().at(paso>0?0:-1);}}
  if(y){y.focus();y.select?.();}
 }
 function varios(accion=st.accion,personas=destino().personas){
  const a=ACCIONES[accion],n=numero(st.cantidad);if(!personas.length)return;
  if(a.unidad&&!(n>0)){maloNumero(st.cantidad);return;}
  let cambian=0,igualan=0,enSuFicha=0,conservan=0;
  if(accion==='QUITAR'){
   const con=personas.filter(r=>r.p&&r.estado!=='EN_FICHA').length;
   if(con>1&&!confirm('¿Quitar el aumento capturado de '+plural(con,'persona','personas')+'?'))return;
   for(const r of personas)if(quitar(r))cambian++;else if(r.p)enSuFicha++;
  }else{
   // Nadie baja: si el resultado no es más de lo que gana, se queda con lo que gana.
   const van=personas.map(r=>({r,sd:Math.min(cent(a.a(r,n)),TOPE)})),otro=van.filter(({r,sd})=>r.p&&r.estado!=='EN_FICHA'&&!igual(r.p.sd,Math.max(sd,r.ficha)));
   const conserva=new Set(otro.length&&!confirm(plural(otro.length,'de estas personas ya tiene','de estas personas ya tienen')+' otro salario nuevo capturado: '+algunas(otro.map(({r})=>persona(r.w)),5)+'.\n\nAceptar: reemplazarlo.\nCancelar: conservarlo y cambiar sólo al resto.')?otro.map(x=>x.r.id):[]);
   const ya=a.otra?van.filter(({r})=>r.estado==='EN_FICHA'):[];
   if(ya.length&&!confirm(plural(ya.length,'de estas personas ya tiene','de estas personas ya tienen')+' el aumento de este ajuste en su ficha: '+algunas(ya.map(({r})=>persona(r.w)),5)+'.\n\nAceptar: darles otro aumento encima.\nCancelar: dejarlas como están y cambiar sólo al resto.'))for(const {r} of ya)conserva.add(r.id);
   for(const {r,sd} of van){
    if(conserva.has(r.id))conservan++;
    else if(sd>r.ficha){cambiarA(r,sd);cambian++;}
    else{quitar(r);igualan++;}
   }
  }
  pintar();avisar((accion==='QUITAR'?'Sin aumento: ':'Aplicado a ')+plural(cambian,'persona','personas')+(igualan?'. '+plural(igualan,'ya gana eso o más y se queda igual','ya ganan eso o más y se quedan igual'):'')+(conservan?'. '+plural(conservan,'conserva lo que tenía','conservan lo que tenían'):'')+(enSuFicha?'. '+plural(enSuFicha,'ya tiene el aumento en su ficha y se conserva','ya tienen el aumento en su ficha y se conservan'):'')+'.');
 }

 /* ---------- Guardar ---------- */
 /* Todo cambio del ajuste se escribe sobre lo más reciente y sólo si nadie más escribió en medio. cambio(antes) da lo que cambia.
    version: sólo si sigue siendo la que se vio (null si ya no). */
 async function escribir(obraId,cambio,version=null){
  const clave=CLAVE+obraId;
  for(let i=0;i<4;i++){
   const a=await sb.from('config').select('valor').eq('clave',clave).maybeSingle();if(a.error)throw a.error;
   const antes=a.data?.valor||{},rev=Number(antes.v)||0;if(version!=null&&rev!==version)return null;
   const x={vigencia:vigenciaInicial(today()),personas:{},noi:{},txt:null,aplicados:{},idse:{},fechas:[],...antes,...cambio(antes)},valor={v:rev+1,vigencia:x.vigencia,personas:x.personas,noi:x.noi,txt:x.txt,aplicados:x.aplicados,idse:x.idse,fechas:x.fechas};
   const r=a.data?await sb.from('config').update({valor}).eq('clave',clave).eq('valor->>v',String(rev)).select('clave'):await sb.from('config').insert({clave,valor}).select('clave');
   if(r.error&&r.error.code!=='23505')throw r.error;
   if(!r.error&&r.data?.length){CFGEMP[clave]=valor;return valor;}
  }
  throw Error('Otra persona está guardando este ajuste al mismo tiempo. Vuelve a intentarlo.');
 }
 /* Escribe sólo lo que cambió esta pantalla: dos personas pueden ajustar el mismo centro a la vez. */
 async function guardar(callado=false){
  if(st.guardando||st.aplicando)return false;if(!sucio())return true;
  const t=st.turno,obra=st.obra,mias=new Map([...st.tocadas].map(id=>[id,st.plan.personas[id]?copia(st.plan.personas[id]):null])),SALARIO=['sd','sdi'],vistos=new Map();let fecha=st.plan.vigencia!==st.baseFecha?st.plan.vigencia:null,vista=st.baseFecha,ajena='',listo=false;const propia=st.fechaPropia,v0=st.v;
  const mia=fecha??st.plan.vigencia;st.guardando=true;pintarPie();
  try{
   const valor=await escribir(obra.id,antes=>{
    const suyas=antes.personas||{},otra=vigente(t)?[...mias].filter(([id,p])=>!mismo(suyas[id],st.base[id],SALARIO)&&!mismo(suyas[id],p,SALARIO)&&vistos.get(id)!==JSON.stringify(suyas[id]||null)).map(([id])=>id):[];
    if(otra.length){
     for(const id of otra)vistos.set(id,JSON.stringify(suyas[id]||null));const quien=algunas(otra.map(id=>{const r=st.filas.find(x=>x.id===id);return r?persona(r.w):'otra persona';}),5);
     if(!confirm('Alguien más guardó otro salario mientras editabas: '+quien+'. ¿Reemplazarlo por el tuyo?'))for(const id of otra){mias.delete(id);st.tocadas.delete(id);if(suyas[id])st.plan.personas[id]=copia(suyas[id]);else delete st.plan.personas[id];}
    }
    // La fecha: se pregunta si otra persona puso una distinta; con fichas ya cambiadas no se mueve.
    if(antes.vigencia&&antes.vigencia!==vista){
     const suya='Otra persona cambió la fecha: ahora rige desde el '+dmy(antes.vigencia)+'.';if(!fecha)ajena=suya;
     else if(fecha!==antes.vigencia&&vigente(t)&&(!propia||!confirm('Otra persona puso que este ajuste rige desde el '+dmy(antes.vigencia)+'. ¿Cambiarlo al '+dmy(fecha)+'?'))){if(!propia)ajena=suya;fecha=null;}
     vista=antes.vigencia;
    }
    if(fecha&&fecha!==antes.vigencia&&(Number(antes.v)||0)!==v0&&fechaFija(antes)){fecha=null;ajena='La fecha quedó en el '+dmy(antes.vigencia)+': ya hay fichas con ese aumento.';}
    const personas={...suyas};
    for(const [id,p] of mias){
     if(!p){delete personas[id];continue;}
     // Lo que la otra pantalla leyó de la ficha es más reciente que lo que leyó ésta.
     const b=st.base[id],s=suyas[id],deEl=b&&s&&(b.de!==s.de||b.sdi_de!==s.sdi_de)&&b.de===p.de;personas[id]=deEl?{...p,de:s.de,sdi_de:s.sdi_de}:p;
    }
    const rige=fecha||antes.vigencia||mia;
    return {personas,vigencia:rige,...(antes.vigencia&&rige!==antes.vigencia&&Object.keys(suyas).length?{fechas:[...new Set([...(antes.fechas||[]),antes.vigencia])].filter(f=>f!==rige).slice(-5)}:{})};
   });
   listo=true;
   if(vigente(t)){
    // Lo que se siguió editando mientras se guardaba queda pendiente.
    const siguen=new Map([...st.tocadas].filter(id=>!mias.has(id)||!mismo(st.plan.personas[id],mias.get(id))).map(id=>[id,st.plan.personas[id]])),f=st.plan.vigencia,otraFecha=st.fechaPropia&&f!==mia;
    recibirPlan(valor);for(const [id,x] of siguen)if(x)st.plan.personas[id]=x;else delete st.plan.personas[id];
    st.fechaPropia=otraFecha;if(otraFecha)st.plan.vigencia=f;st.tocadas=new Set(siguen.keys());
   }
   if(ajena&&vigente(t))toast('Ajuste guardado. '+ajena,'err');else if(!callado)toast('Ajuste guardado. No cambió ningún salario.','ok');
  }catch(x){toast(textoError(x),'err');}
  finally{if(vigente(t)){st.guardando=false;recalcular();ponerVigencia();if(listo&&!callado&&!enCelda())filtrar(true);repintar();}}
  return listo;
 }
 const fija=()=>st.filas.some(r=>enFicha(r.p,r.ficha)||r.encima&&r.faltaNoi);
 const ponerVigencia=()=>{const f=el('aj-fecha');f.disabled=!puede()||fija();if(f.value!==st.plan.vigencia&&document.activeElement!==f)f.value=st.plan.vigencia;};
 /* Vuelve a leer fichas y ajuste. */
 async function releer(){
  const t=st.turno;if(!st.plan)return false;st.guardando=true;pintarPie();
  try{const d=await leer(st.obra.id);if(!vigente(t))return false;if(!sucio())recibir(d);return true;}
  catch(e){if(vigente(t))toast('No se pudo consultar: '+textoError(e),'err');return false;}
  finally{if(vigente(t)){st.guardando=false;recalcular();ponerVigencia();if(!enCelda())filtrar(true);repintar();}}
 }
 /* Antes de un archivo o de las fichas: guarda y vuelve a leer, por si otra persona cambió el ajuste o una ficha. */
 async function alDia(t=st.turno){return await guardar(true)&&t===st.turno&&await releer()&&(!sucio()||alDia(t));}
 /* Con el aumento ya en su ficha, sólo el ajuste sabe desde cuándo rige: se vacía cuando NOI ya lo tiene. */
 function faltaEnNoi(){
  if(st.txt)return 'Antes de vaciar, abre «TXT para NOI» y contesta si se importó el último archivo.';
  const xs=st.filas.filter(r=>(r.estado==='EN_FICHA'||r.encima)&&r.faltaNoi),encima=xs.filter(r=>r.encima&&r.estado!=='EN_FICHA');
  return xs.length?'Antes de vaciar, manda a NOI el aumento de '+plural(xs.length,'persona que ya lo tiene','personas que ya lo tienen')+' en su ficha: '+algunas(xs.map(r=>persona(r.w)),5)+'. Si NOI ya lo tiene, escríbelo en «TXT para NOI».'+(encima.length?' Quien ya tiene otro capturado encima ('+algunas(encima.map(r=>persona(r.w)),5)+'): déjalo en blanco, manda el anterior y vuelve a escribirlo después de vaciar.':''):'';
 }
 async function vaciar(){
  const ya=st.filas.filter(r=>r.estado==='EN_FICHA').length,falta=faltaEnNoi();if(falta){toast(falta,'err');avisar(falta);return;}
  if(!confirm('¿Quitar a todas las personas de este ajuste para empezar otro? Los salarios de las fichas no cambian.'+(ya?'\n\n'+plural(ya,'persona ya tiene su aumento en la ficha y lo conserva. Si falta presentarlo','personas ya tienen su aumento en la ficha y lo conservan. Si falta presentarlo')+' en IDSE, saldrá en IDSE › Salario, en la semana en que se aplicó y con la fecha en que rige.':'')))return;
  const t=st.turno,obra=st.obra;st.tocadas.clear();st.fechaPropia=false;if(!await releer())return;
  const queda=faltaEnNoi();if(queda){toast(queda,'err');return;}
  // A quien le pusieron el aumento directo en su ficha también se le recuerda desde cuándo rige: IDSE lo presenta con esa fecha.
  const aMano=st.filas.filter(r=>r.estado==='EN_FICHA'&&!(st.aplicados[r.id]||[]).some(h=>h.t===r.p.t));
  st.guardando=true;pintarPie();
  try{
   const valor=await escribir(obra.id,antes=>({personas:{},fechas:[],aplicados:aMano.reduce((n,r)=>anotarAplicados(n,[r],antes.vigencia,r.p.t||ahora()),antes.aplicados||{}),vigencia:vigenciaInicial(today()),noi:depurar(antes.noi,st.fichas,st.otros)}),st.v);
   if(!vigente(t))return;
   if(!valor){toast('Otra persona cambió este ajuste mientras tanto. Revísalo y vuelve a vaciarlo.','err');st.guardando=false;await releer();return;}
   recibirPlan(valor);Object.assign(st,{idos:[],marcadas:new Set()});st.ver='TODOS';el('aj-ver').value='TODOS';toast('Ajuste vacío. No cambió ningún salario.','ok');
  }catch(e){toast(textoError(e),'err');}
  finally{if(vigente(t)){st.guardando=false;recalcular();ponerVigencia();filtrar();pintar();}}
 }

 /* ---------- TXT para NOI ---------- */
 const cabeza=(t,id)=>`<div class="m-head"><h2>${t}</h2><button type="button" class="x" aria-label="Cerrar" onclick="closeModal2()">×</button></div><div class="m-body aj-panel" id="${id}" data-sin-guardar data-captura="">`;
 const tablaChica=(cols,filas)=>`<div class="tbl-card aj-chica" tabindex="0"><table class="idse"><thead><tr>${cols.map(([t,c])=>`<th scope="col"${c?` class="${c}"`:''}>${t}</th>`).join('')}</tr></thead><tbody>${filas.map(f=>'<tr>'+f.map((v,i)=>v?.campo?`<td class="idse-control">${v.campo}</td>`:`<td${cols[i][1]?` class="${cols[i][1]}"`:''}>${esc(v)}</td>`).join('')+'</tr>').join('')}</tbody></table></div>`;
 /* Ventana encima del ajuste: al cerrarla, por donde sea, el foco vuelve al botón que la abrió. */
 function encima(html,boton){
  modal2(html,'lg');const capas=el('modals'),d=capas.lastElementChild;
  new MutationObserver((_,o)=>{if(d.isConnected)return;o.disconnect();const b=el('aj-botones')?.querySelector(`[data-aj="${boton}"]`);if(b)(b.disabled?el('aj-tabla'):b).focus();}).observe(capas,{childList:true});
 }
 const cuando=f=>{const d=new Date(f);return Number.isFinite(d.getTime())?d.toLocaleString('es-MX',{timeZone:'America/Mexico_City',day:'numeric',month:'long',hour:'numeric',minute:'2-digit'}):'';};
 async function abrirNoi(lo){
  if(!await alDia())return;
  const t=st.turno,previo=st.txt,xs=Object.entries(previo?.x||{}),quien=id=>{const w=st.fichas.find(x=>x.id===id)||st.idos.find(x=>x.id===id);return w?persona(w):'Alguien que ya no está en este centro';};
  const marcadas=st.filas.filter(r=>st.marcadas.has(r.id)&&(r.p||st.noi[r.id]||r.otro)),numeros=new Map(st.filas.map(r=>[r.id,Number(r.no)])),otroNumero=xs.filter(([id,x])=>x[3]!=null&&numeros.has(id)&&numeros.get(id)!==x[3]),dichos=new Map(),malos=new Map(),rechazadas=new Set();let ev=null,error='',llegadas=new Map(),respuesta=previo?null:'nada',datos=null,solo=marcadas.length>0,listo=false,abreIguales=false;
  encima(cabeza('Aumentos para NOI','ajn')+`<p id="ajn-estado" class="idse-estado" role="status">Comprobando sus números en los recibos de NOI…</p>
   ${previo?`<fieldset class="idse-filtro-tipo aj-previo" id="ajn-previo"><legend>${esc(previo.por===USER?.email?'Descargaste':(previo.por||'Alguien')+' descargó')} un TXT con ${plural(xs.length,'persona','personas')} el ${esc(cuando(previo.f).replace(/\.$/,''))}. ¿Se importó en NOI?</legend>
    <label><input type="radio" name="ajn-imp" value="no"> No. Bórralo: el de ahora lo sustituye</label><label><input type="radio" name="ajn-imp" value="si"> Sí, o ya lo capturé a mano en NOI</label>${xs.length>1?'<label><input type="radio" name="ajn-imp" value="parte"> Sí, pero algunas personas siguen con su salario anterior</label>':''}
    <div id="ajn-parte" hidden><p class="fhint">Marca sólo a quienes NOI no aceptó y tampoco capturaste a mano:</p>${xs.map(([id,[base,nuevo]])=>`<label><input type="checkbox" data-ajn-no="${esc(id)}"> ${esc(quien(id))} <small>${mxn(base)} → ${mxn(nuevo)}</small></label>`).join('')}</div>${otroNumero.length?`<p class="fhint">Salieron con otro número: ${esc(algunas(otroNumero.map(([id,x])=>quien(id)+' salió con el #'+x[3])))}. Revisa en NOI a quién se le sumó.</p>`:''}</fieldset>`:''}
   ${marcadas.length?`<label class="cmp-vacios"><input type="checkbox" id="ajn-solo" checked> ${marcadas.length===1?'Sólo la persona marcada':'Sólo las '+marcadas.length+' personas marcadas'}</label>`:''}
   <div id="ajn-avisos" class="idse-avisos"></div><div id="ajn-lista"></div>
   <details class="idse-excepciones" open><summary>Cómo importarlo en NOI</summary><ol class="fhint">
    <li>NOI <b>suma</b> estos pesos al salario que ya tiene. Antes, compara los salarios de NOI con los de la plataforma en <b>Pagos y conciliación › Verificar números vs NOI</b>.</li>
    <li id="ajn-nomina">Respalda NOI y abre la nómina del ${dmy(st.plan.vigencia)}, con la anterior ya cerrada.</li>
    <li><b>Herramientas › Movimientos a la nómina › Incremento de salarios</b>. Tipo <b>TXT</b>, separado por tabulador, <b>Agregar información</b>, asociación <b>Automática</b> y marca <b>La primera fila son nombres de campo</b>.</li>
    <li>La primera vez, prueba con una persona: márcala en la tabla, descarga su TXT, impórtalo y revisa que su salario diario quede como en «Queda en». Después desmárcala, vuelve a abrir esta ventana, contesta que sí se importó y descarga el resto.</li>
    <li>NOI calcula el SDI: compáralo con el de esta pantalla antes de presentar en IDSE.</li></ol></details>
  </div><div class="m-foot"><button type="button" class="btn" onclick="closeModal2()">Cerrar</button><button type="button" class="btn" id="ajn-guardar" hidden>Guardar respuesta</button><button type="button" class="btn dark" id="ajn-bajar" disabled>Descargar TXT</button></div>`,'noi');
  const raiz=el('ajn'),abierto=()=>vigente(t)&&el('ajn')===raiz,V=root.PLATINUM_VACACIONES_NOI;
  // Otra persona guardó mientras se contestaba: queda lo escrito, menos lo de quien cambió (pudo importarse ya: se le sumaría dos veces). Si el TXT pendiente es otro, se pregunta todo.
  const vio=id=>JSON.stringify([st.filas.find(r=>r.id===id)?.ficha,st.noi[id],st.otros[id]]),escrito=()=>({f:previo?.f,respuesta,rechazadas,solo,dichos:[...dichos].map(([id,n])=>[id,n,vio(id)])});
  if(lo)toast('Otra persona cambió este ajuste mientras tanto: revisa otra vez la lista.'+(lo.f===previo?.f?' Se conserva lo que escribiste, salvo lo de quien haya cambiado.':''),'err');
  if(lo&&lo.f===previo?.f){
   respuesta=lo.respuesta;solo=solo&&lo.solo;for(const id of lo.rechazadas)rechazadas.add(id);for(const [id,n,v] of lo.dichos)if(v===vio(id))dichos.set(id,n);
   for(const x of raiz.querySelectorAll('[name="ajn-imp"],[data-ajn-no],#ajn-solo'))x.checked=x.name?x.value===respuesta:x.dataset.ajnNo?rechazadas.has(x.dataset.ajnNo):solo;
   if(el('ajn-parte'))el('ajn-parte').hidden=respuesta!=='parte';
  }
  /* Se mide contra el día en que cambió su ficha: con el tiempo la duda no se aclara sola. */
  const entrada=id=>[ingresoDe(st.filas.find(r=>r.id===id).w),llegadas?.get(id)||''].sort()[1];
  const reciente=x=>{const f=entrada(x.trabajador_id);return f<retSumarDias(x.ap||today(),datos.comprobado?-90:-45)?'':f===llegadas?.get(x.trabajador_id)&&f>ingresoDe(st.filas.find(r=>r.id===x.trabajador_id).w)?'Llegó a este centro el '+dmy(f):'Alta reciente';};
  const primero=(de,id)=>(de.get(id)?.fechas||[]).filter(f=>f>=entrada(id)).sort()[0]||'';
  function calcular(){
   raiz.dataset.captura=dichos.size||malos.size||rechazadas.size?'Lo que contestaste de NOI no se ha guardado. ¿Cerrar y descartarlo?':'';
   datos=null;if(respuesta===null)return;
   const noi=segun(st.noi,previo,{respuesta,rechazadas,dichos},st.filas),comprobado=!!ev?.periodos&&!error;
   datos=paraNoi(solo?marcadas.map(r=>st.filas.find(x=>x.id===r.id)):st.filas,noi,st.filas);if(ev)datos={...datos,...V.cotejar(datos,ev)};
   // Ya se dijo que se importó, pero su recibo trae otro número: el aumento pudo caerle a otra persona.
   const ajeno=x=>{const c=noi[x.trabajador_id]?.c,r=ev?.de.get(x.trabajador_id);return c!=null&&r&&r.numero!==c?{...x,pide:true,causa:'Salió en el TXT con el #'+c+' y en NOI es el #'+r.numero+': revisa a quién se le sumó y corrige su número en la ficha'}:null;};
   datos.excluidas.push(...datos.iguales.map(ajeno).filter(Boolean));datos.iguales=datos.iguales.filter(x=>!ajeno(x));datos.comprobado=comprobado;
   datos={...sinAltasNuevas(datos,reciente,x=>comprobado?primero(ev.de,x.trabajador_id):''),noi,comprobado};
   const resto=solo?paraNoi(st.filas,noi,st.filas):null;datos.sinMarcar=resto?[...resto.filas,...resto.excluidas].filter(x=>!st.marcadas.has(x.trabajador_id)).length:0;
  }
  /* «En NOI hoy» se puede corregir en cualquiera: lo que se contestó o lo que se dio por hecho. */
  const campo=x=>`<input inputmode="decimal" autocomplete="off" data-ajn-id="${esc(x.trabajador_id)}"${malos.has(x.trabajador_id)?' aria-invalid="true"':''} value="${esc(malos.has(x.trabajador_id)?malos.get(x.trabajador_id):dichos.has(x.trabajador_id)?dichos.get(x.trabajador_id).toFixed(2):x.pide||x.base==null?'':x.base.toFixed(2))}" aria-label="Salario diario de ${esc(x.nombre)} en NOI">`;
  const ver=()=>{
   if(!abierto()||!listo)return;
   const b=el('ajn-bajar'),a=document.activeElement,foco=a?.dataset?.ajnId;b.disabled=true;
   if(!datos){el('ajn-estado').textContent='Contesta la pregunta para preparar el archivo.';el('ajn-lista').innerHTML=el('ajn-avisos').innerHTML='';return;}
   const av=[],van=datos.filas,iguales=datos.iguales||[],no=datos.excluidas,sin=datos.comprobado?van.filter(x=>!ev.de.has(x.trabajador_id)):[],causa=x=>x.causa||(x.motivo==='NUMERO_NOI'?'En NOI es el #'+x.numeroNoi+': corrige su número en la ficha':'En NOI ese número es de otra persona');
   if(error)av.push('No se pudo comprobar en los recibos que los números sean los de NOI ('+error+'). Compáralos en NOI antes de importar.');
   else if(sin.length)av.push('Aún sin recibo para comprobar su número en NOI: '+algunas(sin.map(x=>'#'+x.clave+' '+x.nombre))+'.');
   const vieja=fechaVieja();if(vieja&&van.length)av.push(vieja);
   if(!llegadas)av.push('No se pudo revisar quién llegó hace poco de otro centro: antes de importar, compara en NOI su salario.');
   if(datos.sinMarcar)av.push(plural(datos.sinMarcar,'persona más tiene','personas más tienen')+' un aumento por mandar y no '+(datos.sinMarcar===1?'va':'van')+' en este archivo porque no '+(datos.sinMarcar===1?'está marcada.':'están marcadas.'));
   if(respuesta==='no')av.push('Borra el TXT anterior: si se importan los dos, el aumento se suma dos veces.');
   if(van.some(x=>datos.noi[x.trabajador_id]?.i&&igual(xs.find(([id])=>id===x.trabajador_id)?.[1][1],x.base)))av.push('NOI puede rechazar otro cambio con la misma fecha para la misma persona. Si pasa, captúralo en Procesos de nómina › Incremento individual y, al volver, no la marques como faltante.');
   el('ajn-avisos').innerHTML=av.map(x=>'<p class="idse-aviso" role="note">'+esc(x)+'</p>').join('');
   el('ajn-estado').textContent=plural(van.length,'persona','personas')+' · '+mxn(cent(van.reduce((s,x)=>s+x.cantidad,0)))+' más por día · desde el '+dmy(st.plan.vigencia);
   const altas=no.filter(x=>x.alta&&!dichos.has(x.trabajador_id)),noi=['En NOI hoy','idse-num'];
   el('ajn-lista').innerHTML=(van.length?tablaChica([['Clave'],['Trabajador'],noi,['Aumento','idse-num'],['Queda en','idse-num']],van.map(x=>[x.clave,x.nombre,{campo:campo(x)},'+'+mxn(x.cantidad),mxn(x.nuevo)])):'')
    +(no.length?`<h3 class="aj-sub">No van: ${no.length}</h3>${no.some(x=>x.pide)?'<p class="fhint">Si el motivo es su salario, escribe el que tiene hoy en NOI y se calcula su aumento.</p>':''}${altas.length?`<p><button type="button" class="btn" id="ajn-altas">${altas.length===1?'Ya está en NOI con el salario de su ficha: #'+esc(altas[0].no??'—'):'Ya están en NOI con el salario de su ficha: '+altas.length+' altas recientes'}</button></p>`:''}`+tablaChica([['Clave'],['Trabajador'],['Motivo'],noi],no.map(x=>[x.no??'—',x.nombre,causa(x),x.pide===false?'':{campo:campo(x)}])):'')
    +(iguales.length?`<details class="idse-excepciones" id="ajn-iguales"${abreIguales?' open':''}><summary>NOI ya tiene el salario nuevo de ${plural(iguales.length,'persona','personas')}</summary>`+tablaChica([['Clave'],['Trabajador'],noi],iguales.map(x=>[x.no??'—',x.nombre,{campo:campo(x)}]))+'</details>':'');
   if(el('ajn-altas'))el('ajn-altas').onclick=()=>{for(const x of altas)dichos.set(x.trabajador_id,x.ficha);calcular();ver();el('ajn-bajar').focus();};
   if(el('ajn-iguales'))el('ajn-iguales').ontoggle=e=>{abreIguales=e.target.open;};
   if(foco){const y=[...raiz.querySelectorAll('[data-ajn-id]')].find(x=>x.dataset.ajnId===foco);y?.focus();y?.select();}
   const soloRespuesta=!van.length&&(!!previo||dichos.size>0);
   const mal=!!raiz.querySelector('[data-ajn-id][aria-invalid]');b.disabled=mal||!van.length&&!soloRespuesta;Object.assign(el('ajn-guardar'),{hidden:!van.length||!previo&&!dichos.size,disabled:mal});b.textContent=soloRespuesta?'Guardar respuesta':'Descargar TXT ('+van.length+')';
  };
  raiz.onchange=e=>{
   const x=e.target;
   if(x.name==='ajn-imp'){respuesta=x.value;el('ajn-parte')&&(el('ajn-parte').hidden=respuesta!=='parte');}
   else if(x.dataset.ajnNo)x.checked?rechazadas.add(x.dataset.ajnNo):rechazadas.delete(x.dataset.ajnNo);
   else if(x.id==='ajn-solo')solo=x.checked;
   else if(x.dataset.ajnId){
    const n=numero(x.value),id=x.dataset.ajnId,mal=x.value.trim()&&!(n>0&&n<=TOPE);malos.delete(id);dichos.delete(id);
    if(mal){malos.set(id,x.value);maloNumero(x.value,persona(st.filas.find(r=>r.id===id).w));}else if(x.value.trim())dichos.set(id,cent(n));
    // La lista se rehace cuando el cursor ya llegó al campo siguiente: así no se pierde lo que se escriba en él.
    calcular();setTimeout(ver);return;
   }else return;
   calcular();ver();
  };
  raiz.onkeydown=e=>{
   if(!e.target.dataset?.ajnId)return;
   if(e.key==='Escape'&&e.target.value!==e.target.defaultValue){e.preventDefault();e.stopPropagation();e.target.value=e.target.defaultValue;return;}
   if(e.key!=='Enter')return;
   e.preventDefault();const id=e.target.dataset.ajnId,ys=()=>[...raiz.querySelectorAll('[data-ajn-id]')],y=ys()[ys().indexOf(e.target)+1];y?.focus();if(document.activeElement!==e.target)return;
   // En el último (o si el siguiente está en la lista plegada) el botón puede estar apagado y no toma el foco: primero se toma el importe.
   e.target.blur();setTimeout(()=>{if(!abierto())return;const b=el('ajn-bajar');(b.disabled?ys().find(x=>x.dataset.ajnId===id):b)?.focus();});
  };
  // La lista se repinta después del clic: manda lo que ya se sabe de cada campo, no cómo se ve.
  const seguro=f=>()=>{if(datos&&![...raiz.querySelectorAll('[data-ajn-id]')].some(x=>malos.has(x.dataset.ajnId)))return f();};
  el('ajn-bajar').onclick=seguro(()=>descargarNoi(datos,escrito()));el('ajn-guardar').onclick=seguro(()=>descargarNoi({...datos,filas:[]},escrito()));
  try{
   if(abierto())llegadas=await leerLlegadas(st.obra.id,new Map(st.filas.map(r=>[r.id,ingresoDe(r.w)]))).catch(()=>null);
   const c=await root.PLATINUM_FALTAS_NOI.calendario(st.obra),personas=st.filas.filter(r=>r.p||st.noi[r.id]||r.otro).map(r=>r.w),v=st.plan.vigencia,s=c.semanas.filter(x=>x.desde<=v&&x.hasta>=v).sort((a,b)=>b.desde.localeCompare(a.desde))[0];
   if(s&&abierto())el('ajn-nomina').textContent='Respalda NOI y abre la nómina del '+dmy(s.desde)+' al '+dmy(s.hasta)+', con la anterior ya cerrada.'+(s.desde<v?' El aumento rige a media nómina: NOI sólo lo aplica desde el '+dmy(v)+' si tiene activo el parámetro «Incrementar sueldos a mitad de nómina».':'');
   // De quien es alta reciente y ya cambió su ficha hace falta un recibo de antes de ese día: se leen más nóminas, si hay.
   const cambio=id=>st.noi[id]?.ap,falta=de=>personas.some(w=>cambio(w.id)&&entrada(w.id)>=retSumarDias(cambio(w.id),-90)&&!(primero(de,w.id)&&primero(de,w.id)<retSumarDias(cambio(w.id),-7)));
   ev=abierto()?await V.leerRecibos(st.obra,c.semanas,c.actual,personas,()=>abierto(),falta):null;
   if(ev?.error)error=ev.error;else if(ev&&!ev.periodos)error='no hay recibos recientes de este centro';
  }catch(e){error=textoError(e);}
  listo=true;calcular();ver();
 }
 /* Día en que cada quien llegó a este centro: por cambio de centro, o con ficha nueva que conserva su antigüedad (las demás altas cuentan
    por su ingreso, aunque se capturen después). */
 async function leerLlegadas(obraId,ingreso){
  const q=accion=>()=>sb.from('historial').select('id,trabajador_id,accion,fecha').eq('obra_id',obraId).eq('accion',accion).gte('fecha',retSumarDias(today(),-400));
  const rs=await Promise.all([fetchAllRows(q('ALTA'),'id'),fetchAllRows(()=>q('MODIFICACION')().neq('datos_antes->>obra_id',obraId),'id')]),n=new Map();
  for(const r of rs){if(r.error)throw r.error;for(const h of r.data){const f=fechaMexico(new Date(h.fecha));if((h.accion!=='ALTA'||ingreso.get(h.trabajador_id)<retSumarDias(f,-45))&&!(n.get(h.trabajador_id)>f))n.set(h.trabajador_id,f);}}
  return n;
 }
 async function descargarNoi(d,lo){
  const ventana=el('ajn'),bs=[el('ajn-bajar'),el('ajn-guardar')];if(!d||ventana.dataset.bajando)return;ventana.dataset.bajando='1';for(const b of bs)b.disabled=true;
  const D=root.PLATINUM_DISPMAG,I=root.PLATINUM_IDSE,t=st.turno,obra=st.obra,vigencia=st.plan.vigencia,nombre=['NOI_INCREMENTO_SALARIO',I.limpiar(obra.empresa_codigo),I.limpiar(obra.nombre),vigencia].filter(Boolean).join('_')+'.txt';
  const recibe=v=>{if(vigente(t)&&!sucio()){recibirPlan(v);recalcular();repintar();}};
  // Primero queda anotado qué lleva cada quien: al volver a abrir se pregunta si se importó, para no sumarlo dos veces.
  const txt=d.filas.length?{f:new Date().toISOString(),por:USER.email,x:Object.fromEntries(d.filas.map(x=>[x.trabajador_id,[x.base,x.nuevo,x.ficha,x.clave]]))}:null;let valor;
  try{valor=await escribir(obra.id,()=>({noi:d.noi,txt}),st.v);}catch(e){toast(textoError(e),'err');delete ventana.dataset.bajando;for(const b of bs)b.disabled=false;return;} // sigue abierta: no se pierde lo escrito
  if(!vigente(t))return;
  if(!valor){closeModal2();return abrirNoi(lo);}
  recibe(valor);
  if(!txt){toast('Respuesta guardada.','ok');return closeModal2();}
  try{await registrarDescarga(nombre,{tipo:'OTRO',centros:[obra.id],renglones:d.filas.length,contiene:['SUELDOS']});}
  catch(_){
   // No hay archivo: no queda nada por contestar. Si esto tampoco se pudo anotar, se preguntará y la respuesta es «No».
   try{const v=await escribir(obra.id,()=>({txt:null}),valor.v);if(v)recibe(v);}catch(e){}
   if(vigente(t))closeModal2();return;
  }
  D.bajar(nombre,textoNoi(d.filas,vigencia));
  toast('TXT de NOI generado: '+plural(d.filas.length,'aumento','aumentos')+'.','ok');if(vigente(t))closeModal2();
 }

 /* ---------- IDSE ---------- */
 async function abrirIdse(){if(await guardar(true))return A().ir('IDSE','SALARIOS');}
 /* Para el DISPMAG (111) de un centro. ajuste: modificaciones del ajuste guardado, o null si no hay. aplicados: aumentos ya puestos en
    las fichas, también de ajustes anteriores, con la fecha en que rigen. idse: con qué SDI y fecha salió cada quien. Los dos se toman de
    todos los centros: la persona pudo venir de otro. */
 async function paraIdse(obraId){
  const c=await sb.from('config').select('clave,personas:valor->personas,aplicados:valor->aplicados,idse:valor->idse').like('clave',CLAVE+'%');if(c.error)throw c.error;
  const junta=(k,t)=>{const n={};for(const x of c.data)for(const [id,xs] of Object.entries(x[k]||{}))n[id]=[...(n[id]||[]),...xs].sort((a,b)=>String(a[t]).localeCompare(String(b[t])));return n;},aplicados=junta('aplicados','ap'),idse=junta('idse','t');
  if(!Object.keys(c.data.find(x=>x.clave===CLAVE+obraId)?.personas||{}).length)return {ajuste:null,aplicados,idse};
  const d=await leer(obraId);if(!d.plan)return {ajuste:null,aplicados,idse};
  const x={vigencia:d.plan.vigencia,hoy:today(),guardados:d.guardados,noi:d.plan.noi,otros:d.otros,aplicados:d.plan.aplicados},rs=d.fichas.filter(w=>w.estatus==='ACTIVO'&&d.plan.personas[w.id]).map(w=>renglon(w,d.plan.personas[w.id],x)).filter(r=>r.sube||r.errores.length);
  return {aplicados,idse,ajuste:{vigencia:x.vigencia,fechas:d.plan.fechas||[],movimientos:rs.filter(r=>!r.errores.length).map(r=>({trabajador_id:r.id,sdi:r.sdi,sdi_previo:r.sdiAntes,escrito:r.p.t||null,de_ficha:r.sdiFicha})),fuera:rs.filter(r=>r.errores.length).length}};
 }
 /* xs: [{id,sdi,fecha}] que salieron en un DISPMAG. Devuelve lo anotado, o null si este usuario no puede escribir el ajuste (el servidor pide acceso total). */
 async function anotarIdse(obraId,xs){
  if(!xs.length||!puede())return null;
  const t=ahora(),lim=new Date(Date.parse(t)-183*864e5).toISOString();
  return (await escribir(obraId,antes=>{
   const n={};for(const [id,ys] of Object.entries(antes.idse||{})){const q=ys.filter(h=>h.t>lim);if(q.length)n[id]=q;}
   for(const {id,sdi,fecha} of xs)n[id]=[...(n[id]||[]),{sdi,fecha,t}].slice(-4);
   return {idse:n};
  })).idse;
 }

 /* ---------- Fichas ---------- */
 async function abrirFichas(){
  if(st.leyendo)return;
  const t=st.turno,hoy=today(),av=[];let alto='',c=null;
  // El neto se guarda en la ficha: se calcula con los valores fiscales de este momento, no con los que había al abrir la página. Se leen
  // antes de guardar: lo que se capture mientras tanto también queda en el ajuste.
  st.leyendo='Leyendo los valores fiscales…';pintarPie();
  try{await valoresFiscalesFrescos();}catch(e){alto=textoError(e);}
  if(!vigente(t))return;st.leyendo='';pintarPie();
  if(!await alDia(t)||el('ajf'))return;const v=st.plan.vigencia;
  const van=st.filas.filter(r=>r.estado==='PENDIENTE'),extra=st.filas.filter(r=>r.recalcula),mal=st.filas.filter(r=>r.estado==='REVISAR').length,faltan=provisional(),pactados=van.filter(r=>r.pactado);let con=false;
  encima(cabeza('Aplicar a las fichas','ajf')+`<p id="ajf-estado" class="idse-estado" role="status">Revisando las nóminas del centro…</p><div id="ajf-avisos" class="idse-avisos"></div>
   ${extra.length?`<label class="cmp-vacios"><input type="checkbox" id="ajf-extra"> Recalcular también SDI y neto de ${plural(extra.length,'persona que ya tiene','personas que ya tienen')} su salario nuevo</label>`:''}<div id="ajf-lista"></div>
  </div><div class="m-foot"><button type="button" class="btn" id="ajf-cerrar" onclick="closeModal2()">Cerrar</button><button type="button" class="btn dark" id="ajf-ya" disabled></button></div>`,'fichas');
  const raiz=el('ajf'),abierto=()=>vigente(t)&&el('ajf')===raiz,quienes=()=>con?[...van,...extra]:van,pasa=(a,b)=>a===b?b:a+' → '+b;
  const ver=listo=>{
   const xs=quienes();el('ajf-lista').innerHTML=xs.length?tablaChica([['No.'],['Trabajador'],['Salario diario','idse-num'],['SDI','idse-num'],['Neto','idse-num']],xs.map(r=>[r.no??'—',r.nombre,pasa(mxn(r.ficha),mxn(r.nuevo)),pasa(String(Number(r.w.sdi)||0),String(r.sdi)),pasa(mxn(r.w.sal_semanal||0),mxn(r.neto))])):'';
   el('ajf-ya').textContent='Aplicar a '+plural(xs.length,'ficha','fichas');if(!listo)return;
   el('ajf-estado').textContent=alto?'Todavía no se pueden aplicar.':xs.length?plural(xs.length,'ficha cambia','fichas cambian')+' su salario diario, SDI y neto.':'Todas las fichas ya tienen el salario nuevo.';el('ajf-ya').disabled=!!alto||!xs.length;
  };
  ver(false);
  if(hoy<v)alto='Se aplican a partir del '+dmy(v)+', el día en que rigen. Antes cambiarían las nóminas que aún no se autorizan. Los archivos de NOI e IDSE no dependen de este paso.';
  else if(!alto){
   try{c=await sb.from('control_cierres_nomina').select('id,semana,estado,desde:snapshot->>desde,hasta:snapshot->>hasta').eq('obra_id',st.obra.id).neq('estado','CANCELADO');}catch(e){c={error:e};}
   if(!abierto())return;
   const nomina=x=>'la S'+x.semana+' ('+dmy(x.desde)+' al '+dmy(x.hasta)+')';
   if(c.error)alto='No se pudieron revisar las nóminas del centro: '+textoError(c.error)+' Cierra y vuelve a intentar.';
   else{
    const cerrada=c.data.filter(x=>['AUTORIZADO','TIMBRADO','PAGADO'].includes(x.estado)&&x.hasta>=hoy),abiertas=c.data.filter(x=>['BORRADOR','REVISADO'].includes(x.estado)&&x.desde&&x.desde<v).sort((a,b)=>a.desde.localeCompare(b.desde));
    if(cerrada.length)alto='Ya se autorizó '+cerrada.map(nomina).join(', ')+' y todavía no termina: mientras tanto no se pueden cambiar salarios. Espera a que termine o pide su reapertura.';
    if(abiertas.length)av.push('Sin autorizar: '+abiertas.slice(-6).map(nomina).join(', ')+'. Se calcularían con el salario nuevo, aunque empezaron antes. Autorízalas primero.');
    else av.push('Autoriza primero las nóminas anteriores al '+dmy(v)+': las que falten se calcularían con el salario nuevo.');
   }
  }
  if(faltan.length)av.push('Falta capturar '+faltan.join(', ')+' de '+v.slice(0,4)+' en Sistema › Valores fiscales. El neto se guardaría con los valores anteriores; cuando los captures, vuelve aquí para recalcularlo.');
  if(pactados.length)av.push('Hoy cobran un neto distinto del que da su salario: '+algunas(pactados.map(r=>persona(r.w)))+'. Se les pondrá el calculado; si es un sueldo pactado, escríbelo en su ficha después de aplicar.');
  if(mal)av.push(plural(mal,'persona no se aplica porque tiene algo por corregir.','personas no se aplican porque tienen algo por corregir.'));
  el('ajf-avisos').innerHTML=[...(alto?[alto]:[]),...av].map(x=>'<p class="idse-aviso" role="note">'+esc(x)+'</p>').join('');
  ver(true);if(el('ajf-extra'))el('ajf-extra').onchange=e=>{con=e.target.checked;ver(true);};
  el('ajf-ya').onclick=()=>aplicar(quienes());
 }
 async function aplicar(van){
  const t=st.turno,obra=st.obra,b=el('ajf-ya'),raiz=el('ajf');if(b.disabled||!puede())return;
  const cuerpo=el('aj-root'),extra=el('ajf-extra'),fallas=[],abierto=()=>vigente(t)&&el('ajf')===raiz;let hechas=0,i=0,corte='';
  b.disabled=el('ajf-cerrar').disabled=true;if(extra)extra.disabled=true;st.aplicando=true;cuerpo.inert=true;raiz.dataset.captura=APLICANDO;pintarPie();
  const soltar=()=>{cuerpo.inert=false;raiz.dataset.captura='';if(t===st.turno)st.aplicando=false;};
  // Antes de la primera ficha queda anotado lo que NOI tiene: después la ficha ya no lo dice.
  try{
   const v=await escribir(obra.id,antes=>({noi:trasFichas(antes.noi||{},van,today()),aplicados:anotarAplicados(antes.aplicados,van,antes.vigencia)}),st.v);
   if(!v){soltar();if(vigente(t)){toast('Otra persona cambió este ajuste mientras tanto: revisa otra vez la lista. No se aplicó ninguna ficha.','err');pintarPie();if(abierto()){closeModal2();return abrirFichas();}}return;}
   if(vigente(t)){st.v=v.v;st.noi=copia(v.noi);st.aplicados=copia(v.aplicados);}
  }
  catch(e){soltar();toast('No se aplicó ninguna ficha: '+textoError(e),'err');if(vigente(t)){pintarPie();if(abierto())closeModal2();}return;}
  const uno=async()=>{
   while(i<van.length&&!corte&&vigente(t)){
    const r=van[i++],cambios={sd:r.nuevo,sdi:r.sdi,sal_semanal:r.neto,actualizado_por:USER.email};markWrite();
    let x;try{x=await sb.from('trabajadores').update(cambios).eq('id',r.id).eq('obra_id',obra.id).eq('estatus','ACTIVO').eq('updated_at',r.w.updated_at).select('id,updated_at');}catch(e){x={error:e};}
    if(!x.error&&x.data?.length===1){Object.assign(r.w,{sd:r.nuevo,sdi:r.sdi,sal_semanal:r.neto,updated_at:x.data[0].updated_at});hechas++;}
    else{fallas.push([r.no??'—',r.nombre,x.error?textoError(x.error):'Su ficha cambió mientras tanto: vuelve a abrir el ajuste y revísala']);if(x.error&&/autorizada/i.test(x.error.message||''))corte=textoError(x.error);}
    if(abierto())el('ajf-estado').textContent='Aplicando… '+(hechas+fallas.length)+' de '+van.length;
   }
  };
  await Promise.all(Array.from({length:Math.min(3,van.length)},uno));markWrite();soltar();
  const faltan=van.length-hechas;
  if(OBRA?.id===obra.id&&hechas)Promise.resolve(loadObraData(OBRA.id,{trasGuardar:['trabajadores']})).catch(()=>{});
  toast(faltan?hechas+' de '+plural(van.length,'ficha actualizada','fichas actualizadas')+' en '+obra.nombre+'; '+plural(faltan,'quedó igual.','quedaron igual.'):plural(hechas,'ficha actualizada.','fichas actualizadas.'),faltan?'err':'ok');
  if(!vigente(t))return;
  recalcular();ponerVigencia();pintar();
  if(!abierto())return;
  if(!fallas.length)return closeModal2();
  el('ajf-estado').textContent=hechas+' de '+van.length+' fichas actualizadas.'+(corte?' Se detuvo: '+corte:'');el('ajf-cerrar').disabled=false;el('ajf-lista').innerHTML='';
  el('ajf-avisos').innerHTML='<h3 class="aj-sub">Quedaron igual</h3>'+tablaChica([['No.'],['Trabajador'],['Motivo']],[...fallas,...van.slice(i).map(r=>[r.no??'—',r.nombre,'No se intentó'])]);
 }
 root.PLATINUM_AJUSTE=Object.freeze({abrir,paraIdse,anotarIdse,vigenciaInicial,minimoDe,netoEn,poner,renglon,paraNoi,deOtros,segun,trasTxt,trasFichas,cenir,depurar,anotarAplicados,sinAltasNuevas,textoNoi,numero,ACCIONES,_estado:()=>st});
})(window);
