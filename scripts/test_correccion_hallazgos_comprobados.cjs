// Correcciones puntuales comprobadas una por una el 23/12/2026: persona correcta, avisos ciertos y nada a medias. Código real de los
// módulos con datos ficticios, sin red ni escrituras.
'use strict';
const {tomar,caja,base,correr,modulo,plano,settle,assert}=require('./soporte_correccion_cheques.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(plano(a),b,m);n++;},ok=(v,m)=>{assert(v,m);n++;};
const campos=(c,o)=>c.document.body.insertAdjacentHTML('beforeend',Object.entries(o).map(([k,v])=>`<input id="${k}" value="${v}">`).join(''));
(async()=>{
 // 02 · El asistente no elige a la primera persona que se parezca.
 {const c=caja({semObra:()=>39,_n2:v=>v,CTRL:{},IA_FN:{},motorNominaDe:()=>'SEMANAL',nominaPeriodo:w=>({periodo:'SEMANAL',faltas:0,bruto:w.sd*7,imssObr:0,isr:0,subsidio:0,neto:w.sd*7})});
  c.WORKERS=[{id:1,nombre:'PEREZ GARCIA JOSE LUIS',sd:500,estatus:'BAJA'},{id:2,nombre:'PEREZ GARCIA JOSE',sd:300,estatus:'ACTIVO'},{id:3,nombre:'LOPEZ ANA',sd:310,estatus:'ACTIVO'},{id:4,nombre:'LOPEZ ANA',sd:320,estatus:'BAJA'}];
  correr(c,tomar('02-asistente-extractores.js',['IA_CALCULOS']));const pide=nombre=>correr(c,`IA_CALCULOS.nomina_de_trabajador.fn(${JSON.stringify({nombre})})`);
  eq([pide('perez  garcia jose').sd,pide('Lopez Ana').sd,pide('jose luis').sd],[300,310,500],'nombre exacto, ficha activa y coincidencia única');
  ok(/Hay 2 personas.*JOSE LUIS.*\(BAJA\)/.test(pide('PEREZ').error)&&/Falta el nombre/.test(pide('  ').error)&&/No encontré/.test(pide('NADIE').error),'si hay duda, lo dice');}

 // 05 · El estado del domicilio sale de la dirección, no del lugar de nacimiento.
 {const c=caja();campos(c,{'f-direccion':'','f-cp':'','f-edo_nacimiento':'VERACRUZ'});correr(c,tomar('05-alta-edicion.js',['CURP_EDOS','DIR_ABREV','normalizaDir','openDireccionAsistente'])+';function dirPreview(){}');
  const estado=async d=>{c.$('f-direccion').value=d;c.$('modals').innerHTML='';try{correr(c,'openDireccionAsistente()');}catch(e){if(!c.$('da-edo'))throw e;}return c.$('da-edo').getAttribute('value');};
  eq([await estado('CALLE X NUM. 45, COLONIA CENTRO, C.P. 42000, PACHUCA DE SOTO, HIDALGO'),await estado('CALLE X 45, CENTRO'),await estado('')],['HIDALGO','','HIDALGO'],'estado de la dirección; vacío si no se reconoce; propuesta sólo en un alta nueva');}

 // 21 · Si la cuadrilla no se puede guardar, nadie cambia de cuadrilla.
 {const c=caja({openCuadrillas(){},fetchAllRows:async f=>({data:[],error:null})});campos(c,{'ec-nom':'uno','ec-lider':'x','ec-orden':'1','ec-activa':'0','ec-mover':''});
  c.CUADS=[];c.WORKERS=[{id:'a',id_cuadrilla:'q'},{id:'b',id_cuadrilla:'q'}];let falla='la cabeza debe ser de la misma obra';c.sb=base(st=>falla&&st.op==='update'?{data:null,error:{message:falla,code:'23514'}}:{data:[{id:'q'}],error:null});
  correr(c,modulo('114-guardado-confirmado.js')+tomar('36-imss-sin-servicio-st7.js',['ctrlVentana','ctrlCambioConVersion'])+tomar('21-cuadrillas.js',['guardarEditCuadrilla']));const mueve=()=>c.sb.reg.filter(x=>x.tabla==='trabajadores').length;
  await correr(c,"guardarEditCuadrilla('q')");eq([mueve(),c.WORKERS.map(w=>w.id_cuadrilla)],[0,['q','q']],'rechazada: la gente se queda');
  falla='';await correr(c,"guardarEditCuadrilla('q')");eq([mueve(),c.WORKERS.map(w=>w.id_cuadrilla),c.sb.reg.map(x=>x.tabla).slice(-2)],[1,[null,null],['cuadrillas','trabajadores']],'guardada: después se mueve la gente');}

 // 24 · NOM-035: dos personas con el mismo nombre.
 {const db=base(()=>({data:[{id:'e'}],error:null})),c=caja({sb:db,_uuid:()=>'u1',NOM035:[],openNom035(){},guardadoSinConfirmar:async q=>{await q;return '';}});
  c.document.body.insertAdjacentHTML('beforeend','<select id="nm-guia"><option selected>GUIA I</option></select><button id="nm-guardar"></button>');campos(c,{'nm-trab':'','nm-fecha':'2026-12-20','nm-punt':'','nm-res':'SIN','nm-at':'NO','nm-notas':''});
  c.WORKERS=[{id:'baja',no_trab:1,nombre:'LOPEZ ANA',estatus:'BAJA'},{id:'activa',no_trab:9,nombre:'LOPEZ ANA',estatus:'ACTIVO'},{id:'p',no_trab:3,nombre:'RUIZ JUAN',estatus:'ACTIVO'},{id:'h',no_trab:4,nombre:'RUIZ JUAN',estatus:'ACTIVO'}];
  correr(c,modulo('114-guardado-confirmado.js')+tomar('29-bajas-creditos-motor.js',['unaVez'])+tomar('24-actas-nom035.js',['NOM_OP','nomPersona','saveNom'])+";function nomGuia(){return {corto:'Guía I'};}");
  const para=async t=>{db.reg.length=0;c.$('nm-guardar').disabled=false;c.$('nm-trab').value=t;c.NOM_OP=correr(c,'nuevaOperacion()');try{await correr(c,'saveNom()');}catch{}const x=db.reg.find(q=>q.op==='insert');return x?(Array.isArray(x.valor)?x.valor[0]:x.valor).trabajador_id:null;};
  eq([await para('LOPEZ ANA'),await para('ruiz juan'),await para('#4 · RUIZ JUAN')],['activa',null,'h'],'va a la ficha activa; con dos activas se elige por número');ok(c.avisos.some(a=>/Hay 2 personas con ese nombre/.test(a[0])),'y lo pide');}

 // 28 · Una consulta de una ventana cerrada no pinta en la nueva, y los pendientes siguen el filtro.
 {const s=modulo('28-personal-historico-plantilla.js');ok(s.includes('()=>PERSONAL_HIST===h&&h.token===token')&&s.includes('if(PERSONAL_HIST!==h||'),'cada respuesta pertenece a su ventana');
  const c=caja();c.document.body.insertAdjacentHTML('beforeend','<div id="pf-out"></div>');campos(c,{'pf-contratista':''});c.window._PF={fecha:'2026-12-20',obra:'A',filas:[{id:1,contratista:'UNO'},{id:2,contratista:'DOS'}],pendientes:['UNO','UNO','DOS']};
  correr(c,tomar('28-personal-historico-plantilla.js',['pfActivos','pfPintar']));const ve=t=>{c.$('pf-contratista').value=t;correr(c,'pfPintar()');return [...c.document.querySelectorAll('#pf-out .stat .n')].map(x=>Number(x.textContent));};
  eq([ve(''),ve('DOS'),ve('TRES')],[[2,3],[1,1],[0]],'pendientes del contratista elegido');}

 // 32 · La fila de Legajos es de cada centro.
 {const c=caja({lgPinta(){}});correr(c,tomar('32-legajos.js',['lgFila']));correr(c,"lgFila().push('a1','a2');OBRA={id:'B'};lgFila().push('b1')");eq([correr(c,'lgFila()'),correr(c,"(OBRA={id:'A'},lgFila())")],[['b1'],['a1','a2']],'sin mezclar centros y sin perder el orden');}

 // 35 · Una falla de lectura no es «no hay conciliación».
 {const c=caja({CTRL_TABLAS:{noi:'n'},ctrlExportar:async()=>{},textoError:e=>e.message});c.window._CTRL_CIERRE={id:'c',semana:39};correr(c,tomar('35-centro-control.js',['ctrlExportConciliacion']));
  let r={error:{message:'tiempo agotado'}};c.fetchAllRows=async()=>r;await correr(c,'ctrlExportConciliacion()');r={data:[],error:null};await correr(c,'ctrlExportConciliacion()');
  ok(/No se pudo leer la conciliación guardada: tiempo agotado/.test(c.avisos[0][0])&&/No hay conciliación guardada/.test(c.avisos[1][0]),'cada caso con su mensaje');
  let hoja;c.ctrlExportar=async(...x)=>hoja=x[2];r={data:[[114,'A'],[null,'Z'],[9,'B'],[102,'C']].map(([n,t])=>({trabajador_numero:n,trabajador_nombre:t})),error:null};await correr(c,'ctrlExportConciliacion()');
  eq(hoja.map(x=>x[0]),[9,102,114,''],'el Excel de la conciliación sale en orden de número, como la pantalla');}

 // 45 · Con varios SIROC, el alta sin SIROC no sale en silencio con el departamento 1.
 {const c=caja({rpDe:()=>'A0000000001',noiFechaValida:()=>true,noiPuestoSeleccionado:()=>true,sirocsObra:id=>id==='A'?[{clave:'S1'},{clave:'S2'}]:[],sirocDe:w=>w.siroc?{clave:w.siroc}:null});
  correr(c,tomar('45-exportacion-altas-noi.js',['noiProblemasAlta']));const w={nss:'99000000001',rfc:'AAAA010101AA1',curp:'AAAA010101HHGAAA01',sdi:300,sd:290,no_trab:1,primer_apellido:'A',nombres:'B'};
  const f=(x,excel=true)=>correr(c,`noiProblemasAlta(${JSON.stringify({...w,...x})},${excel})`).filter(t=>/SIROC/.test(t)).length;
  eq([f({obra_id:'A'}),f({obra_id:'A',siroc:'S2'}),f({obra_id:'B'}),f({obra_id:'A'},false)],[1,0,0,0],'sólo en el Excel de NOI y sólo si el centro maneja varios');}

 // 06 · Sin sueldo capturado no es sueldo cero.
 {const c=caja();correr(c,tomar('06-movimientos-historial.js',['_n','_sal','celdaCambio']));const t=(a,b)=>correr(c,`celdaCambio(_sal(${JSON.stringify(a)},${JSON.stringify(b)},'sd'))`).replace(/<[^>]+>/g,'');
  eq([t({sd:null},{sd:315.04}),t({sd:300},{sd:''}),t({sd:0},{sd:300})],['— → $315.04','$300.00 → —','$0.00 → $300.00'],'vacío y cero se distinguen');}

 // 23 · La versión anterior de unas vacaciones editadas es historial: no se ofrece recuperarla.
 {const c=caja({vacEsAjuste:()=>false});c.document.body.insertAdjacentHTML('beforeend','<details id="vc-anulados"><div></div></details>');const v=(id,motivo)=>({id,tipo:'VACACIONES',fecha_inicio:'2026-07-06',fecha_fin:'2026-07-18',dias:12,motivo_anulacion:motivo});
  c.sb=base(st=>({data:st.tabla==='vacaciones'?[v('a','SE EDITÓ: AHORA ES VACACIONES DEL 06/07/2026 AL 17/07/2026'),v('b','FECHAS EQUIVOCADAS')]:[],error:null}));correr(c,tomar('23-vacaciones.js',['vacAnulados']));await correr(c,"vacAnulados('w')");
  eq([...c.document.querySelectorAll('#vc-anulados .kv')].map(x=>[/Versión anterior: se editó/.test(x.textContent),!!x.querySelector('button')]),[[true,false],[false,true]],'sólo se recupera lo anulado');}

 // 14 · Si no se pudo comprobar si ya estaban archivados, se dice y quedan desmarcados.
 {const c=caja({sha256Hex:async()=>'h',PDFIMP:[{name:'a.pdf',bytes:new Uint8Array(1),sel:true,ownerId:'x'}]});correr(c,tomar('14-importacion-documental.js',['marcarDuplicadosPdf']));
  c.sb=base(()=>({data:null,error:{message:'red'}}));await correr(c,'marcarDuplicadosPdf()');eq([correr(c,'PDFIMP[0].sel'),correr(c,'PDFIMP.sinComprobar')],[false,true],'nada marcado');}

 // 35 · Un documento que ya entró en su plazo de aviso cuenta antes de vencer.
 {const s=modulo('35-centro-control.js'),m=s.match(/\['r','(Documentos vencidos o por vencer)',(x=>.+?\?\?30\))\],\['a'/);ok(m,'el indicador dice que incluye los que están por vencer');
  const cuenta=new Function('hoy','return '+m[2])('2026-12-23'),d=(v,o={})=>cuenta({estado_manual:'VIGENTE',fecha_vencimiento:v,alerta_dias:30,...o});
  eq([d('2026-12-20'),d('2027-01-12'),d('2027-03-01'),d('2027-01-12',{alerta_dias:5}),d('2026-12-20',{estado_manual:'RENOVADO'}),!!d(null)],[true,true,false,false,false,false],'vencido y por vencer sí; lejano, renovado o sin fecha no');}

 // 32 · Sin nadie que revisar no se dice que los recibos están completos.
 {const c=caja({normSem:v=>String(v).replace(/\D/g,''),skeletonRows:()=>'',concFuentesSemana:async()=>[{trabajador_id:1,recibos_pdf:1}],ctrlEsperadosPagoSemana:()=>gente});let gente=[];
  c.document.body.insertAdjacentHTML('beforeend','<div id="fr-out"></div><button id="fr-export" class="hide"></button>');campos(c,{'fr-sem':'S50'});correr(c,tomar('32-legajos.js',['frecCargar']));const ve=async()=>{await correr(c,'frecCargar()');return c.$('fr-out').querySelector('.empty').textContent;};
  const vacio=await ve();gente=[{w:{id:1,no_trab:1,nombre:'A'}}];const lleno=await ve();ok(/No hay personas que revisar/.test(vacio)&&!/✔/.test(vacio)&&/^✔ Los 1 trabajadores/.test(lleno),'vacío no es completo');}

 // 57 · El buscador de «Faltas de la semana» no distingue acentos.
 {const s=modulo('57-calendario-trabajador.js'),x=s.match(/const llano=.+?q=llano\(l\.q\)/)[0].replace(/^const /,'var ').replace('edita=puedeEditarTrabajador(),',''),f=s.match(/\(!q\|\|llano\(fullName\(w\)\+' '\+w\.no_trab\)\.includes\(q\)\)/)[0];
  const c=caja();correr(c,tomar('04-padron-expedientes.js',['padronTextoBusqueda']));const halla=(q,nombre)=>correr(c,`(()=>{const l={q:${JSON.stringify(q)}},w=${JSON.stringify({id:1,no_trab:44,nombre})};${x};return ${f};})()`);
  eq([halla('jose','PÉREZ JOSÉ'),halla('JOSÉ','PEREZ JOSE'),halla('44','PÉREZ JOSÉ'),halla('',"X"),halla('ANA','PÉREZ JOSÉ')],[true,true,true,true,false],'con o sin acento, o por número');}

 // 108 · La suspensión disciplinaria avisa que no descuenta por sí sola.
 {const s=modulo('108-formatos-rh-captura.js'),m=s.match(/if\((cl==='RH-ACTA'&&\(.+?\))\)r\.push\(\['ambar','Este documento no descuenta los días de suspensión/);ok(m,'aviso presente');
  const f=new Function('cl','E','c','plano','return '+m[1]),p=t=>String(t||'').toUpperCase(),v=(cl,t,sancion)=>f(cl,{op:{tipo_acta:t}},{sancion},p);
  eq([v('RH-ACTA','SUSPENSION',''),v('RH-ACTA','ACTA ADMINISTRATIVA','Suspensión de 3 días'),v('RH-ACTA','AMONESTACION ESCRITA','Amonestación'),v('RH-RES-01','SUSPENSION','')],[true,true,false,false],'sólo cuando hay suspensión');}

 // 04 y 21 · En el celular se desplaza la tabla, no la ventana.
 ok(/<div class="tbl-wrap"><table class="tb">[\s\S]+?<\/table><\/div>`:'<div class="empty"><div class="big">👷/.test(modulo('21-cuadrillas.js'))&&/<div class="tbl-wrap"><table style="min-width:0">[\s\S]+?<\/table><\/div>/.test(tomar('04-padron-expedientes.js',['openResumen'])),'tablas dentro de su propio desplazamiento');

 // 109 y 29 · Textos y límites que antes no decían la causa.
 ok(/personas\.length>400/.test(modulo('29-bajas-creditos-motor.js'))&&/la activa está en otro centro/.test(modulo('29-bajas-creditos-motor.js')),'límite de 400 y ficha activa en otro centro');
 await settle();console.log('OK correcciones comprobadas: '+n+' verificaciones');
})().catch(e=>{console.error(e);process.exit(1);});
