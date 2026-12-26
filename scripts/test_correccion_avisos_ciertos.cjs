// Avisos y vínculos ciertos, comprobados uno por uno el 24/12/2026. Código real de los módulos con datos ficticios, sin red ni escrituras.
'use strict';
const {tomar,caja,base,correr,modulo,plano,settle,assert}=require('./soporte_correccion_cheques.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(plano(a??null),b,m);n++;},ok=(v,m)=>{assert(v,m);n++;};
const campos=(c,o)=>c.document.body.insertAdjacentHTML('beforeend',Object.entries(o).map(([k,v])=>`<input id="${k}" value="${v}">`).join(''));
const cambio=(c,id,v)=>{c.$(id).value=v;c.$(id).dispatchEvent(new c.Event('change',{bubbles:true}));};
(async()=>{
 // 29 · La constancia de defunción no afirma $0.00 cuando nadie capturó el importe.
 {const hojas=[],c=caja({avisoPatronHTML:()=>'',numLetras:v=>'LETRAS '+v,docWin:h=>hojas.push(h),bajaDocBase:()=>({cc:{lugar:'X'},e:{},fmtL:v=>v,EMP:'EMPRESA',codigo:'P'})});
  correr(c,tomar('29-bajas-creditos-motor.js',['importeDocumento','openDefuncion']));const sale=m=>{c.WORKERS=[{id:'w',nombre:'UNO',estatus:'BAJA',monto_finiquito:m}];correr(c,"openDefuncion('w')");return hojas.at(-1).match(/ascienden a <b>(.*?)<\/b>/)[1];};
  ok(/^\$_{6,}/.test(sale(null))&&/^\$_{6,}/.test(sale(undefined)),'sin importe queda el espacio');eq([sale(0).slice(0,5),sale(5123.4).slice(0,8)],['$0.00','$5123.40'],'cero capturado e importe se conservan');}

 // 29 · Recálculo INFONAVIT: sin respuesta no se asegura que nada cambió, y un error del servidor no sale como éxito.
 {const c=caja({recalcTabla:()=>'TABLA',cargarRecalcInfonavit:async()=>{},recalcBadge:()=>''});c.document.body.insertAdjacentHTML('beforeend','<button id="ri-aplicar"></button><div id="ri-out"></div>');
  let r;c.sb={rpc:async()=>r};correr(c,tomar('00-configuracion-utilidades.js',['ERRORES_CLAROS','textoError'])+tomar('29-bajas-creditos-motor.js',['recalcInfonavit']));const di=async(a,x)=>{r=x;await correr(c,`recalcInfonavit('${a}')`);return c.$('ri-out').textContent;};
  const duda=/No se confirmó.*Pudo haberse aplicado/,nada=/No se completó.*No se cambió ningún crédito/;
  ok(duda.test(await di('APLICAR',{error:{message:'Sin conexión.',code:''}}))&&duda.test(await di('APLICAR',{data:null})),'al aplicar sin respuesta, lo dice');ok(/sin respuesta\. Pudo/.test(await di('APLICAR',{data:null}))&&/sin respuesta\. No se cambió/.test(await di('SIMULAR',{data:null}))&&/el servidor no indicó el motivo\. No se cambió/.test(await di('APLICAR',{data:{resultado:'ERROR'}})),'respuesta vacía o sin motivo se dice con palabras');
  ok(nada.test(await di('APLICAR',{error:{message:'Ocupado',code:'P0001'}}))&&nada.test(await di('SIMULAR',{error:{message:'Sin conexión.',code:''}})),'rechazo con código o simulación: nada cambió');
  c.avisos.length=0;ok(nada.test(await di('APLICAR',{data:{resultado:'ERROR',mensaje:'falló',afectados:0}}))&&!c.avisos.length,'error general del servidor');eq([await di('APLICAR',{data:{resultado:'OK',afectados:2}}),c.avisos[0][1]],['TABLA','ok'],'éxito');}

 // 36 · ST-7: el caso IMSS se propone sólo si es de ese hecho, y su rótulo dice de qué es.
 {const c=caja({fechaMexico:v=>String(v).slice(0,10)});c.document.body.insertAdjacentHTML('beforeend','<select id="st7-inc"></select><select id="st7-caso"></select>');campos(c,{'st7-w':'w','st7-folio':'','st7-acc':''});
  correr(c,tomar('36-imss-sin-servicio-st7.js',['st7Fecha','st7AInput','st7InputAhora','st7ISO','ctrlST7Vinculos','ctrlST7Caso','ctrlST7Precargar']));
  const inc={id:'i1',trabajador_id:'w',fecha_hora:'2026-12-20T15:30:00Z',tipo:'ACCIDENTE'},caso=x=>({id:'k',trabajador_id:'w',incidente_id:null,ramo_certificado:'RIESGO_TRABAJO',certificado_desde:'2026-12-20',...x});
  const elige=(casos,i=[inc])=>{c.window._ST7VINCULOS={inc:i,casos};correr(c,'ctrlST7Vinculos()');return [c.$('st7-inc').value,c.$('st7-caso').value];};
  eq([elige([caso({ramo_certificado:'MATERNIDAD',certificado_desde:'2026-10-01'})]),elige([caso({incidente_id:'otro'})]),elige([caso({certificado_desde:'2026-03-01'})])],[['i1',''],['i1',''],['i1','']],'maternidad, otro accidente o riesgo anterior: no se vincula solo');
  eq([elige([caso({incidente_id:'i1'}),caso({id:'m',ramo_certificado:'MATERNIDAD'})]),elige([caso()]),elige([caso({ramo_certificado:'ENFERMEDAD_GENERAL',probable_riesgo_trabajo:true})]),elige([caso()],[])],[['i1','k'],['i1','k'],['i1','k'],['','k']],'el del mismo hecho sí');
  elige([caso({ramo_certificado:'MATERNIDAD',certificado_desde:'2026-10-01'})]);ok(/Caso IMSS · MATERNIDAD · 01\/10\/2026/.test(c.$('st7-caso').textContent),'se ve de qué es el caso');
  // Con varios incidentes el caso se propone al elegir el incidente a mano, y nunca el de otro accidente.
  {const mar={...inc,id:'i0',fecha_hora:'2026-03-02T15:30:00Z'},pon=id=>{c.$('st7-inc').value=id;correr(c,modulo('36-imss-sin-servicio-st7.js').match(/id="st7-inc" onchange="(.*?)"/)[1]);return [c.$('st7-caso').value,c.$('st7-folio').value];};
   eq([elige([caso({incidente_id:'i1',folio_st7:'F-DIC'})],[mar,inc]),pon('i1'),pon('i0')],[['',''],['k','F-DIC'],['','']],'ligado al incidente elegido');
   eq([elige([caso({certificado_desde:'2026-03-02',folio_st7:'F-MAR'})],[mar,inc]),pon('i1'),pon('i0')],[['',''],['',''],['k','F-MAR']],'sin ligar: el de marzo no se pega al accidente de diciembre');
   eq([elige([caso({certificado_desde:'2026-12-20',folio_st7:'F-DIC'})],[mar,inc]),pon('i0'),pon('i1')],[['',''],['',''],['k','F-DIC']],'ni el de diciembre al de marzo');eq([elige([caso({certificado_desde:null})],[mar,inc]),pon('i0')],[['',''],['','']],'sin fecha no se sabe de cuál es');
   elige([caso(),caso({id:'k2'}),caso({id:'k3',incidente_id:'i0'})],[mar,inc]);c.$('st7-caso').value='k2';eq([pon('i1')[0],pon('i0')[0]],['k2','k2'],'el elegido a mano se conserva');c.$('st7-caso').value='k3';eq(pon('i1')[0],'','salvo que sea de otro incidente');
   elige([caso()]);c.$('st7-caso').value='';eq([pon('')[0],pon('i1')[0]],['',''],'«Ninguno» elegido a mano también se conserva');eq(elige([caso()]),['i1','k'],'otro trabajador empieza limpio');c.$('st7-folio').value='';}
  // Las horas se escriben y se leen en hora del centro aunque el equipo tenga otra zona.
  campos(c,{'st7-rec':'2026-12-20T08:00'});const zona=process.env.TZ;for(const z of ['America/Cancun','America/Tijuana','America/Mexico_City']){process.env.TZ=z;eq([correr(c,"st7ISO('st7-rec')"),correr(c,"st7AInput('2026-12-20T15:30:00Z')")],['2026-12-20T14:00:00.000Z','2026-12-20T09:30'],z);}
  if(zona===undefined)delete process.env.TZ;else process.env.TZ=zona;}

 // 37 · Si la comparación no se pudo actualizar, la tabla no dice que es la base actual.
 {const c=caja({textoError:e=>e.message});c.document.body.insertAdjacentHTML('beforeend','<p id="ia-msg"></p><div id="ia-out"></div><button id="ia-actualizar"></button>');campos(c,{'ia-search':''});c.document.body.insertAdjacentHTML('beforeend','<select id="ia-filtro"></select>');
  let r;c.sb={rpc:async()=>r};const s=tomar('37-avisos-infonavit.js',['infAvisoActualizar']);ok(/st\.fresca==='ANTERIOR'\?'Comparación anterior: no se pudo actualizar/.test(modulo('37-avisos-infonavit.js')),'el rótulo tiene su texto');
  correr(c,'var INFAVI={empresa:"E",rp:"R",actual:{avisos:[],fecha_corte:"2026-12-20T10:00"},resultado:[],fresca:false,busy:false},pinta=0;function infAvisoRender(){pinta++;}'+s);const paso=async x=>{r=x;await correr(c,'infAvisoActualizar()');return [correr(c,'INFAVI.fresca'),c.$('ia-msg').textContent];};
  const corte={error:{message:'sin red'}},bien={data:[]};eq([await paso(corte),await paso(bien),await paso(corte),await paso(bien)],[[false,'No se pudo comparar: sin red'],[true,''],['ANTERIOR','No se pudo comparar: sin red'],[true,'']],'fotografía, actual, anterior y actual otra vez sin el aviso viejo');
  c.$('ia-msg').textContent='Comparación archivada.';eq((await paso(bien))[1],'Comparación archivada.','otros avisos se conservan');}

 // 79 · Quincenal sin quincena elegida no se archiva como «Primera».
 {const s=modulo('79-importacion-bancaria-interfaz.js'),t=s.match(/<select data-bh-quincena>(.*?)<\/select>/)[1],c=caja();const abre=q=>{const h=correr(c,`((opciones)=>\`${t}\`)(${JSON.stringify(q)})`);return h.match(/value="(\d?)" selected/g);};
  eq([abre({}),abre({quincena:1}),abre({quincena:2}),abre({quincena:'2'})],[['value="" selected'],['value="1" selected'],['value="2" selected'],['value="2" selected']],'una sola opción elegida y la correcta');}

 // 88 · Aguinaldo: agregar la CLABE de otra cuenta avisa; completar la de la misma cuenta no.
 {const s=modulo('88-conciliador-aguinaldo.js'),a=s.indexOf('const cuenta=dig(w.clabe)||dig(w.cuenta),mask='),linea=s.slice(a,s.indexOf('\n',a)),c=caja();
  const cond=s.slice(s.indexOf("i.pago==='TRANSFERENCIA'&&mask&&"),s.indexOf("?'La cuenta cambió después")),avisa=(w,m)=>correr(c,`((w,i)=>{const dig=v=>String(v??'').replace(/\\D/g,'');${linea}return Boolean(${cond});})(${JSON.stringify(w)},{pago:'TRANSFERENCIA',cuenta_mask:'${m}'})`);
  eq([avisa({cuenta:'1512345678',clabe:'072180009876543213'},'5678'),avisa({cuenta:'1512345678',clabe:'012180015999999991'},'5678'),avisa({cuenta:'1599990000'},'5678')],[true,true,true],'cuenta distinta');
  eq([avisa({cuenta:'1512345678'},'5678'),avisa({cuenta:'1512345678',clabe:'012180015123456784'},'5678'),avisa({cuenta:'1512345678',clabe:'012180015123456784'},'6784'),avisa({cuenta:'1512345678'},'')],[false,false,false,false],'la misma cuenta');eq([avisa({cuenta:'4152313312345676',clabe:'012180015987654320'},'5676'),avisa({cuenta:'4152313312345676',clabe:'012180015987654320'},'1111')],[false,true],'tarjeta de 16 dígitos: la CLABE no lleva su número');}

 // 89 · Otra semana retira la lista y lo elegido; una cancelación rechazada no se anuncia como hecha.
 {const llamadas=[],c=caja({crypto:{randomUUID:()=>'op'},semObra:()=>49,isoWeek:()=>49,WORKERS:[{id:'w1',no_trab:101,nombre:'UNO'}]});let rechazo=[];
  c.sb={rpc:async(_,p)=>{const a=p.p_accion,d=p.p_datos||{};llamadas.push([a,plano(d)]);
   if(a==='PENDIENTES')return {data:{filas:[{trabajador_id:'w1',numero:101,nombre:'UNO',concepto:'NOMINA',importe_confirmado:800,prerregistro:d.semana===49?{id:'pr',estado:'PENDIENTE'}:null}],total:1,por_pagina:50,conteos:{nomina:9},prerregistro_abierto:true}};
   return {data:{cancelados:[],rechazados:rechazo}};}};
  correr(c,modulo('89-cheques-preregistro.js'));c.window.PLATINUM_CHEQUES_PRERREGISTRO.pendientes({semana:49});await settle();
  const cancela=async()=>{c.document.querySelector('[data-cpp-cancelar]').click();c.$('cpp-cancela-motivo').value='Ya registró su cuenta';c.document.querySelector('[data-cpp-cancelar-si]').click();await settle();return c.avisos.at(-1);};
  rechazo=[{motivo:'NO_ENCONTRADO'}];eq(await cancela(),['No se canceló: el prerregistro ya no está en este periodo.','err'],'rechazada');for(const [m,t] of [['CHEQUE_CREADO','ya se creó su cheque.'],['CUBIERTO_TRANSFERENCIA','ya quedó cubierto con una transferencia.']]){rechazo=[{motivo:m}];eq(await cancela(),['No se canceló: '+t,'err'],m);}rechazo=[];eq((await cancela())[1],'ok','cancelada');
  const viejo=c.document.querySelector('[data-cpp-cancelar]');cambio(c,'cpp-semana','50');ok(!viejo.isConnected&&c.$('cpp-prerregistrar').disabled,'la lista de la S49 se retira al instante');await settle();
  eq([llamadas.at(-1)[1].semana,c.document.querySelectorAll('[data-trabajador]').length],[50,1],'y se consulta la S50');
  cambio(c,'cpp-semana','');await settle();ok(/Escribe el número de semana/.test(c.$('cpp-error').textContent)&&!c.document.querySelector('[data-trabajador]'),'sin semana válida no queda una lista vieja');}
 // 23 · El Excel de vacaciones dice qué es del año elegido y qué es del periodo vigente; el selector llega al primer año registrado.
 {const s=modulo('23-vacaciones.js');ok(/VACACIONES GOZADAS EN \$\{anio\} · SALDO Y PRIMA VIGENTES AL/.test(s)&&/'GOZADOS EN '\+anio,'SALDO VIGENTE'/.test(s),'rótulos del Excel');
  const a=s.indexOf('const sel=$('),b=s.indexOf('\n  }',a)+4,c=caja();c.document.body.insertAdjacentHTML('beforeend','<select id="vac-anio"></select>');const hoy=new Date().getFullYear();
  const anios=(vac,elige)=>{c.VAC=vac;if(elige)c.$('vac-anio').value=String(elige);correr(c,'{'+s.slice(a,b)+'}');delete c.$('vac-anio')._v;const o=[...c.document.querySelectorAll('#vac-anio option')].map(x=>Number(x.value));return [o[0],o.at(-1),Number(c.$('vac-anio').value)];};
  const v=(f,x={})=>({fecha_inicio:f,tipo:'VACACIONES',activo:true,...x});
  eq([anios([]),anios([v('2022-05-10'),v('0022-01-01'),v('2019-01-01',{activo:false}),v('2018-01-01',{tipo:'PERMISO'})],2025),anios([],2022)],[[hoy+1,2024,hoy],[hoy+1,2022,2025],[hoy+1,2024,hoy]],'años disponibles y elegido');}
/* CASOS */
 console.log(`PASS avisos y vínculos ciertos: ${n} comprobaciones.`);
})().catch(e=>{console.error(e);process.exit(1);});
