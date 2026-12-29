// Arreglos del recorrido final de la copia, con las funciones reales de los módulos y datos ficticios (sin red ni base de datos):
// hojas ilegibles en los acuses del IMSS, fotografía de la quincena vigente, datos de la ficha que no están en la lista,
// «Buscar» del historial, pagos «Mixto», cheque en una baja de la misma quincena, botones según el permiso y PDF dañados.
'use strict';
const path=require('node:path'),fs=require('node:fs'),vm=require('node:vm'),acorn=require('acorn'),assert=require('node:assert/strict'),{parseHTML}=require('linkedom');
process.chdir(path.join(__dirname,'..')); // el apoyo del padrón lee los módulos desde la raíz
const {tomar,caja,correr,modulo,leer,plano,settle}=require('./soporte_correccion_cheques.cjs'),documentos=require('./soporte_documentos.cjs');
let n=0;const fallas=[],eq=(a,b,m)=>{assert.deepEqual(plano(a),b,m);n++;},ok=(v,m)=>{assert(v,m);n++;};
/* Cada arreglo se comprueba aparte: si uno se pierde, el aviso dice cuál y los demás también se revisan. */
const caso=async(nombre,fn)=>{try{await fn();}catch(e){fallas.push(nombre+': '+String(e.message).split('\n')[0]);}};
/* Funciones que viven dentro de un módulo cerrado, tal como están escritas. */
const interiores=(archivo,nombres)=>{
 const src=modulo(archivo),r={},ver=x=>{if(!x||typeof x.type!=='string')return;if(x.type==='FunctionDeclaration'&&nombres.includes(x.id.name))r[x.id.name]??=src.slice(x.start,x.end);for(const v of Object.values(x))for(const y of Array.isArray(v)?v:[v])if(y&&typeof y==='object')ver(y);};
 ver(acorn.parse(src,{ecmaVersion:'latest'}));for(const k of nombres)assert(r[k],'falta '+k+' en '+archivo);return nombres.map(k=>r[k]).join('\n');
};
const boton=(html,texto)=>[...parseHTML('<html><body>'+html+'</body></html>').document.querySelectorAll('button')].some(b=>b.textContent.includes(texto));

(async()=>{
await caso('Hoja ilegible en los acuses del IMSS',()=>{
 const c=documentos.contexto([['14-importacion-documental.js',['MOV_IMSS','CAUSA_BAJA','parseAcuseIMSS','partirConstancias']]]);
 const enc=(folio,lote)=>`Constancia de presentacion de movimientos afiliatorios A1234567890 PDE010101AA1 2026-12-17 10:15 ${folio} ${lote} Relacion de movimientos operados `,fin=' Para efectos de lo anterior se expide.';
 const mov=(tipo,nombre,fecha,nss)=>`$ ${tipo} ${nombre} 350.00 0 100 0 ${fecha} ${nss} 1 ${tipo===2?2:0} `;
 const A=enc('1'.repeat(20),'440000001')+mov(1,'PERSONA UNO DEMO','02/11/2026','99000000001'),A2=mov(8,'PERSONA DOS DEMO','03/11/2026','99000000002')+fin,B=enc('2'.repeat(20),'440000002')+mov(2,'PERSONA TRES DEMO','09/12/2026','99000000003')+fin;
 const partes=hojas=>c.partirConstancias(hojas).map(b=>[b.desde+1,b.hasta+1,b.ac?b.ac.lote+' × '+b.ac.total:null]);
 const uno='440000001 × 1',dos='440000001 × 2',otro='440000002 × 1';
 // Lo que ya funcionaba: varias hojas de una constancia, varias constancias en un archivo y el sello en hoja aparte.
 eq(partes([A+fin]),[[1,1,uno]],'una constancia de una hoja');
 eq(partes([A,A2,B]),[[1,2,dos],[3,3,otro]],'constancia de dos hojas y otra en el mismo PDF');
 eq(partes([A,enc('1'.repeat(20),'440000001')+A2]),[[1,2,dos]],'encabezado repetido en la hoja 2');
 eq(partes([A+fin,'Sello digital del IMSS 0011 Cadena original 2233',B]),[[1,2,uno],[3,3,otro]],'la hoja del sello se queda con su constancia');
 // Una hoja que no se lee queda aparte y avisada; no se archiva callada dentro de la constancia de otra persona.
 eq(partes([A+fin,'',B]),[[1,1,uno],[2,2,null],[3,3,otro]],'hoja ilegible entre dos constancias');
 eq(partes([A+fin,'','',B]),[[1,1,uno],[2,3,null],[4,4,otro]],'dos hojas ilegibles seguidas');
 eq(partes([A+fin,'hoja borrosa']),[[1,1,uno],[2,2,null]],'hoja ilegible al final');
 eq(partes(['',A+fin]),[[1,1,null],[2,2,uno]],'primera hoja ilegible');
 eq(partes([A,'',B]),[[1,2,uno],[3,3,otro]],'la segunda hoja de una constancia sin terminar sigue siendo suya');
 eq(partes(['hoja que no es acuse','otra']),[[1,2,null]],'un archivo que no es acuse');
});

await caso('Fotografía de la quincena vigente',async()=>{
 const base=(lista,hoy,extra={})=>{const c=vm.createContext({console,OBRA:{id:'o1',empresa_codigo:'PLATINUM'},WORKERS:lista.map((p,i)=>({id:'w'+i,estatus:'ACTIVO',periodo_pago:p})),periodoPago:w=>w.periodo_pago,semObra:()=>41,today:()=>hoy,...extra});c.window=c;return c;};
 const q=(clave,desde,hasta,periodicidad='QUINCENAL')=>({periodo_id:'p'+clave+periodicidad,anio:Number(desde.slice(0,4)),semana:clave,numero_noi:null,periodicidad,clase:'ORDINARIO',desde,hasta});
 const calendario=[q(24,'2026-12-16','2026-12-31'),q(2701,'2027-01-01','2027-01-15'),q(2702,'2027-01-16','2027-01-31')];
 const propone=async(lista,hoy,semana,estricto=false)=>{
  const c=base(lista,hoy);vm.runInContext(modulo('98-periodos-noi.js'),c);
  const s=c.PLATINUM_PERIODOS.crear({usuario:()=>'u',rpc:async()=>({data:{obra_id:'o1',estricto,periodos:calendario}})});await s.cargar('o1');
  c.PLATINUM_PERIODOS={resolver:s.resolver,estricto:()=>estricto};
  vm.runInContext(interiores('60-conciliador-general-stepper.js',['periodicidadCentro','semanaFotografia']),c);
  return vm.runInContext('semanaFotografia('+(semana??'')+')',c);
 };
 eq(await propone(['QUINCENAL','QUINCENAL'],'2027-01-05'),2701,'centro quincenal en enero de 2027');
 eq(await propone(['QUINCENAL'],'2027-01-15',42),2701,'último día de la quincena');
 eq(await propone(['QUINCENAL'],'2027-01-16',42),2702,'al día siguiente ya es la otra');
 eq(await propone(['QUINCENAL'],'2026-12-23',39),39,'en 2026 se conserva el número con que ya se trabajaba');
 eq(await propone(['SEMANAL'],'2027-01-05',41),41,'un centro semanal conserva su semana');
 eq(await propone(['SEMANAL','QUINCENAL'],'2027-01-05',41),41,'un centro con las dos no se adivina');
 eq(await propone(['QUINCENAL'],'2027-01-05',12,true),12,'un centro con calendario propio conserva su clave');
 const interfaz=modulo('62-conciliador-semanal-interfaz.js');ok(/crearCierre\(\{semana:PLATINUM_CONCILIADOR\.semanaFotografia\(d\.semana\)/.test(interfaz)&&/PLATINUM_CONCILIADOR\.nueva\(PLATINUM_CONCILIADOR\.semanaFotografia\(d\.semana\)\)/.test(interfaz),'los dos botones del conciliador la usan');
});

await caso('La ficha conserva género, estado civil y escolaridad',async()=>{
 const ficha=x=>({id:'a',obra_id:'A',no_trab:10,nombres:'PERSONA',primer_apellido:'FICTICIA',estatus:'ACTIVO',fecha_alta:'2026-10-01',fecha_baja:null,fecha_reingreso:null,contratista:'CONTRATISTA FICTICIO',puesto:'AYUDANTE GENERAL',periodo_pago:'SEMANAL',semana_ingreso:'NOMINA 28',turno:'DIURNO',docs:{},updated_at:'2026-11-10T12:00:00Z',eliminado:false,...x});
 const abrir=x=>{const p=require('./soporte_padron_alta.cjs').crear({trabajadores:[ficha(x)]});p.c.dibujarFormularioTrabajador('a');
  return ['f-genero','f-estado_civil','f-escolaridad'].map(id=>{const s=p.$(id),marcadas=[...s.querySelectorAll('option[selected]')].map(o=>o.textContent);return [marcadas.join('|'),[...s.querySelectorAll('option')].filter(o=>o.textContent===marcadas[0]).length];});};
 eq(abrir({genero:'MUJER',estado_civil:'UNIÓN LIBRE',escolaridad:'PREPARATORIA'}),[['MUJER',1],['UNIÓN LIBRE',1],['PREPARATORIA',1]],'lo que ya decía la ficha sigue elegido y no se borra al guardar');
 eq(abrir({genero:'FEMENINO',estado_civil:'CASADO',escolaridad:'SECUNDARIA'}),[['FEMENINO',1],['CASADO',1],['SECUNDARIA',1]],'los valores de la lista no se repiten');
});

await caso('«Buscar» del historial abierto desde el menú',async()=>{
 const abrir=async()=>{
  const c=caja({ST:{},HIST_PAGINA:50,NAV_MENU_ACCION:null});let pedidos=0;
  c.sb={rpc:async(k,p)=>{pedidos++;return {data:p.p_datos.solo_total?{total:1}:{filas:[{id:'h'+pedidos}],hay_mas:false},error:null};}};
  c.histFiltro=()=>({usuario:'prueba'});c.renderHist=()=>{c.$('hist-body').innerHTML='<p>'+c.window._HIST.length+' cambio</p>';};c.renderHistCuenta=()=>{};
  c.$('modals').innerHTML='<p id="hist-cuenta"></p><div id="hist-body"></div><button id="hist-mas"></button>';
  correr(c,tomar('06-movimientos-historial.js',['histBuscar']));return c;
 };
 let c=await abrir();const turno={id:1};c.NAV_MENU_ACCION=null;c.window._HISTQ={obra:'A',uid:'u',turno,token:0,host:null};
 await correr(c,'histBuscar()');eq(c.$('hist-body').textContent,'1 cambio','la opción del menú ya terminó de abrir: Buscar muestra el resultado');
 c=await abrir();c.window._HISTQ={obra:'A',uid:'u',turno,token:0,host:null};c.NAV_MENU_ACCION={id:2};
 await correr(c,'histBuscar()');eq(c.$('hist-body').textContent,'Consultando…','si se abrió otra opción mientras tanto, no escribe encima');
 c=await abrir();c.window._HISTQ={obra:'A',uid:'u',turno,token:0,host:null};const p=correr(c,'histBuscar()');c.OBRA={id:'B'};await p;eq(c.$('hist-body').textContent,'Consultando…','ni en otro centro');
});

await caso('Pagos «Mixto» de nómina y finiquito',()=>{
 const w={id:'w',no_trab:1,nombre:'PERSONA 1',estatus:'ACTIVO'};
 const revisar=(esperados,pagos,cheques=[])=>{const c=caja({WORKERS:[w],PAGOS:pagos.map((p,i)=>({id:'p'+i,trabajador_id:'w',semana:'S38',estado:'EXITOSO',origen:'INDIVIDUAL',...p,banco_contexto:p.concepto?{concepto:p.concepto}:null})),CHEQUES:cheques.map((q,i)=>({id:'q'+i,trabajador_id:'w',semana:'S38',...q})),nominaEsperada:()=>1000});
  c.ctrlEsperadosPagoSemana=()=>esperados.map(e=>({w,prevision:0,cierre:null,...e}));correr(c,tomar('15-banca-conciliacion.js',['conciliaSemanaDatos']));return plano(correr(c,"conciliaSemanaDatos('S38').map(f=>f.estado)"));};
 const nomina={tipo:'NOMINA',metodo:'TRANSFERENCIA',monto:1000},fin=(finTrans=null)=>({tipo:'FINIQUITO',metodo:finTrans?'TRANSFERENCIA':'CHEQUE',monto:5000,finTrans});
 for(const concepto of ['MIXTO','Mixto','TODOS'])eq(revisar([nomina],[{importe:1000,concepto}]),['OK'],'nómina exacta con concepto '+concepto);
 eq(revisar([nomina],[{importe:900,concepto:'MIXTO'}]),['DIFERENCIA DE IMPORTE'],'con otro importe sí avisa');
 eq(revisar([{...nomina,prevision:200}],[{importe:1200,concepto:'MIXTO'}]),['OK'],'un depósito con nómina y previsión');
 eq(revisar([nomina],[{importe:1000,concepto:'MIXTO'}],[{tipo_pago:'CHEQUE',estatus:'ENTREGADO',importe:1000}]),['MÉTODO INCORRECTO'],'transferencia más cheque entregado sigue avisando');
 eq(revisar([fin({pago_id:'p0'})],[{importe:5000,concepto:'MIXTO'}]),['OK'],'finiquito con su transferencia vinculada');
 eq(revisar([fin()],[{importe:5000,concepto:'MIXTO'}]),['MÉTODO INCORRECTO'],'finiquito sin vincular: aparece la transferencia, no «sin pago»');
 eq(revisar([fin({pago_id:'p0'})],[{importe:5000,concepto:'FINIQUITO'}]),['OK'],'el concepto propio no cambia');
 eq(revisar([nomina,fin({pago_id:'p1'})],[{importe:1000,concepto:'NOMINA'},{importe:5000,concepto:'FINIQUITO'}]),['OK','OK'],'cada obligación con su comprobante');
});

await caso('Cheque en una baja de la misma quincena',()=>{
 const c=caja({destinos:{CHEQUE:'Cheque pendiente',TRANSFERENCIA:'Transferencia',GESTION_POSTERIOR:'Gestión posterior',SIN_PAGO:'Sin pago'},acciones(){},etapa(){},bajaDesgloseRevision:()=>'',bajaDocumento:()=>'Carta',bajaAjusteMayor:()=>false,el:(s,id)=>s.nodos[id]??={}});
 correr(c,tomar('76-baja-finiquito.js',['bajaTransferenciasFiniquito'])+'\n'+interiores('76-baja-finiquito.js',['dibujarRevision']));
 const destinos=(servicio,x={})=>{const s={w:{id:'w'},nodos:{},servicio,fecha:'2026-12-21',motivo:'RENUNCIA VOLUNTARIA',detalle:'',referencia:'',motivoAjuste:'',propuesta:{a:{monto_aplicado:2000,monto_modelo:2000,entradas:{}}},c:{corta:true,servicio:null,periodicidad:'QUINCENAL',semana_fecha:24,inicio_ciclo:'2026-12-17',periodo:{desde:'2026-12-16',hasta:'2026-12-31'},...x}};
  c.dibujarRevision(s);return [...parseHTML('<html><body>'+s.nodos['bf-panel'].innerHTML+'</body></html>').document.querySelectorAll('#bf-destino option')].map(o=>o.getAttribute('value'));};
 eq(destinos('NO'),['CHEQUE','GESTION_POSTERIOR'],'respondió que sí prestó servicios: se puede elegir cheque');
 eq(destinos('PENDIENTE'),['GESTION_POSTERIOR'],'pendiente de verificar: sin cheque');
 eq(destinos(null,{corta:false}),['CHEQUE','GESTION_POSTERIOR'],'una baja normal no cambia');
 eq(destinos('NO',{transferencias_finiquito:[{importe:2000,concepto:'FINIQUITO'}]}),['GESTION_POSTERIOR'],'ya hay una transferencia que lo paga: sin cheque');
});

await caso('Botones de la barra según el permiso',()=>{
 const {document}=parseHTML(leer('frontend/index.template.html')),caso={edita:true,admin:false};
 const c=vm.createContext({document,$:id=>document.getElementById(id),puedeEditarTrabajador:()=>caso.edita,esAdmin:()=>caso.admin});vm.runInContext(tomar('03-navegacion-presentacion.js',['navActualizarPermisos']),c);
 const barra=t=>[...document.querySelectorAll('.toolbar button')].find(b=>b.textContent.includes(t)),textos=['Importar vacaciones','Personalizar formatos','Registrar cuestionario'];
 caso.edita=false;c.navActualizarPermisos();for(const t of textos)ok(barra(t).hidden,'la cuenta de consulta no recibe «'+t+'»');
 caso.edita=true;c.navActualizarPermisos();for(const t of textos)ok(!barra(t).hidden,'captura conserva «'+t+'»');
 assert.match(leer('frontend/index.template.html'),/\.toolbar \[data-nav-permiso\]\[hidden\][^{]*\{display:none!important\}/);n++;
});
await caso('Botones de las ventanas según el permiso',async()=>{
 const ver=(edita,extra,archivo,nombres,js)=>{const c=caja(extra);c.edita=edita;correr(c,tomar(archivo,nombres));const r=correr(c,js);return typeof r==='string'&&r?r:c.$('modals').innerHTML;};
 const pruebas=[
  ['Ajustar ISR',t=>ver(t,{},'48-isr-mensual-quincenal.js',['isrQVistaPendientes'],"isrQVistaPendientes({filas:[1,2],isr_pendientes:[{id:'w',quien:'#1 PERSONA 1',motivo:'falta',desde:'2026-12-16'}]})"),h=>/isrQDesdeProyeccion/.test(h)],
  ['Seguimiento de incidente',t=>ver(t,{_CTRLINC:[{id:'i',trabajador_nombre:'PERSONA 1',tipo:'ACCIDENTE',estado:'ABIERTO'}],ctrlNav:x=>x,st7Fecha:v=>v},'36-imss-sin-servicio-st7.js',['CTRL_CALIFICACION','openCtrlSeguimientoInc'],"window._CTRLINC=_CTRLINC;openCtrlSeguimientoInc('i')"),h=>boton(h,'Guardar nota')&&boton(h,'Cancelar incidente')]
 ];
 for(const [nombre,html,tiene] of pruebas){ok(tiene(html(true)),nombre+': captura conserva sus botones');const h=html(false);ok(h&&!tiene(h)&&!boton(h,'Guardar nota'),nombre+': consulta no los recibe');}
 // Los demás botones de escritura que se condicionaron: siguen existiendo, detrás del mismo permiso.
 for(const [archivo,accion] of [['08-retenciones-incidencias.js','openAjusteRetencion('],['10-proyeccion-nomina.js','openDiferenciales()'],['17-recepcion-papeles.js','cpCerrarConc('],['17-recepcion-papeles.js','cpCerrarTodasConc()'],['35-centro-control.js','ctrlGuardarCosto()'],['36-imss-sin-servicio-st7.js','openCtrlNuevaAltaCorta()'],['36-imss-sin-servicio-st7.js','openCtrlNuevoIncidente()']]){
  const src=modulo(archivo),i=src.indexOf(accion==='ctrlGuardarCosto()'?'onclick="unaVez(this,ctrlGuardarCosto)':'onclick="'+accion);ok(i>0,archivo+' conserva el botón '+accion);ok(/puedeEditarTrabajador\(\)[^\n]*$/.test(src.slice(Math.max(0,i-260),i)),archivo+': '+accion+' depende del permiso');
 }
});

await caso('PDF dañado con palabras claras',()=>{
 const c=vm.createContext({console:{...console,warn(){}}});vm.runInContext(tomar('00-configuracion-utilidades.js',['ERRORES_CLAROS','textoError']),c);
 for(const m of ['Invalid PDF structure.','Missing PDF "archivo.pdf".','No PDF header found'])ok(/^El PDF está dañado o incompleto\./.test(c.textoError({message:m})),'«'+m+'» se explica en español');
 eq(c.textoError({message:'El importe no coincide.'}),'El importe no coincide.','los avisos propios no se tocan');
 ok(!/PDF/.test(c.textoError({message:'Failed to fetch'})),'una falla de red no se confunde con un PDF dañado');
});
await settle();
if(fallas.length){console.error('FALLA recorrido final ('+fallas.length+' de 9 grupos):\n- '+fallas.join('\n- '));process.exit(1);}
console.log('PASS recorrido final: '+n+' comprobaciones, sin red ni base de datos.');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
