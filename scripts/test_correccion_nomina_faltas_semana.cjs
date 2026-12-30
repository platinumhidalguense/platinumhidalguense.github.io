// De la asistencia a la nómina: folio de la lista impresa, revisión de firmas que propone faltas y «Faltas de la semana»
// que las guarda con confirmación. Código real de 22, 23, 56 y 57 sobre DOM sintético; servidor simulado y datos ficticios.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict'),acorn=require('acorn'),{parseHTML}=require('linkedom');
let n=0;const J=v=>v===undefined?v:JSON.parse(JSON.stringify(v)),ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(J(a),J(b),m);n++;};
const DIR=path.join(__dirname,'../frontend/modulos/'),core=require(DIR+'56-calendario-core.js');
const tomar=(archivo,nombres)=>{const src=fs.readFileSync(DIR+archivo,'utf8'),r={};for(const nd of acorn.parse(src,{ecmaVersion:'latest'}).body){const id=nd.id?.name||nd.declarations?.[0]?.id?.name;if(nombres.includes(id))r[id]=src.slice(nd.start,nd.end).replace(/^(const|let) /,'var ');}
 for(const k of nombres)assert(r[k],'falta '+k+' en '+archivo);return nombres.map(k=>r[k]).join('\n');};
// ---------- 1. Motor: sueldo registrado menor que el neto y complemento ----------
{const cat=[{id:2,clase:'AUSENTISMO',automatismo:'FALTA'}],q={destino:{semana:39,desde:'2026-12-21',hasta:'2026-12-27'},origen:{},eventos:[],descuentos:[]},w={sd:400,sdi:420,sal_semanal:2000,periodo_pago:'SEMANAL'};
 const con=(sal,neto,conFalta)=>core.useIncidencias({...w,sal_semanal:sal},{fecha:'2026-12-21',id_incidencia:2},q,cat,x=>({monto:sal-conFalta,normal:{neto},conFaltas:{neto:conFalta}}));
 eq([con(2300,2300,1950).monto,con(2300,2300,1950).complemento],[350,0],'sueldo igual al neto de NOI: sin complemento');eq([con(2600,2300,1950).monto,con(2600,2300,1950).complemento],[650,300],'con complemento: mismo importe de siempre y dice cuánto deja de recibir');
 assert.throws(()=>con(1900,2300,1950),/sueldo registrado en la ficha \(\$1,900\.00\).*\$1,950\.00.*Actualiza el sueldo/);n++;}
// ---------- Navegador y servidor simulados ----------
const {window,document}=parseHTML('<html><body><div id="m"></div><div id="rf-impresa"></div><select id="rf-pag"></select><input id="rf-dias"><div id="rf-out"></div></body></html>');
Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._v??(this.querySelector('option[selected]')||this.querySelector('option'))?.getAttribute('value')??'';},set(v){this._v=v;}});
const persona=(i,op={})=>({id:'w'+i,no_trab:i,nombres:'PERSONA '+i,obra_id:'o',estatus:'ACTIVO',fecha_alta:'2026-01-05',periodo_pago:'SEMANAL',sal_semanal:2300,sd:400,sdi:420,contratista:'C',...op});
const S={eventos:[],descuentos:[],impresas:[],guardados:[],version:0},avisos=[],preguntas=[];let acepta=true,edita=true,cambioDeOtro=null,prestamo=0;
const rpc=async(nombre,{p_accion:a,p_datos:d})=>{const w=box.WORKERS.find(x=>x.id===d.trabajador_id),p={semana:39,desde:'2026-12-21',hasta:'2026-12-27'},firma=()=>'f'+S.version+d.trabajador_id;
 if(a==='PREVISUALIZAR')return {data:J({firma:firma(),trabajador:{sal_semanal:w.sal_semanal},origen:p,destino:p,retroactivo:false,eventos:S.eventos.filter(e=>e.empleado_id===w.id),descuentos:S.descuentos.filter(x=>x.trabajador_id===w.id)})};
 if(a==='GUARDAR'){if(d.firma!==firma())return {error:{message:'Cambió'}};S.guardados.push(d);S.eventos.push({id:'e'+S.eventos.length,empleado_id:w.id,clase:'AUSENCIA',estado:'APLICADO',fecha_aplicacion:d.fecha,id_incidencia:d.id_incidencia});
  let g=S.descuentos.find(x=>x.trabajador_id===w.id&&x.calendario_evento_id);if(!g)S.descuentos.push(g={trabajador_id:w.id,activo:true,tipo:'FALTA',semana:'S39',calendario_evento_id:'g',ajustes_semana:{_grupo_calendario:true}});g.monto=d.monto_grupo;return {data:{id:'x'}};}
 throw Error('acción '+a);};
const desde=t=>{const f=[];let nuevo=null;const q={};for(const k of ['select','order','lte','gte','limit'])q[k]=()=>q;q.eq=(c,v)=>{f.push([c,v]);return q;};q.is=()=>q;q.insert=async v=>{S.impresas.push({created_at:'2026-12-21T12:00:00Z',creado_email:'x',...J(v)});return {error:null};};
 q.then=(a,b)=>Promise.resolve({error:null,data:J({catalogo_incidencias:[{id:2,nombre:'Falta injustificada',clase:'AUSENTISMO',automatismo:'FALTA'},{id:4,nombre:'Permiso sin goce',clase:'AUSENTISMO'}],incidencias_empleados:S.eventos,control_casos_imss:[{id:'c',trabajador_id:'w5',certificado_desde:'2026-12-21',certificado_hasta:'2026-12-22'}],asistencia_listas_impresas:S.impresas.filter(x=>f.every(([c,v])=>x[c]===v))}[t]||[])}).then(a,b);return q;};
const box={window,document,console,crypto,Date,Math,Number,String,Object,Array,JSON,Map,Set,Promise,Error,RegExp,isNaN,CSS:{escape:s=>s},setTimeout:()=>0,clearTimeout(){},avisos,VAC:[],DESC:[],CFGEMP:{},USER:{id:'u',email:'prueba@ficticio.test'},OBRA:{id:'o',nombre:'CENTRO'},OBRAS:[],WORKERS:[1,2,3,4,5,6].map(i=>persona(i)),
 $:id=>document.getElementById(id),esc:s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])),fmtD:s=>String(s||'').split('-').reverse().join('/'),money:v=>Number(v||0).toFixed(2),fullName:w=>w.nombres,today:()=>'2026-12-23',
 toast:(m,t)=>avisos.push([t,m]),confirm:m=>{preguntas.push(m);return acepta;},modal:h=>{document.getElementById('m').innerHTML=h;},modal2(){},closeModal(){},closeModal2(){},openDetail(){},markWrite(){},loadObraData:async()=>{},puedeEditarTrabajador:()=>edita,conCentroCompleto:f=>f(),fetchAllRows:f=>f(),
 unaVez:async(b,f)=>f(),weekBounds:()=>['2026-12-21','2026-12-27'],isoWeekDe:()=>39,asActivosSemana:()=>[...box.WORKERS],asVigenteSemana:(w,f)=>w.fecha_alta<=f,asGruposCuadrilla:g=>[{contratista:'C',cuadrilla:'1',gente:g}],asExcluidosEn:()=>['2026-12-25'],
 FISC:()=>({sm:315.04}),retFecha:s=>new Date(s+'T12:00Z'),periodoPago:w=>w.periodo_pago||'SEMANAL',sueldoDelPeriodo:w=>Number(w.sal_semanal),proySueldoPeriodo:w=>({sueldo:Number(w.sal_semanal)}),perDe:()=>({dias:7}),retencionesDePeriodo:w=>({ds:prestamo&&w.id==='w4'?[{tipo:'PRESTAMO',monto:prestamo,recurrente:false}]:[]}),retencionAplicadaPeriodo:()=>({monto:0}),retencionDiasExtra:()=>0,
 descuentoFaltasNOI:(w,f)=>({monto:300*f+(f>1?0.37:0),normal:{neto:2300},conFaltas:{neto:2300-300*f}}),PLATINUM_JORNADA:require(DIR+'94-jornada-extra-core.js'),sb:{rpc,from:desde}};
box.window.PLATINUM_CALENDARIO_CORE=core;box.window.PLATINUM_JORNADA=box.PLATINUM_JORNADA;box.window._RF=null;vm.createContext(box);require('./soporte_periodo_propio.cjs')(box);
vm.runInContext(tomar('23-vacaciones.js',['detalleDiasVac','vacEsAjuste'])+'\n'+tomar('22-asistencia-directorio.js',['asFolioImpresion','asGuardarImpresion','rfHojas','rfImpresas','rfUsarImpresa','rfPasarHtml','rfPasarFaltas','asDiasRango','asIso','asDiaCorto']),box);
vm.runInContext(fs.readFileSync(DIR+'57-calendario-trabajador.js','utf8'),box);
const $=id=>document.getElementById(id),tick=async(k=30)=>{for(let i=0;i<k;i++)await new Promise(r=>setImmediate(r));},CAL=window.PLATINUM_CALENDARIO;
const boton=(id,f)=>[...document.querySelectorAll('[data-k]')].find(b=>b.getAttribute('data-k')===id+'|'+f),letra=(id,f)=>boton(id,f).textContent.trim();
const tocar=k=>$('flt-cuerpo').onclick({target:k});
(async()=>{
 // ---------- 2. Folio de la lista impresa ----------
 const hojas=g=>[{numero:1,grupo:{contratista:'C',cuadrilla:'1'},gente:g}],f=x=>box.asFolioImpresion(39,'2026-12-21','2026-12-27',['2026-12-25'],hojas(x)),W=box.WORKERS;
 eq(f(W),f([...W]),'la misma lista da el mismo folio');ok(f(W)!==f([W[1],W[0],...W.slice(2)])&&/^39-[0-9A-Z]{6}$/.test(f(W)),'otro orden, otro folio: '+f(W));
 await box.asGuardarImpresion(f(W),'2026-12-21','2026-12-27',['2026-12-25'],hojas(W));eq(S.impresas[0].hojas[0].gente.map(x=>x.id),W.map(w=>w.id),'se conserva el orden de los renglones');
 // Al revisar, manda lo impreso aunque el padrón haya cambiado.
 box.rfSetPag=()=>{};const rf=box.window._RF={d1:'2026-12-21',d2:'2026-12-27',padron:hojas([W[3],W[0]]),paginas:hojas([W[3],W[0]]),excl:[],revisadas:new Map(),pag:0};
 vm.runInContext('var _RF=window._RF;',box);const quitado=box.WORKERS.pop();await box.rfImpresas();eq(rf.paginas[0].gente.map(x=>x.no_trab),[1,2,3,4,5,6],'usa los renglones de la hoja');eq([rf.paginas[0].gente[5].id,rf.paginas[0].gente[5].nombres],[null,'PERSONA 6'],'quien ya no está conserva su renglón, sin proponerle falta');box.WORKERS.push(quitado);
 ok(!rf.fechas.includes('2026-12-25')&&rf.nDias===5,'días de la hoja, sin el excluido');box.rfUsarImpresa('');ok(/Compara los nombres/.test($('rf-folio-aviso').textContent),'sin folio avisa que compare los nombres');
 // ---------- 3. Rejilla: lo propuesto llega marcado y lo ya registrado no se repite ----------
 box.VAC=[{id:'v1',trabajador_id:'w2',activo:true,tipo:'VACACIONES',fecha_inicio:'2026-12-21',fecha_fin:'2026-12-22',dias:2},{id:'v2',trabajador_id:'w3',activo:true,tipo:'PERMISO SIN GOCE',fecha_inicio:'2026-12-22',fecha_fin:'2026-12-22',dias:1},{id:'v3',trabajador_id:'w1',activo:true,tipo:'VACACIONES',origen:'IMPORTACION',fecha_inicio:'2026-12-22',fecha_fin:'2026-12-22',dias:4}];
 rf.revisadas=new Map([[0,{faltas:[{trabajador_id:'w1',fecha:'2026-12-21'},{trabajador_id:'w2',fecha:'2026-12-21'}],dudas:[{trabajador_id:'w4',fecha:'2026-12-22',texto:'Falta la firma de salida'}]}],[1,{faltas:[{trabajador_id:'w1',fecha:'2026-12-22'},{trabajador_id:'w5',fecha:'2026-12-22'}],dudas:[]}]]);
 rf.paginas=hojas(W);ok(/Proponer 4 falta\(s\)/.test(box.rfPasarHtml(true)),'junta las hojas revisadas');await box.rfPasarFaltas();await tick();
 $('flt-solo').checked=false;$('flt-solo').onchange();
 eq([letra('w1','2026-12-21'),letra('w1','2026-12-22'),letra('w2','2026-12-21'),letra('w3','2026-12-22'),letra('w4','2026-12-22'),letra('w5','2026-12-22'),letra('w6','2026-12-25')],['F','F','V','S','½','I','·'],'falta, falta, vacaciones, permiso, una firma, incapacidad y día sin labores');
 ok(boton('w2','2026-12-21').hasAttribute('disabled')&&boton('w5','2026-12-22').hasAttribute('disabled'),'lo registrado no se puede marcar');ok(/No se marcaron, aunque no hay firma/.test($('flt-cuerpo').textContent)&&S.guardados.length===0,'lo explica y todavía no descuenta nada');
 acepta=false;tocar(boton('w6','2026-12-24'));ok(preguntas.length===1&&/todavía no llega/.test(preguntas[0])&&letra('w6','2026-12-24')==='','un día futuro no se marca por un toque accidental');
 acepta=true;tocar(boton('w6','2026-12-24'));ok(preguntas.length===2&&letra('w6','2026-12-24')==='F'&&/1 día\(s\) marcados todavía no llegan/.test($('flt-nota').textContent),'si se confirma se marca por adelantado y queda dicho');
 tocar(boton('w6','2026-12-26'));ok(preguntas.length===2&&letra('w6','2026-12-26')==='F','sólo se pregunta una vez');tocar(boton('w6','2026-12-24'));tocar(boton('w6','2026-12-26'));eq([letra('w6','2026-12-24'),letra('w6','2026-12-26')],['',''],'y se quitan igual');
 // ---------- 4. Importes antes de guardar; el permiso exige importe y clave ----------
 $('flt-revisar').onclick();await tick();let t=$('flt-cuerpo').textContent;ok(/600\.37/.test(t),'dos faltas se calculan juntas');ok(/Permiso sin goce/.test(t)&&$('flt-guardar').hasAttribute('disabled'),'sin importe ni clave del permiso no se guarda');
 const monto=[...document.querySelectorAll('[data-flt="monto"]')][0];monto.value='450';$('flt-cuerpo').oninput({target:monto});$('flt-clave').value='4';$('flt-clave').onchange();
 ok(!$('flt-guardar').hasAttribute('disabled')&&/3 día\(s\) de 2 persona\(s\) · \$1050\.37/.test($('flt-guardar').textContent),'el botón dice días, personas y total: '+$('flt-guardar').textContent);
 await $('flt-guardar').onclick();await tick(80);
 eq(S.guardados.map(g=>[g.trabajador_id,g.fecha,g.id_incidencia,!!g.manual_validado]).sort(),[['w1','2026-12-21',2,false],['w1','2026-12-22',2,false],['w3','2026-12-22',4,true]],'tres días guardados con su clave');eq(Object.fromEntries(S.descuentos.map(d=>[d.trabajador_id,d.monto])),{w1:600.37,w3:450},'importes iguales a los revisados');ok(S.guardados.every(g=>g.confirmar_importe===true&&g.confirmar_retroactivo===false),'cada guardado va confirmado');
 // ---------- 5. Repetir no duplica; una advertencia deja a la persona sin palomita ----------
 prestamo=1900;await CAL.faltasSemana({desde:'2026-12-21',propuestas:[{trabajador_id:'w1',fecha:'2026-12-21'},{trabajador_id:'w4',fecha:'2026-12-21'}]});await tick();$('flt-solo').checked=false;$('flt-solo').onchange();
 eq([letra('w1','2026-12-21'),boton('w1','2026-12-21').hasAttribute('disabled'),letra('w4','2026-12-21')],['F',true,'F'],'lo guardado queda fijo');$('flt-revisar').onclick();await tick();
 const cajas=[...document.querySelectorAll('[data-flt="incluir"]')];eq(cajas.map(c=>c.hasAttribute('checked')),[false],'con préstamo y falta hay advertencia: no se incluye sola');ok(/Nadie seleccionado/.test($('flt-guardar').textContent),'y no se puede guardar por descuido');
 // ---------- 6. Si alguien cambia algo entre la revisión y el guardado, no se guarda a ciegas ----------
 prestamo=0;await CAL.faltasSemana({desde:'2026-12-21'});await tick();$('flt-solo').checked=false;$('flt-solo').onchange();$('flt-revisar').onclick();await tick();
 const antes=S.guardados.length;S.eventos.push({id:'otro',empleado_id:'w4',clase:'AUSENCIA',estado:'APLICADO',fecha_aplicacion:'2026-12-22',id_incidencia:2});S.descuentos.push({trabajador_id:'w4',activo:true,tipo:'FALTA',semana:'S39',monto:300,calendario_evento_id:'z',ajustes_semana:{_grupo_calendario:true}});
 await $('flt-guardar').onclick();await tick(60);eq(S.guardados.length,antes,'no escribe con datos viejos');ok(/Cambió la información de esta persona/.test($('flt-cuerpo').textContent),'y lo dice');
 // ---------- 7. Consulta: ve la semana sin poder marcar ----------
 edita=false;await CAL.faltasSemana({desde:'2026-12-14'});await tick();ok(!$('flt-revisar')&&/sólo puede consultar/.test($('flt-cuerpo').textContent)&&boton('w6','2026-12-15').hasAttribute('disabled'),'consulta no marca ni guarda');eq(box.rfPasarHtml(true),'','ni ve el paso a la nómina');
 console.log('PASS faltas de la semana: '+n+' comprobaciones; folio impreso, propuestas desde firmas, permiso sin goce, importes confirmados y sin duplicar.');
})().catch(e=>{console.error(e);process.exitCode=1;});
