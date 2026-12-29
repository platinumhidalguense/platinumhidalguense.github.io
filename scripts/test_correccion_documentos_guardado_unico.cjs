// Documentos y pantallas de oficina: un corte de internet, un doble clic o una respuesta lenta no repiten el registro, no culpan a otra
// persona y no borran la captura siguiente. Código real de 17, 24, 31 y 114; personas y empresas ficticias, sin red.
'use strict';
const assert=require('node:assert/strict'),{pagina,partes,modulo,espera}=require('./soporte_interfaz.cjs'),{red}=require('./soporte_documentos_red.cjs');
let n=0;const J=v=>v===undefined?null:JSON.parse(JSON.stringify(v)),eq=(a,b,m)=>{assert.deepEqual(J(a),J(b),m);n++;},ok=(c,m)=>{assert(c,m);n++;};
const W={id:'w1',obra_id:'o',no_trab:7,nombres:'UNO',primer_apellido:'FICTICIA',segundo_apellido:'PRUEBA',estatus:'ACTIVO',fecha_alta:'2026-01-05',sd:400,puesto:'AYUDANTE',periodo_pago:'SEMANAL'};
function mundo(base,extra={}){
 const s=red(base);let k=0;const avisos=[],ventanas=[],b=pagina('',{sb:s.sb,avisos,ventanas,_uuid:()=>'op-'+(++k),USER:{id:'u',email:'prueba@ficticio.test'},OBRA:{id:'o',nombre:'CENTRO FICTICIO',empresa_codigo:'PLATINUM'},WORKERS:[{...W}],DOCSX:[],PAPELES:[],CFGEMP:{},EMPRESAS:{PLATINUM:{corto:'PLATINUM'}},
  esc:v=>String(v??''),fmtD:v=>String(v||'').split('-').reverse().join('/'),money:v=>Number(v||0).toFixed(2),today:()=>'2026-12-29',argJs:v=>v,fullName:w=>[w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' '),textoError:e=>String(e?.message??e),markWrite(){},exigeEdicion:()=>true,puedeEditarTrabajador:()=>true,loadObraData:async()=>{},ctrlAuditar:async()=>{},openDetail(){},...extra});
 // linkedom no calcula el valor de una lista de opciones.
 const lista=Object.getPrototypeOf(b.document.createElement('select'));Object.defineProperty(lista,'value',{configurable:true,get(){const o=this.querySelector('option[selected]')||this.querySelector('option');return this._v??o?.getAttribute('value')??o?.textContent??'';},set(v){this._v=v;}});
 b.$=i=>b.document.getElementById(i);b.toast=(m,t)=>avisos.push([t||'',m]);b.window.open=()=>{const v={cerrada:false,html:'',document:{open(){v.html='';},write(h){v.html+=h;},close(){}},close(){v.cerrada=true;}};ventanas.push(v);return v;};
 b.modal=h=>{b.$('modals').innerHTML='<div class="overlay">'+h+'</div>';};b.closeModal=()=>{b.$('modals').innerHTML='';};b.abierta=()=>!!b.$('modals').innerHTML;b.ultimo=()=>avisos.at(-1)||[];
 b.usar(partes('29',['unaVez','guardadoSinConfirmar']));return {b,s};
}
const pon=(b,o)=>{for(const [k,v] of Object.entries(o))b.escribir(k,v,'change');};
(async()=>{
 /* ---------- NOM-035 ---------- */
 {
  const {b,s}=mundo();b.usar(modulo('24'));b.fijar({NOM:[]});
  const abre=()=>{b.openNomForm();pon(b,{'nm-trab':'FICTICIA PRUEBA UNO','nm-fecha':'2026-12-20','nm-notas':'nota'});b.$('nm-guia').value='GUIA I (ACONTECIMIENTOS TRAUMATICOS)';b.$('nm-res').value='NO REQUIERE';},filas=()=>s.tablas.nom035||[];
  abre();s.fallar(/insert:nom035/,'perdida');await b.saveNom();eq([filas().length,b.ultimo()[0],b.abierta()],[1,'ok',false],'NOM-035: la respuesta se perdió, pero quedó una sola y se dice que sí');
  abre();s.fallar(/insert:nom035/,'perdida');s.fallar(/select:nom035/,'red');await b.saveNom();ok(/no sabemos si .*evaluación quedó guardado/.test(b.ultimo()[1])&&b.abierta(),'sin poder comprobarlo no se afirma nada y la captura sigue ahí');
  await b.saveNom();eq([filas().length,b.ultimo()[0]],[2,'ok'],'repetir el guardado no crea otra evaluación');
  abre();s.fallar(/insert:nom035/,'lento');const p=b.saveNom();b.saveNom();await espera(5);ok(b.capaGuardando(b.$('modals')),'mientras guarda, su ventana no se cierra');s.soltar();await p;eq(filas().length,3,'doble clic: una');
 }
 /* ---------- Constancia laboral: con folio e inalterable ---------- */
 {
  const {b,s}=mundo({alInsertar:{constancias_laborales:(_,i)=>({folio:'CL-'+(i+1),codigo_verificacion:'X'})}},{OBRAS:[{id:'o',nombre:'CENTRO FICTICIO',empresa_codigo:'PLATINUM'}],empresaDeTrabajador:()=>'PLATINUM'});
  b.usar(modulo('31'),'var cargarHistConstancias=async()=>{},constanciaLaboralHTML=d=>"CONSTANCIA "+d.folio,datosPatron=()=>({razon:"EMPRESA FICTICIA",rfc:"FIC010101AAA",domicilio:"DOMICILIO"}),iniAntig=w=>w.fecha_alta,logoEmpresa=()=>"",puestoResolver=()=>null,rpDe=()=>"";');
  const abre=()=>{b.openConstanciaLaboral('w1');pon(b,{'cl-firmante':'QUIEN FIRMA','cl-cargo':'RECURSOS HUMANOS','cl-lugar':'PACHUCA','cl-dest':'A QUIEN CORRESPONDA','cl-proposito':'CREDITO'});b.$('cl-confirma').checked=true;},filas=()=>s.tablas.constancias_laborales||[];
  abre();s.fallar(/insert:constancias/,'perdida');await b.emitirConstanciaLaboral('w1');eq([filas().length,b.ultimo()[0],b.ventanas.at(-1).html],[1,'ok','CONSTANCIA CL-1'],'respuesta perdida: se imprime la que sí se emitió, sin otro folio');
  abre();s.fallar(/insert:constancias/,'perdida');s.fallar(/select:constancias/,'red');await b.emitirConstanciaLaboral('w1');ok(b.ultimo()[0]==='err'&&/no sabemos/.test(b.ultimo()[1])&&b.ventanas.at(-1).cerrada,'sin comprobar no se imprime ni se afirma');
  pon(b,{'cl-proposito':'VISA'});await b.emitirConstanciaLaboral('w1');ok(filas().length===2&&b.ultimo()[0]==='err'&&b.ultimo()[1].includes('CL-2')&&b.ventanas.at(-1).cerrada,'con otros datos: dice el folio que ya salió y no emite otra sola');
  await b.emitirConstanciaLaboral('w1');eq([filas().map(x=>x.proposito),b.ultimo()[0]],[['CREDITO','CREDITO','VISA'],'ok'],'si se vuelve a pedir, sale aparte');
 }
 /* ---------- Contrato de JIRE desde la ficha ---------- */
 {
  const {b,s}=mundo({tablas:{trabajadores:[{...W,tipo_contrato:'TIEMPO DETERMINADO',fecha_fin_contrato:'2027-03-31'}]}},{OBRA:{id:'o',nombre:'CENTRO FICTICIO',empresa_codigo:'JIRE'},EMPRESAS:{JIRE:{corto:'JIRE'}},empresaDeTrabajador:()=>'JIRE',SOLO_CONTRATOS:false,MES:Array(12).fill('MES'),LOGO_JIRE:''});
  b.usar(modulo('31'),'var logoEmpresa=()=>"",puestoResolver=()=>null,puestoNombre=w=>w.puesto;');
  const ficha=()=>s.tablas.trabajadores[0],abre=(tipo,fin)=>{b.WORKERS[0]={...ficha()};b.openContrato('w1');b.$('ct-tipo').value=tipo;b.$('ct-fecha').value='2026-12-29';b.$('ct-fin').value=fin;};
  abre('PERIODO A PRUEBA','');await b.generarContrato('w1');eq([ficha().tipo_contrato,ficha().fecha_fin_contrato,b.ultimo()[0]],['TIEMPO INDETERMINADO',null,'ok'],'el periodo a prueba se genera: la ficha lo lleva como tiempo indeterminado');ok(/TIEMPO INDETERMINADO \(PERIODO A PRUEBA\)/.test(b.ventanas.at(-1).html),'y el documento dice que es a prueba');
  abre('TIEMPO DETERMINADO','');const v=b.ventanas.length;await b.generarContrato('w1');ok(b.ultimo()[0]==='err'&&/falta la fecha de término/.test(b.ultimo()[1])&&b.ventanas.length===v,'determinado sin fecha: se pide');
  abre('TIEMPO DETERMINADO','2027-06-30');await b.generarContrato('w1');abre('OBRA DETERMINADA','');await b.generarContrato('w1');eq([ficha().tipo_contrato,ficha().fecha_fin_contrato],['OBRA DETERMINADA',null],'si se borra la fecha de término, no vuelve la anterior');
 }
 /* ---------- Datos de la empresa y contratos PLATINUM ---------- */
 {
  const v={domicilio:'CALLE UNO',repCargo:'APODERADO'};let fin='2026-12-31',renueva=0;const gente=[{id:'a',actual:'2026-12-31'},{id:'b',actual:'2026-12-31'}],falla=m=>{throw Error(m);};
  const rpc={control_datos_empresa:({p_accion:a,p})=>{if(a==='CONSULTAR')return [{empresa:'PLATINUM',generales:v,contrato:null,centros:[],historial:[]}];
    for(const [k,c] of Object.entries(p.cambios))if((v[k]||'')!==c.antes)falla('Otra persona cambió estos datos mientras los editabas. Vuelve a abrir la pantalla; no se guardó nada.');for(const [k,c] of Object.entries(p.cambios))v[k]=c.despues;return {clave:'empresa_PLATINUM',valor:v};},
   control_contratos_platinum:({p_accion:a,p})=>{if(a==='GUARDAR_FECHA'){if(p.anterior!==fin)falla('La fecha cambió mientras la editabas; vuelve a abrir la pantalla');fin=p.fecha;}
    if(a==='RENOVAR'){renueva++;const xs=gente.filter(g=>p.ids.includes(g.id)&&g.actual<fin);if(xs.length!==p.ids.length)falla('La lista cambió');xs.forEach(g=>g.actual=fin);return {renovados:xs.length,fecha_fin:fin};}
    return {administrador:true,fecha_fin:fin,centros:[],filas:gente.map(g=>({...g,situacion:g.actual>=fin?'AL_DIA':'POR_RENOVAR'}))};}};
  const {b,s}=mundo({rpc});b.usar(modulo('31'),'var openDatosEmpresa=async()=>{},openContratosPlatinum=async()=>{},ctrlTabla=()=>"";');
  b.document.body.insertAdjacentHTML('beforeend',`<div id="de-cuerpo"></div><input id="cfp-fecha"><button id="cfp-guardar"></button><button id="cfp-renovar"></button><span id="cfp-n"></span>`);
  const captura=domicilio=>{b.fijar({DE_DATOS:[{empresa:'PLATINUM',generales:{...v},contrato:null,centros:[],historial:[]}]});b.dePintar('PLATINUM');b.$('de-G-domicilio').value=domicilio;};
  captura('CALLE DOS');s.fallar(/GUARDAR$/,'perdida');await b.deGuardar('PLATINUM','G');eq([v.domicilio,b.ultimo()[0]],['CALLE DOS','ok'],'mi propio cambio no se le atribuye a otra persona');
  captura('CALLE TRES');v.domicilio='DE OTRA PERSONA';await b.deGuardar('PLATINUM','G');ok(v.domicilio==='DE OTRA PERSONA'&&/Otra persona/.test(b.ultimo()[1]),'un cambio ajeno de verdad sí se respeta y se avisa');
  b.$('cfp-fecha').value='2027-06-30';s.fallar(/GUARDAR_FECHA/,'perdida');await b.cfpGuardarFecha('2026-12-31');eq([fin,b.ultimo()[0]],['2027-06-30','ok'],'fecha de término: igual');
  b.fijar({CFP_VISTA:{obra:'o',fecha:fin}});b.document.body.insertAdjacentHTML('beforeend','<input type="checkbox" class="cfp-persona" value="a" checked><input type="checkbox" class="cfp-persona" value="b" checked>');
  b.document.querySelectorAll=(f=>q=>q==='.cfp-persona:checked'?[...f('.cfp-persona')]:f(q))(b.document.querySelectorAll.bind(b.document));
  s.fallar(/:RENOVAR/,'perdida');await b.cfpConfirmar();eq([gente.map(g=>g.actual),renueva],[['2027-06-30','2027-06-30'],1]);ok(b.avisos.some(a=>a[0]==='ok'&&/^2 contrato\(s\) renovados/.test(a[1]))&&!b.avisos.some(a=>/La lista cambió/.test(a[1])),'la renovación que sí quedó no se da por fallida');
 }
 /* ---------- Expediente: renombrar y quitar ---------- */
 {
  const doc={id:'d1',trabajador_id:'w1',nombre_archivo:'VIEJO.pdf',subtipo:'OTRO',anulado:false},{b,s}=mundo({tablas:{documentos:[doc]}},{prompt:()=>'duplicado'});b.usar(modulo('17'));b.fijar({DOCSX:[{...doc}]});
  b.modal('<input id="rd-nom"><button id="g"></button>');b.$('rd-nom').value='NUEVO.pdf';s.fallar(/update:documentos/,'lento');const p=b.guardarRenombreDoc('d1','w1',b.$('g'));b.guardarRenombreDoc('d1','w1',b.$('g'));await espera(5);s.soltar();await p;
  eq([s.cuantas(/update:documentos/),b.avisos.length,doc.nombre_archivo],[1,1,'NUEVO.pdf'],'renombrar con doble clic: un cambio y un aviso');
  s.fallar(/update:documentos/,'perdida');await b.anularDoc('d1','w1');eq([doc.anulado,b.ultimo()[0]],[true,'ok'],'quitar: se perdió la respuesta, pero se comprueba y se dice');
  await b.anularDoc('d1','w1');ok(/ya se quitó/.test(b.ultimo()[1]),'y otra vez no dice que no lo encuentra');
 }
 /* ---------- Control de papeles: el nombre siguiente no se borra ---------- */
 {
  const {b,s}=mundo({rpc:{registrar_pendiente:p=>({nuevo:true,subio:true,coincidencia_exacta:true,fila:{id:'r',nombre_completo:p.p_nombre,semanas_adeudadas:1}})}},{isoWeek:()=>39});
  b.usar(modulo('17'),'var cpCargar=async()=>{},cpChecaAlta=async()=>null,cpLimpiaAviso=()=>{};');b.document.body.insertAdjacentHTML('beforeend','<div id="cp-registro"><input id="cp-sem" value="39"><input id="cp-nom"><input id="cp-puesto"><button></button></div>');
  b.$('cp-nom').value='PRIMERA PERSONA FICTICIA';s.fallar(/registrar_pendiente/,'lento');const p=b.cpRegistrar();await espera(5);b.cpRegistrar();b.escribir('cp-nom','SEGUNDA PERSONA FICTICIA');await espera(5);s.soltar();await p;
  eq([b.$('cp-nom').value,s.cuantas(/registrar_pendiente/),b.avisos.filter(a=>a[0]==='ok').length],['SEGUNDA PERSONA FICTICIA',1,1],'lo que ya se escribía de la siguiente persona sigue ahí, y el doble clic no repite');
 }
 console.log(`PASS documentos · guardado único: ${n} comprobaciones.`);
})().catch(e=>{console.error(e);process.exit(1);});
