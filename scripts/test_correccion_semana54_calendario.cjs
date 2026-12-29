// Calendario de los centros: aviso cuando faltan menos de 8 periodos, propuesta de los siguientes, quincenas con clave propia
// desde 2027 y cambio de la fecha de inicio con confirmación. Funciones reales de los módulos; datos sintéticos.
'use strict';const assert=require('node:assert/strict'),{contexto,semanas,quincenas}=require('./soporte_semana54.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepStrictEqual(JSON.parse(JSON.stringify(a)),b,m);n++;},ok=(c,m)=>{assert(c,m);n++;};
const J={id:'J',nombre:'CENTRO J',empresa_codigo:'JIRE',tipo:'OBRA',fecha_inicio:null,semana_base:null},Q={id:'Q',nombre:'CENTRO Q',empresa_codigo:'PLATINUM',tipo:'OFICINA',fecha_inicio:'2026-03-30',semana_base:null},P={id:'P',nombre:'CENTRO P',empresa_codigo:'PLATINUM',tipo:'OBRA',fecha_inicio:'2026-03-30',semana_base:null};
const forma=x=>`<input id="${x}-sem"><p id="${x}-sem-ayuda"></p><input id="${x}-d1"><input id="${x}-d2">`;
(async()=>{
 const CJ=semanas('J','2026-07-27',1,32,53),CQ=[...quincenas('Q',2026,q=>q),...quincenas('Q',2027,q=>2700+q)];
 // 1) Aviso de periodos por agotarse (último: 26 jul – 1 ago 2027)
 for(const [hoy,quedan] of [['2027-06-01',null],['2027-06-15',6],['2027-07-28',0]]){
  const {PER,box}=contexto({obras:[J],calendarios:{J:CJ},hoy});await PER.cargar('J');const a=PER.avisoVigencia(J);
  if(quedan==null){ok(a===null,hoy+': con 8 o más periodos no se avisa');continue;}
  ok(a.restantes===quedan&&a.hasta==='2027-08-01'&&/Agrega los siguientes periodos/.test(a.texto),hoy+': avisa que quedan '+quedan);
  box.puedeEditarTrabajador=()=>true;ok(/data-aviso-calendario/.test(box.avisoCalendarioCentro())&&/abrirCalendario\('SEMANAL'\)/.test(box.avisoCalendarioCentro()),'aviso con acceso al calendario');
  box.puedeEditarTrabajador=()=>false;ok(!/<button/.test(box.avisoCalendarioCentro()),'consulta ve el aviso sin botón');}
 {const {PER,box}=contexto({obras:[J],calendarios:{J:CJ},hoy:'2027-08-10'});await PER.cargar('J');ok(/terminó el 1 ago 2027/.test(PER.avisoVigencia(J).texto),'calendario terminado');void box;}
 {const {PER}=contexto({obras:[P],calendarios:{P:[]},hoy:'2027-06-15'});await PER.cargar('P');ok(PER.avisoVigencia(P)===null,'las semanas de PLATINUM corren solas: sin aviso');}
 // 2) Siguiente periodo propuesto
 {const {PER}=contexto({obras:[J],calendarios:{J:CJ},hoy:'2027-07-28'});await PER.cargar('J');const s=PER.propuesta('J','SEMANAL');eq([s.desde,s.hasta,s.clave_operativa,s.numero_noi],['2027-08-02','2027-08-08',54,85],'después de la clave 53 sigue la 54');}
 {const {PER}=contexto({obras:[Q],calendarios:{Q:CQ.slice(0,24)},hoy:'2026-12-22'});await PER.cargar('Q');const s=PER.propuesta('Q','QUINCENAL');eq([s.desde,s.hasta,s.clave_operativa],['2027-01-01','2027-01-15',2701],'la primera quincena de 2027 no reutiliza la clave 1 ni una semana');}
 // 3) Centro con quincenas: semana y quincena no se confunden; cada formulario propone la vigente
 for(const [hoy,clave,d1,d2] of [['2026-12-22','24','2026-12-16','2026-12-31'],['2027-01-05','2701','2027-01-01','2027-01-15'],['2027-01-18','2702','2027-01-16','2027-01-31']]){
  const {PER,box,document,R}=contexto({obras:[Q],calendarios:{Q:CQ},hoy,html:forma('py')+'<select id="py-periodo"><option value="SEMANAL">S</option><option value="QUINCENAL">Q</option></select>'+forma('cc')+'<select id="cc-per"><option>SEMANAL</option><option>QUINCENAL</option></select>'});await PER.cargar('Q');
  const v=x=>['-sem','-d1','-d2'].map(k=>document.getElementById(x+k).value);
  document.getElementById('py-periodo').value='QUINCENAL';box.periodoSincroniza('py');eq(v('py'),[clave,d1,d2],hoy+': proyección quincenal');
  document.getElementById('cc-per').value='QUINCENAL';box.periodoSincroniza('cc');eq(v('cc')[0],Number(clave)>520?clave:String(R('isoWeek()')),hoy+': la fotografía conserva el número de semana mientras la quincena no tiene uno propio');
  document.getElementById('py-periodo').value='SEMANAL';box.periodoSincroniza('py');eq(v('py'),[String(R('isoWeek()')),...R('semRange(isoWeek())')],hoy+': de vuelta a la semana del centro');
  if(clave==='2701'){document.getElementById('py-periodo').value='QUINCENAL';document.getElementById('py-sem').value='2801';box.semSincroniza('py-sem','py-d1','py-d2');
   eq(v('py').slice(1),['',''],'quincena sin calendario: no quedan las fechas anteriores');ok(/quincena 1 de 2028 no está en el calendario/.test(document.getElementById('py-sem-ayuda').textContent),'y se explica');
   document.getElementById('py-sem').value='2701';box.semSincroniza('py-sem','py-d1','py-d2');ok(document.getElementById('py-sem-ayuda').textContent==='Nómina quincenal 1 de 2027','texto de ayuda');}
 }
 // 4) Fecha de inicio: el cambio se revisa antes de guardar
 {const efecto=h=>({mueve_semanas:true,base_fija:false,con_historial:h,semana_1_actual:'2026-03-30',semana_1_nueva:'2026-04-06',semana_hoy_actual:41,semana_hoy_nueva:40,historial:{cheques:h?19:0}});
  for(const h of [true,false]){
   const x=contexto({obras:[P],calendarios:{P:[]},hoy:'2027-01-05',html:'<input id="eo-fi" value="2026-03-30"><div id="eo-efecto"></div>',rpc:async()=>({data:efecto(h)})}),{box,document,llamadas,avisos,PER}=x;await PER.cargar('P');
   const $=i=>document.getElementById(i),marcar=v=>{for(const r of document.querySelectorAll('input[name="eo-modo"]')){r.checked=r.getAttribute('value')===v;if(r.checked)r.setAttribute('checked','');else r.removeAttribute('checked');}};
   const q0=document.querySelector.bind(document);document.querySelector=s=>s==='input[name="eo-modo"]:checked'?[...document.querySelectorAll('input[name="eo-modo"]')].find(r=>r.hasAttribute('checked'))||null:q0(s);
   ok(/desde el .*30.*hoy es la semana 41/.test(box.eoNumeracion(P)),'la pantalla explica desde cuándo se cuenta');
   ok(await box.eoInicioDatos('P',P)===false,'sin cambio de fecha no hay nada que confirmar');
   $('eo-fi').value='2026-04-06';ok(await box.eoInicioDatos('P',P)===null&&/Revisa el efecto/.test(avisos.at(-1)[1]),'primero muestra el efecto; no guarda');
   ok(llamadas.at(-1)[0]==='control_inicio_centro'&&llamadas.at(-1)[1].p_accion==='EFECTO','sólo consulta el efecto');
   ok(/semana 41/i.test($('eo-efecto').textContent)&&/semana 40/i.test($('eo-efecto').textContent)&&/19 cheque/.test($('eo-efecto').textContent)===h,'antes y después, con lo que ya existe');
   if(h){eq((await box.eoInicioDatos('P',P)).modo,'CONSERVAR','con historial se propone conservar los números');
    marcar('RENUMERAR');$('eo-frase').value='';$('eo-motivo').value='';ok(await box.eoInicioDatos('P',P)===null&&/RENUMERAR SEMANAS/.test(avisos.at(-1)[1]),'renumerar exige la frase');
    $('eo-frase').value='renumerar semanas';ok(await box.eoInicioDatos('P',P)===null&&/motivo/.test(avisos.at(-1)[1]),'y el motivo');
    $('eo-motivo').value='Se capturó mal la fecha';eq(await box.eoInicioDatos('P',P),{obra_id:'P',fecha:'2026-04-06',fecha_leida:'2026-03-30',modo:'RENUMERAR',confirmacion:'RENUMERAR SEMANAS',motivo:'Se capturó mal la fecha'},'datos completos para el servidor');}
   else{ok(await box.eoInicioDatos('P',P)===null&&/Elige/.test(avisos.at(-1)[1]),'sin historial hay que elegir');marcar('RENUMERAR');eq((await box.eoInicioDatos('P',P)).modo,'RENUMERAR','sin historial se renumera sin frase');}
  }}
 console.log('PASS calendario y numeración del centro: '+n+' comprobaciones.');
})().catch(e=>{console.error(e);process.exitCode=1;});
