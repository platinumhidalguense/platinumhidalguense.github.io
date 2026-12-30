/* Horas extra de la semana en una sola rejilla: importes antes de guardar, guardado en orden de fecha y resultado por renglón.
   También: al guardar faltas se llega al Excel de NOI en su misma nómina, y al terminar un aviso INFONAVIT se vuelve a la lista.
   Código real de 29, 37, 57, 94 y 116 con un servidor en memoria. Datos ficticios. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),{parseHTML}=require('linkedom');
// Tabla de valores de la prueba: los de 2027 son inventados, sólo para poder calcular esa semana.
globalThis.valoresFiscalesDe=clave=>({SM_GENERAL:[['2026-01-01','2027-12-31',300]],UMA:[['2026-01-01','2027-12-31',110]]}[clave]||[]).map(([desde,hasta,valor])=>({desde,hasta,valor,fuente:'PRUEBA'}));
const DIR=path.join(__dirname,'../frontend/modulos/'),lee=f=>fs.readFileSync(DIR+f,'utf8'),J=require(DIR+'94-jornada-extra-core.js'),core=require(DIR+'56-calendario-core.js');
let n=0;const copia=v=>v===undefined?v:JSON.parse(JSON.stringify(v)),ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(copia(a),b,m);n++;};
const CORTE={message:'TypeError: Failed to fetch',code:''},cent=x=>Math.round(Number(x)*100)/100;
function montar({hoy='2026-12-27',lunes='2026-12-21',menu=true}={}){
 const {window,document}=parseHTML('<html><body><div id="m"></div><select id="fnoi-semana"></select></body></html>'),avisos=[],preguntas=[],fallas=[];
 Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._v??'';},set(v){this._v=v;}});
 const m={eventos:[],faltas:[],avisos,preguntas,fallas,orden:[],edita:true,navego:[],retro:false,antesDe:null,document},domingo=sumar(lunes,6);
 const persona=(i,x={})=>({id:'w'+i,no_trab:i,nombres:'PERSONA '+i,obra_id:'o',estatus:'ACTIVO',fecha_alta:'2026-01-05',periodo_pago:'SEMANAL',sal_semanal:2300,sd:400,sdi:420,...x});
 // Servidor: calcula cada captura con lo que la persona ya lleva guardado en la semana y no repite la misma clave.
 const calcular=(id,nueva)=>J.calcularSemana([...m.eventos.filter(e=>e.trabajador_id===id&&e.estado==='APLICADO'),...(nueva?[nueva]:[])].map(e=>({id:e.id,tipo:e.tipo,fecha:e.fecha_trabajada,fecha_pago:domingo,orden:e.created_at,captura:e.captura,congelado:null})));
 const rpc=async(nombre,{p_accion:a,p_datos:d})=>{
  const i=fallas.findIndex(f=>f[0]===a),f=i<0?null:fallas.splice(i,1)[0];if(f?.[1]==='red')return {error:CORTE};if(m.antesDe?.[0]===a){const g=m.antesDe[1];m.antesDe=null;g(d);}
  const p={semana:39,desde:lunes,hasta:domingo};let r;
  if(nombre==='control_jornada'){
   if(a==='LISTAR')r={eventos:m.eventos.filter(e=>e.trabajador_id===d.trabajador_id&&e.fecha_trabajada>=d.desde&&e.fecha_trabajada<=d.hasta)};
   else{
    const ya=m.eventos.find(e=>e.clave_idempotencia===d.clave_idempotencia);if(a==='CONFIRMAR'&&ya)r={id:ya.id,repetido:true};
    else{const x={id:'n',trabajador_id:d.trabajador_id,tipo:d.tipo,fecha_trabajada:d.fecha,fecha_pago:domingo,created_at:'9999',captura:{sd_registrado:400,salario_base:400,ordinario_incluido:true,jornada:{tipo:'DIURNA',horas:8},...d.captura}},c=calcular(d.trabajador_id,x),e=c.eventos.find(y=>y.id==='n'),firma='f'+m.eventos.filter(y=>y.trabajador_id===d.trabajador_id).length+d.fecha+d.captura.minutos;
     if(a==='PREVIA')r={firma,evento:e,totales:c.totales,captura:x.captura,fecha_pago:domingo,destino:p,origen:p,retroactivo:m.retro,conflictos:[]};
     else{if(d.firma!==firma)return {error:{code:'P0001',message:'La vista previa cambió'}};if(e.avisos.length&&!d.confirmar_avisos)return {error:{code:'P0001',message:'Falta confirmar'}};
      m.orden.push(d.trabajador_id+' '+d.fecha);m.eventos.push({...x,id:'e'+(m.eventos.length+1),created_at:String(1000+m.eventos.length),clave_idempotencia:d.clave_idempotencia,estado:'APLICADO',calculo:e,bruto:e.bruto,exento:e.exento});r={id:m.eventos.at(-1).id};}}}
  }else if(a==='PREVISUALIZAR')r={firma:'x',trabajador:{sal_semanal:2300},origen:p,destino:p,retroactivo:false,eventos:m.faltas.filter(e=>e.empleado_id===d.trabajador_id),descuentos:[]};
  else if(a==='GUARDAR'){m.faltas.push({id:'i'+m.faltas.length,empleado_id:d.trabajador_id,clase:'AUSENCIA',estado:'APLICADO',fecha_aplicacion:d.fecha,id_incidencia:2});r={id:'x'};}
  return f?.[1]==='perdida'?{error:CORTE}:{data:copia(r)};};
 const from=t=>{const q={};for(const k of ['select','order','lte','gte','limit','eq','is'])q[k]=()=>q;q.then=(a,b)=>Promise.resolve({error:null,data:copia({catalogo_incidencias:[{id:2,nombre:'Falta',clase:'AUSENTISMO',automatismo:'FALTA'}],incidencias_empleados:m.faltas,control_jornada_eventos:m.eventos.filter(e=>e.estado==='APLICADO')}[t]||[])}).then(a,b);return q;};
 const box=m.box={window,document,console,crypto,setTimeout:f=>setImmediate(f),clearTimeout(){},CSS:{escape:s=>s},Event:window.Event,VAC:[],DESC:[],USER:{id:'u'},OBRA:{id:'o',nombre:'CENTRO'},WORKERS:[1,2,3,4].map(i=>persona(i)),_uuid:()=>crypto.randomUUID(),
  $:id=>document.getElementById(id),esc:s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])),fmtD:s=>String(s||'').split('-').reverse().join('/'),fechaClara:s=>String(s),money:v=>Number(v||0).toFixed(2),fullName:w=>w.nombres,today:()=>hoy,textoError:e=>e.message,puedeEscribir:()=>true,
  toast:(t,c)=>avisos.push([c,t]),confirm:t=>{preguntas.push(t);return true;},modal:h=>{document.getElementById('m').innerHTML=h;},modal2(){},closeModal(){document.getElementById('m').innerHTML='';},closeModal2(){},openDetail(){},markWrite(){},loadObraData:async()=>{},puedeEditarTrabajador:()=>m.edita,exigeEdicion:()=>m.edita,conCentroCompleto:f=>f(),fetchAllRows:f=>f(),
  weekBounds:()=>[lunes,domingo],isoWeekDe:()=>39,asActivosSemana:()=>[...box.WORKERS],asVigenteSemana:(w,f)=>w.fecha_alta<=f,asGruposCuadrilla:g=>[{contratista:'C',cuadrilla:'1',gente:g}],asExcluidosEn:()=>['2026-12-25'],vacEsAjuste:()=>false,detalleDiasVac:()=>({laborables:[]}),
  FISC:()=>({sm:315.04}),retFecha:s=>new Date(s+'T12:00Z'),periodoPago:w=>w.periodo_pago||'SEMANAL',sueldoDelPeriodo:w=>Number(w.sal_semanal),proySueldoPeriodo:w=>({sueldo:Number(w.sal_semanal)}),perDe:()=>({dias:7}),retencionesDePeriodo:()=>({ds:[]}),retencionAplicadaPeriodo:()=>({monto:0}),retencionDiasExtra:()=>0,descuentoFaltasNOI:(w,f)=>({monto:300*f,normal:{neto:2300},conFaltas:{neto:2300-300*f}}),
  navBoton:e=>menu?{e}:null,navIrA:async e=>{m.navego.push(e);},sb:{rpc,from}};
 Object.assign(window,{PLATINUM_CALENDARIO_CORE:core,PLATINUM_JORNADA:J,PLATINUM_JORNADA_UI:{}});vm.createContext(box);require('./soporte_periodo_propio.cjs')(box);
 vm.runInContext(lee('121-guardado-confirmado.js')+'\n'+/async function unaVez[\s\S]*?\n}/.exec(lee('29-bajas-creditos-motor.js'))[0]+'\n'+lee('57-calendario-trabajador.js'),box);
 const $=id=>document.getElementById(id),tick=async(k=60)=>{for(let i=0;i<k;i++)await new Promise(r=>setImmediate(r));},casilla=(id,f)=>[...document.querySelectorAll('[data-k]')].find(b=>b.getAttribute('data-k')===id+'|'+f);
 return Object.assign(m,{$,tick,casilla,texto:()=>$('flt-cuerpo').textContent.replace(/\s+/g,' '),
  async abrir(op={}){await window.PLATINUM_CALENDARIO.faltasSemana({modo:'HORAS',...op});await tick();},
  pon(id,f,t){const c=casilla(id,f);c.value=t;$('flt-cuerpo').oninput({target:c});},
  async importes(){$('flt-revisar').onclick();await tick();},
  palomitas:()=>[...document.querySelectorAll('[data-flt="incluir"]')].map(c=>c.hasAttribute('disabled')?'no':c.hasAttribute('checked')),
  async incluir(i){const c=[...document.querySelectorAll('[data-flt="incluir"]')][i];Object.defineProperty(c,'checked',{value:true,configurable:true});$('flt-cuerpo').onchange({target:c});await tick(3);},
  async guardar(){const p=$('flt-guardar').onclick();await tick(200);await p;},
  renglones:()=>[...document.querySelectorAll('#flt-cuerpo tbody tr')].map(r=>[...r.querySelectorAll('td')].map(c=>c.textContent.replace(/\s+/g,' ').trim()))});
}
function sumar(f,k){const d=new Date(f+'T12:00Z');d.setUTCDate(d.getUTCDate()+k);return d.toISOString().slice(0,10);}
(async()=>{
 // 1) Se escriben las horas de varias personas, se ven los importes y se guardan en orden de fecha.
 {const m=montar();await m.abrir();ok(/Horas extra de la semana/.test(m.$('m').textContent),'abre en horas extra');ok(/Escribe las horas de al menos un día/.test(m.$('flt-revisar').textContent),'sin horas no hay nada que revisar');
  m.pon('w1','2026-12-23','2');m.pon('w1','2026-12-21','1:30');m.pon('w1','2026-12-22','2,5');m.pon('w2','2026-12-22','3');
  ok(/Ver importes: 4 día\(s\) de 2 persona\(s\)/.test(m.$('flt-revisar').textContent),m.$('flt-revisar').textContent);ok([...m.document.querySelectorAll('[data-total]')][0].textContent==='6','total de la persona');
  m.pon('w3','2026-12-22','25');ok(/Corrige la casilla en rojo/.test(m.$('flt-revisar').textContent)&&m.$('flt-revisar').hasAttribute('disabled'),'25 horas no se aceptan');m.pon('w3','2026-12-22','1.33');ok(m.$('flt-revisar').hasAttribute('disabled'),'1.33 no son minutos exactos');m.pon('w3','2026-12-22','');
  await m.importes();eq(m.eventos.length,0,'ver importes no guarda nada');eq(m.palomitas(),[true,true],'sin advertencias llegan marcadas');ok(/lun 21: 1:30 h \$150\.00 · mar 22: 2:30 h \$250\.00 · mié 23: 2 h \$200\.00/.test(m.texto()),m.texto());ok(/Guardar 4 día\(s\) de 2 persona\(s\) · \$900\.00 brutos/.test(m.$('flt-guardar').textContent),m.$('flt-guardar').textContent);
  await m.guardar();eq(m.orden.filter(x=>x.startsWith('w1')),['w1 2026-12-21','w1 2026-12-22','w1 2026-12-23'],'en orden de fecha');eq(m.eventos.length,4,'cuatro capturas');eq(cent(m.eventos.reduce((s,e)=>s+e.bruto,0)),900,'lo guardado es lo que se enseñó');
  eq(m.renglones().map(r=>r[1]+' '+r[2]),['lun 211:30 h Guardado · $150.00','mar 222:30 h Guardado · $250.00','mié 232 h Guardado · $200.00','mar 223 h Guardado · $300.00'],'un renglón por día');
  await m.$('flt-otra').onclick();await m.tick();ok(m.casilla('w1','2026-12-21')===undefined&&/^2:30$/.test([...m.document.querySelectorAll('#flt-caja tbody tr')].find(r=>/PERSONA 1/.test(r.textContent)).querySelectorAll('td')[2].textContent.trim()),'lo guardado se ve en gris y no se captura otra vez');}
 // 2) Quien rebasa límites o trabaja en domingo queda sin palomita; marcarla confirma. Las triples se calculan con toda la semana.
 {const m=montar();await m.abrir();for(const f of ['2026-12-21','2026-12-22','2026-12-23','2026-12-24'])m.pon('w1',f,'3');m.pon('w2','2026-12-27','2');m.pon('w3','2026-12-22','1');await m.importes();
  eq(m.palomitas(),[false,false,true],'con advertencias, sin palomita');ok(/9 h dobles y 3 h triples/.test(m.texto())&&/se pagan triples/.test(m.texto()),m.texto());ok(/el domingo suele ser su descanso/.test(m.texto()),'avisa del domingo');ok(!/\(LFT_/.test(m.texto()),'sin claves internas');ok(/Guardar 1 día\(s\) de 1 persona/.test(m.$('flt-guardar').textContent),'sólo la persona sin advertencias');
  await m.guardar();eq(m.eventos.length,1,'sólo se guarda la que tiene palomita');ok(/No se guardaron: PERSONA 1 #1 \(4 días, sin palomita\), PERSONA 2 #2 \(1 día, sin palomita\)\. Sus horas siguen en la rejilla/.test(m.texto()),'nombra a quien quedó fuera: '+m.texto());await m.$('flt-otra').onclick();await m.tick();await m.importes();
  await m.incluir(0);await m.guardar();eq(m.eventos.length,5,'la confirmada también se guarda');eq(cent(m.eventos.filter(e=>e.trabajador_id==='w1').reduce((s,e)=>s+e.bruto,0)),1350,'9 h dobles y 3 h triples');}
 // 3) Se pierde la respuesta: se comprueba y no se repite. Si tampoco se puede comprobar, no afirma que falló.
 {const m=montar();await m.abrir();m.pon('w1','2026-12-21','2');m.pon('w1','2026-12-22','2');await m.importes();m.fallas.push(['CONFIRMAR','perdida']);await m.guardar();eq(m.eventos.length,2,'una captura por día');ok(/Se guardaron 2 día\(s\)/.test(m.texto()),m.texto());
  await m.$('flt-otra').onclick();await m.tick();m.pon('w1','2026-12-23','1');m.pon('w1','2026-12-24','1');await m.importes();m.fallas.push(['CONFIRMAR','perdida'],['LISTAR','red']);await m.guardar();ok(/1 día\(s\) por comprobar/.test(m.texto())&&/no sabemos si quedó guardado/.test(m.texto())&&!/No se guardó ningún día/.test(m.texto()),m.texto());ok(/primero hay que resolver el día anterior/.test(m.texto()),'el siguiente día no se envía');
  eq(m.eventos.length,3,'no se envió el siguiente');await m.$('flt-otra').onclick();await m.tick();ok(!/Se quitaron horas/.test(m.texto())&&!m.casilla('w1','2026-12-23')&&m.casilla('w1','2026-12-24').getAttribute('value')==='1','al volver se ve lo que sí quedó y se conserva lo pendiente');}
 // 4) No llegó: el segundo intento usa la misma clave; y si alguien capturó mientras tanto, no se guarda a ciegas.
 {const m=montar();await m.abrir();m.pon('w1','2026-12-21','2');m.pon('w2','2026-12-21','2');await m.importes();m.fallas.push(['CONFIRMAR','red']);
  m.antesDe=['CONFIRMAR',()=>{}];await m.guardar();eq(m.eventos.length,2,'se reintenta una vez');
  await m.$('flt-otra').onclick();await m.tick();m.pon('w1','2026-12-23','2');await m.importes();const c={sd_registrado:400,salario_base:400,ordinario_incluido:true,jornada:{tipo:'DIURNA',horas:8},minutos:480},e=J.calcularSemana([{id:'z',tipo:'HORAS_EXTRA',fecha:'2026-12-22',fecha_pago:'2026-12-27',orden:'1',captura:c}]).eventos[0];
  m.eventos.push({id:'z',trabajador_id:'w1',tipo:'HORAS_EXTRA',fecha_trabajada:'2026-12-22',fecha_pago:'2026-12-27',created_at:'1500',captura:c,calculo:e,bruto:e.bruto,exento:e.exento,estado:'APLICADO',clave_idempotencia:'ajena'});await m.guardar();eq(m.eventos.length,3,'no guarda con datos viejos');ok(/No se guardó ningún día/.test(m.texto())&&/Cambió la información de esta persona/.test(m.texto()),m.texto());}
 // 5) Lo que no se puede capturar aquí: día con falta, sin labores, futuro o nómina cerrada; y consulta sólo mira.
 {const m=montar({hoy:'2026-12-24'});m.faltas.push({id:'f',empleado_id:'w1',clase:'AUSENCIA',estado:'APLICADO',fecha_aplicacion:'2026-12-22',id_incidencia:2});await m.abrir();ok(!m.casilla('w1','2026-12-22')&&!m.casilla('w1','2026-12-25')&&!m.casilla('w1','2026-12-26')&&m.casilla('w1','2026-12-23'),'sólo días que se pueden');
  m.retro=true;m.pon('w1','2026-12-23','2');await m.importes();eq(m.palomitas(),['no'],'con la nómina cerrada no se guarda desde aquí');ok(/ya está cerrada/.test(m.texto())&&/Abrir ficha/.test(m.texto()),m.texto());
  m.edita=false;await m.abrir();ok(!m.$('flt-revisar')&&[...m.document.querySelectorAll('.flt-h')].every(c=>c.hasAttribute('disabled')),'consulta no captura');}
 // 6) La advertencia de jornada semanal de 2027 es la misma para todos: se confirma una vez.
 {const m=montar({hoy:'2027-01-10',lunes:'2027-01-04'});await m.abrir();m.pon('w1','2027-01-05','2');m.pon('w2','2027-01-05','2');await m.importes();eq(m.palomitas(),[true,true],'no quita palomitas');ok(m.$('flt-general')&&m.$('flt-guardar').hasAttribute('disabled'),'pide confirmarla');
  const g=m.$('flt-general');Object.defineProperty(g,'checked',{value:true,configurable:true});m.$('flt-cuerpo').onchange({target:g});ok(!m.$('flt-guardar').hasAttribute('disabled'),'y después deja guardar');await m.guardar();eq(m.eventos.length,2,'guardadas');}
 // 6b) Los valores fiscales se capturaron con la página ya abierta: se vuelven a leer antes de calcular.
 {const m=montar({hoy:'2027-01-10',lunes:'2027-01-04'}),lista=globalThis.valoresFiscalesDe;let leidos=0;
  try{globalThis.valoresFiscalesDe=k=>leidos?lista(k):lista(k).map(v=>({...v,hasta:'2026-12-31'}));m.box.cargarValoresFiscales=async()=>{leidos++;};
   await m.abrir();m.pon('w1','2027-01-05','2');m.pon('w2','2027-01-05','2');await m.importes();eq(leidos,1,'una sola lectura para todos');eq(m.palomitas(),[true,true],'no dice que falta el salario mínimo');ok(!/No hay salario mínimo/.test(m.texto()),m.texto());}finally{globalThis.valoresFiscalesDe=lista;}}
 // 6c) Nómina partida en «Parámetros de nómina»: la rejilla de horas tiene sus días exactos; dobles y triples siguen contando de lunes a domingo.
 {const m=montar({hoy:'2027-01-03',lunes:'2026-12-28'}),partes=[{desde:'2026-12-28',hasta:'2026-12-31',parametros:{dias_pago:4}},{desde:'2027-01-01',hasta:'2027-01-03',parametros:{dias_pago:3}}];
  m.box.window.PLATINUM_PERIODOS={resolver:(_,{fecha})=>partes.find(p=>fecha>=p.desde&&fecha<=p.hasta)||null};
  await m.abrir();const dias=()=>[...m.document.querySelectorAll('#flt-caja thead th')].length-2,ancho=()=>m.document.querySelector('#flt-caja .flt-g td').getAttribute('colspan');
  eq([dias(),ancho()],[4,'6'],'cuatro días y su total');ok(m.casilla('w1','2026-12-31')&&!m.casilla('w1','2027-01-01'),'no enseña días de la otra nómina');
  for(const f of ['2026-12-28','2026-12-29','2026-12-30'])m.pon('w3',f,'3');await m.importes();await m.guardar();eq(m.eventos.length,3,'guardadas');
  const nav=d=>m.$('flt-cuerpo').onclick({target:m.document.querySelector(`[data-flt="${d}"]`)});await m.$('flt-otra').onclick();await m.tick();nav('despues');await m.tick();
  eq([dias(),ancho()],[3,'5'],'la siguiente nómina, en horas extra');ok(m.$('flt-cuerpo').querySelector('[data-modo="HORAS"]').getAttribute('aria-pressed')==='true','conserva horas extra');
  m.pon('w3','2027-01-02','2');await m.importes();ok(/0 h dobles y 2 h triples/.test(m.texto()),'cuenta las 9 h de la otra parte de la semana: '+m.texto());}
 // 7) Faltas guardadas → Excel de NOI en la misma nómina; sin esa ventana en el menú no aparece el botón.
 for(const menu of [true,false]){const m=montar({menu});await m.abrir({modo:'FALTAS'});m.$('flt-cuerpo').onclick({target:m.casilla('w1','2026-12-22')});await m.importes();await m.guardar();eq(m.faltas.length,1,'falta guardada');
  if(!menu){ok(!m.$('flt-excel'),'sin menú no se ofrece');continue;}
  const st={obra:{id:'o'},semanas:[],semana:null},s=m.$('fnoi-semana');let cambio=null;s.addEventListener('change',()=>{cambio=s.value;});m.box.window.PLATINUM_FALTAS_NOI={_estado:()=>st};s.setAttribute('disabled','');s.disabled=true;
  m.$('flt-excel').onclick();await m.tick(20);eq([m.navego,cambio],[['Faltas y vacaciones para NOI'],null],'espera a que cargue');st.semanas=[{id:'s40',desde:'2026-12-28',hasta:'2027-01-03'},{id:'s39',desde:'2026-12-21',hasta:'2026-12-27'}];st.semana=st.semanas[0];s.disabled=false;await m.tick(40);eq(cambio,'s39','queda en la nómina de lo guardado');}
 // 8) Avisos INFONAVIT: después de atender uno se vuelve a la misma lista, con su reporte y su filtro.
 {const S=require('./soporte_correccion_retenciones.cjs'),h=await S.crear({obras:[S.obras()[2]],workers:[S.persona(101,S.NORTE)]}),{box}=h;ok(typeof box.infAvisoRegreso==='function','hay regreso');let abierta=null;box.openAvisosInfonavit=(...a)=>{abierta=a;};
  h.document.getElementById('modals').innerHTML='<div class="overlay"></div><select id="ia-filter"></select>';box.infAvisoRegreso({rp:'RP1',importacion:'imp',buscar:'101',filtro:'PENDIENTE'});const capa=h.document.querySelector('#modals .overlay');ok(typeof capa._reabrir==='function','al cerrar vuelve');capa._reabrir();eq(abierta,['101','RP1','imp'],'misma búsqueda, registro patronal y reporte');}
 console.log(`PASS horas extra de la semana, Excel de faltas y regreso a los avisos: ${n} comprobaciones.`);
})().catch(e=>{console.error(e);process.exit(1);});
