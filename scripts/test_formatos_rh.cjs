// Formatos de Recursos Humanos (107-formatos-rh.js y 108-formatos-rh-captura.js): paquete RH-RES-00 a RH-RES-07 y acta por
// otro motivo. Prellenado con la ficha y el calendario, captura en la hoja, personalización por razón social, guardado en
// Actas con control de cambios simultáneos, impresión y .docx. Código real, DOM sintético (linkedom), reloj fijo y datos ficticios.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{parseHTML}=require('linkedom'),JSZip=require('jszip');
const leer=f=>fs.readFileSync(f,'utf8'),nucleo=leer('frontend/modulos/107-formatos-rh.js'),captura=leer('frontend/modulos/108-formatos-rh-captura.js'),actas=leer('frontend/modulos/24-actas-nom035.js'),bajas=leer('frontend/modulos/29-bajas-creditos-motor.js'),util=leer('frontend/modulos/00-configuracion-utilidades.js'),jornada=leer('frontend/modulos/94-jornada-extra-core.js'),fini=leer('frontend/modulos/33-finiquitos.js');
let comprobaciones=0;const ok=(c,m)=>{assert(c,m);comprobaciones++;},eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a??null)),JSON.parse(JSON.stringify(b??null)),m);comprobaciones++;};
const linea=re=>{const m=util.match(re);assert(m,'no se encontró '+re);return m[0];};
const funcion=(src,n)=>{const i=src.indexOf('function '+n+'(');assert(i>=0,'falta '+n);let d=0;for(let j=src.indexOf('){',i)+1;j<src.length;j++){if(src[j]==='{')d++;else if(src[j]==='}'&&--d===0)return src.slice(i,j+1);}};
const ayudas=[/^const \$=.*$/m,/^const esc=.*$/m,/^const fullName=.*$/m,/^const fmtD=.*$/m,/^const fechaMexico=.*$/m,/^const today=.*$/m,/^const MES=.*$/m].map(linea).join('\n');
const AHORA=Date.parse('2026-12-22T23:30:00Z'); // 17:30 en el centro de México
class Reloj extends Date{constructor(...a){a.length?super(...a):super(AHORA);}static now(){return AHORA;}}
const espera=async(n=6)=>{for(let i=0;i<n;i++)await new Promise(r=>setImmediate(r));};

const OBRAS=[{id:'o1',nombre:'OBRA FICTICIA NORTE',ubicacion:'AV. DE PRUEBA 100'}];
const persona=(id,ap,nom,no,x={})=>({id,obra_id:'o1',primer_apellido:ap,segundo_apellido:'FICTICIO',nombres:nom,no_trab:no,puesto:'AYUDANTE',estatus:'ACTIVO',eliminado:false,fecha_alta:'2024-03-11',sd:'350.00',forma_pago:'TRANSFERENCIA',direccion:'CALLE INVENTADA 12',cp:'42000',docs:{},...x});
function contexto({faltas=['2026-08-03','2026-12-01','2026-12-04','2026-12-09','2026-12-15','2026-12-18'],vac=[],imss=[],papel=null,lectura=false,confirma=true,actasPrevias=[],config={},salud=true,incidentes=[],otras=[]}={}){
 const {document,window:vista}=parseHTML('<!doctype html><html><head></head><body><div id="modals"></div><input id="actas-q"><div id="actas-stats"></div><table><tbody id="actas-tbody"></tbody></table></body></html>');
 Object.defineProperty(vista.HTMLInputElement.prototype,'checked',{configurable:true,get(){return this._marcado??this.hasAttribute('checked');},set(v){this._marcado=!!v;}});
 Object.defineProperty(vista.HTMLSelectElement.prototype,'value',{configurable:true,get(){const l=[...this.querySelectorAll('option')];return (l.find(o=>o.hasAttribute('selected'))||l[0])?.getAttribute('value')??'';},set(v){for(const o of this.querySelectorAll('option'))o.toggleAttribute('selected',o.getAttribute('value')===String(v));}});
 const ctx={console,Date:Reloj,Math,Number,String,Array,Object,Set,Map,JSON,Promise,Error,Intl,RegExp,Symbol,parseInt,isFinite,isNaN,structuredClone,document,Blob,JSZip,Uint8Array,atob,TextEncoder};
 ctx.globalThis=ctx;ctx.window=ctx;ctx.setTimeout=(f)=>{setImmediate(f);};ctx.URL={createObjectURL:b=>{ctx.blobs.push(b);return 'blob:x';},revokeObjectURL(){}};
 ctx.OBRAS=OBRAS;ctx.OBRA=OBRAS[0];ctx.USER={email:'usuario@prueba.invalid'};ctx.EMPRESA_ACTIVA='JIRE';ctx.VAC=vac;ctx.ACTAS=structuredClone(actasPrevias);
 ctx.WORKERS=[persona('w1','PRUEBA','ANA',101),persona('w2','OTRA','BETO',102),persona('w3','BAJA','CARLA',103,{estatus:'BAJA',fecha_baja:'2026-12-20',monto_finiquito:9999})];
 ctx.CFGEMP={empresa_JIRE:{razon:'EMPRESA FICTICIA, S.A. DE C.V.',rfc:'AAA000000AA0',domicilio:'CALLE 1',representante:'Representante Ficticio',repCargo:'Representante legal'},empresa_PLATINUM:{razon:'OTRA EMPRESA DE PRUEBA'},
  actas_testigos:{fijo:{id:'t1',nombre:'Testigo Fijo'},opciones:[{id:'t2',nombre:'Testigo Dos'}]}};
 ctx.DB={config:structuredClone(config),actas:structuredClone([...actasPrevias,...otras])};ctx.escrituras=[];ctx.perdida='';let ids=0;ctx.crypto={randomUUID:()=>'a'+(++ids)};ctx.blobs=[];ctx.avisos=[];ctx.ventanas=[];ctx.preguntas=[];ctx.falla='';
 ctx.toast=(m,c)=>ctx.avisos.push([m,c]);ctx.markWrite=()=>{};ctx.confirm=m=>{ctx.preguntas.push(m);return ctx.confirma;};ctx.confirma=confirma;ctx.puedeEditarTrabajador=()=>!lectura;ctx.ctrlPermisoSalud=async()=>({salud});
 ctx.money=n=>Number(n).toLocaleString('es-MX',{minimumFractionDigits:2,maximumFractionDigits:2});
 ctx.modal=(h)=>{document.getElementById('modals').innerHTML=`<div class="overlay"><div class="modal">${h}</div></div>`;};
 ctx.modal2=(h)=>{document.getElementById('modals').insertAdjacentHTML('beforeend',`<div class="overlay"><div class="modal">${h}</div></div>`);};
 ctx.closeModal=()=>{if(ctx.PLATINUM_FORMATOS_RH.antesCerrar()===false)return;document.getElementById('modals').innerHTML='';};
 ctx.closeModal2=()=>{const l=[...document.querySelectorAll('#modals .overlay')],u=l[l.length-1];if(ctx.PLATINUM_FORMATOS_RH.antesCerrar(u)===false)return;u.remove();};
 ctx.cartaCfg=()=>({lugar:'CIUDAD DE PRUEBA',sufijo:'Sociedad Anónima de Capital Variable'});ctx.empresaDeTrabajador=()=>'JIRE';ctx.razonSocialEmpresa=c=>'RAZON '+c;ctx.logoEmpresa=()=>'';ctx.rpDe=()=>'Y0000000001';
 ctx.puestoNombre=w=>w.puesto||'';ctx.iniAntig=w=>w.fecha_reingreso||w.fecha_alta;
 ctx.sb={from(t){const q={f:[],op:'select'},b={};
  for(const m of ['order','limit','neq','is','in','gte','like','not'])b[m]=(...x)=>{q[m]=x;return b;};
  Object.assign(b,{select(){return b;},eq(k,v){q.f.push([k,v]);return b;},maybeSingle(){q.uno=true;return b;},insert(r){q.op='insert';q.r=r;return b;},update(r){q.op='update';q.r=r;return b;},upsert(r){q.op='upsert';q.r=r;return b;},
   then(si,no){const atiende=()=>{const F=k=>q.f.find(x=>x[0]===k)?.[1],D=ctx.DB;
    if(q.op!=='select')ctx.escrituras.push([t,q.op]);
    if(ctx.falla===t+'.'+q.op)return {data:null,error:{message:'falla simulada'}};
    if(t==='config'){const k=q.r?.clave||F('clave');
     if(q.op==='insert'){if(D.config[k])return {data:null,error:{code:'23505',message:'duplicate key'}};D.config[k]=structuredClone(q.r.valor);return {data:[{clave:k}],error:null};}
     if(q.op==='update'){if(!D.config[k]||String(D.config[k].v)!==F('valor->>v'))return {data:[],error:null};D.config[k]=structuredClone(q.r.valor);return {data:[{clave:k}],error:null};}
     if(q.uno)return {data:D.config[k]?{valor:structuredClone(D.config[k])}:null,error:null};
     return {data:Object.entries(D.config).filter(([c])=>!q.like||c.startsWith(q.like[1].replace('%',''))).map(([clave,valor])=>({clave,valor:structuredClone(valor)})),error:null};}
    if(t==='vacaciones')return {data:structuredClone(ctx.VAC.filter(v=>v.trabajador_id===F('trabajador_id'))),error:null};
    if(t==='incidencias_empleados')return {data:faltas.map(f=>({fecha_aplicacion:f,id_incidencia:2})),error:null};
    if(t==='control_casos_imss')return {data:imss,error:null};
    if(t==='control_incidentes_laborales')return {data:structuredClone(incidentes),error:null};
    if(t==='trabajadores'&&q.in)return {data:structuredClone(ctx.WORKERS.filter(w=>q.in[1].includes(w.id))),error:null};
    if(t==='trabajadores')return {data:structuredClone(ctx.WORKERS.find(w=>w.id===F('id'))||null),error:null};
    if(t==='prestaciones_papeles_vigentes')return {data:papel,error:null};
    if(t==='actas'){if(q.op==='select'){const l=D.actas.filter(a=>q.uno?a.id===F('id'):a.trabajador_id===F('trabajador_id'));return {data:structuredClone(q.uno?l[0]||null:l),error:null};}
     if(q.op==='insert'){if(q.r.id&&D.actas.some(a=>a.id===q.r.id))return {data:null,error:{code:'23505',message:'duplicate key'}};const r={id:'a'+(D.actas.length+1),activo:true,created_at:'2026-12-22',updated_at:'v1',...structuredClone(q.r)};D.actas.push(r);return {data:[structuredClone(r)],error:null};}
     const r=D.actas.find(x=>x.id===F('id')&&x.updated_at===F('updated_at'));if(!r)return {data:[],error:null};Object.assign(r,structuredClone(q.r),{updated_at:'v'+(Number(r.updated_at.slice(1))+1)});return {data:[structuredClone(r)],error:null};}
    throw Error('tabla inesperada '+t);};
    // «perdida»: la base sí escribe, pero la respuesta no llega (se cortó la conexión).
    return Promise.resolve().then(()=>{const x=atiende();return ctx.perdida===t+'.'+q.op?(ctx.perdida='',{data:null,error:{message:'TypeError: Failed to fetch',code:''}}):x;}).then(si,no);}});return b;}};
 ctx.open=()=>{const w={html:'',cerrada:false,document:{open(){w.html='';},write(h){w.html+=h;},close(){}},close(){w.cerrada=true;}};ctx.ventanas.push(w);return w;};
 vm.createContext(ctx);
 vm.runInContext(ayudas,ctx);vm.runInContext(jornada,ctx);vm.runInContext(['prFechaUTC','prSumarMeses','prAntiguedadLegal'].map(n=>funcion(fini,n)).join('\n'),ctx);
 vm.runInContext(nucleo,ctx);vm.runInContext(captura,ctx);vm.runInContext(actas,ctx);vm.runInContext(['bajaCausa','bajaFormatoRH','openRescision','openActaAbandono'].map(n=>funcion(bajas,n)).join('\n'),ctx);
 const $=s=>document.querySelector(s),evento=(el,t)=>el.dispatchEvent(new vista.Event(t,{bubbles:true}));
 Object.assign(ctx,{q:$,E:()=>ctx.PLATINUM_FORMATOS_RH._pruebas.estado(),
  clic:async s=>{const el=typeof s==='string'?$(s):s;assert(el,'no existe '+s);evento(el,'click');await espera();},
  pon:async(id,v)=>{const el=$('#frh-'+id);assert(el,'no existe #frh-'+id);el.value=v;evento(el,'change');await espera();},
  marca:async(s,v)=>{const el=$(s);assert(el,'no existe '+s);el.checked=v;evento(el,'change');await espera();},
  escribe:async(s,v)=>{const el=$(s);assert(el,'no existe '+s);el.textContent=v;evento(el,'input');evento(el,'focusout');await espera();},
  abrir:async(...a)=>{await ctx.PLATINUM_FORMATOS_RH.abrir(...a);await espera();},rojos:()=>ctx.av('rojo'),av:k=>ctx.PLATINUM_FORMATOS_RH._pruebas.avisos().filter(a=>a[0]===k).map(a=>a[1]),
  // Guardar con avisos rojos pide confirmarlo en la misma ventana.
  imprime:async(k='imprimir')=>{await ctx.clic(`.m-foot [data-a=salida][data-k=${k}]`);if($('#frh-conf')&&!$('#frh-conf').hidden)await ctx.clic('#frh-conf [data-a=salida]');}});
 return ctx;
}

(async()=>{
 /* ---------- Catálogo del paquete ---------- */
 const N=contexto().PLATINUM_FORMATOS_RH_NUCLEO;
 eq(N.ORDEN,['RH-RES-00','RH-RES-01','RH-RES-02','RH-RES-03','RH-RES-04','RH-RES-05','RH-RES-06','RH-RES-07','RH-ACTA'],'todos los formatos del paquete y el acta por otro motivo');
 const EMP={razon:'EMPRESA FICTICIA, S.A. DE C.V.',rfc:'AAA000000AA0',domicilio:'CALLE 1',rp:'Y0000000001'};
 const titulos={'RH-RES-01':'REPORTE DE FALTAS DE ASISTENCIA','RH-RES-02':'ACTA ADMINISTRATIVA POR INASISTENCIAS','RH-RES-03':'SOLICITUD DE ACLARACIÓN DE INASISTENCIAS','RH-RES-04':'AVISO DE RESCISIÓN DE LA RELACIÓN LABORAL','RH-RES-05':'CÉDULA DE CÁLCULO Y RECIBO DE FINIQUITO','RH-RES-06':'CONSTANCIA DE ENTREGA DE BIENES Y DOCUMENTOS','RH-RES-07':'REFERENCIAS LEGALES Y CONTROL DEL EXPEDIENTE','RH-ACTA':'ACTA ADMINISTRATIVA'};
 for(const [k,t] of Object.entries(titulos)){const h=N.hoja({clave:k,empresa:EMP,campos:{},tablas:{},marcas:{}});ok(h.includes(t)&&h.includes(EMP.razon)&&!/\{[a-z_]+\}|undefined|null/.test(h)&&!/data-c=|contenteditable/.test(h),k+' en blanco sale completo y limpio');}
 ok(/<script|<img src=x/.test(N.hoja({clave:'RH-RES-02',empresa:{razon:'<script>x</script>'},campos:{hechos:'<img src=x onerror=a>'},tablas:{},marcas:{},ajustes:{t:{titulo:'<script>'}}}))===false,'todo texto sale escapado');
 const sucio=N.limpiar({t:{titulo:'A',otro:5},x:[{id:'x1',tipo:'parrafo',tras:'titulo',t:'ok'},{id:'"><b>',tipo:'script',t:'mal'}],o:{pie:1},ajeno:1});
 ok(!('ajeno' in sucio)&&sucio.x.length===1&&sucio.t.titulo==='A','los ajustes guardados se validan al leerlos');

 /* ---------- Elegir trabajador y formato ---------- */
 const A=contexto();await A.openActaForm();
 ok(A.q('#frh-q')&&[...A.document.querySelectorAll('[data-a=formato]')].filter(b=>!b.hasAttribute('disabled')).length===1,'sin trabajador sólo se abre la carátula');
 A.q('#frh-q').value='prueba 101';A.q('#frh-q').dispatchEvent(new (parseHTML('').window.Event)('input',{bubbles:true}));
 eq([...A.document.querySelectorAll('.frh-op')].map(b=>b.dataset.id),['w1'],'busca por nombre y número');
 await A.clic('.frh-op');eq(A.document.querySelectorAll('[data-a=formato]').length,9,'elegido el trabajador se ofrecen todos los formatos');

 /* ---------- RH-RES-02: última falta, hechos, testigos y guardado ---------- */
 await A.clic('[data-a=formato][data-k=RH-RES-02]');let e=A.E();
 eq([e.iso.fecha,e.iso.hora],['2026-12-22','17:30'],'fecha y hora del centro de México, no UTC');
 eq(e.tablas.faltas.map(r=>r.f),['2026-12-18'],'el acta parte sólo de la falta más reciente');
 eq([e.campos.trabajador,e.campos.puesto,e.campos.testigo1,e.campos.jefe],['PRUEBA FICTICIO ANA','AYUDANTE','TESTIGO FIJO',''],'datos de la ficha; lo que no se sabe queda en blanco');
 ok(/no se presentó a laborar en el centro de trabajo OBRA FICTICIA NORTE el viernes 18 de diciembre de 2026, jornada de 8:00 a 17:00 h\./.test(e.campos.hechos),'hechos propuestos');
 await A.marca('[data-falta="2026-12-15"]',true);ok(/1\) martes 15 de diciembre.*2\) viernes 18/.test(A.E().campos.hechos),'agregar una falta vuelve a redactar');
 await A.pon('jefe','jefe ficticio');await A.pon('testigo2','testigo dos');
 e=A.E();eq([e.campos.jefe,e.campos.intervienen],['JEFE FICTICIO','JEFE FICTICIO (jefe inmediato); TESTIGO FIJO (testigo); TESTIGO DOS (testigo)'],'firmas e intervinientes');
 await A.escribe('#frh-hoja .va.ap[data-c=hechos]','Texto escrito a mano.');await A.marca('[data-falta="2026-12-09"]',true);
 eq(A.E().campos.hechos,'Texto escrito a mano.','lo escrito a mano no se reescribe');ok(A.rojos().some(t=>/Cambiaste fechas o datos después de redactar/.test(t)),'y se avisa que las fechas cambiaron');
 await A.clic('.m-foot [data-a=salida][data-k=imprimir]');ok(A.DB.actas.length===0&&A.ventanas.length===0&&!A.q('#frh-conf').hidden&&A.preguntas.length===0,'con avisos rojos pregunta en la misma ventana, sin abrir la impresión ni usar confirm()');
 await A.clic('[data-a=revisar]');ok(A.q('#frh-conf').hidden&&A.DB.actas.length===0,'«Volver a revisar» no guarda');
 await A.imprime();
 const r=A.DB.actas[0];eq([A.DB.actas.length,r.tipo,r.trabajador_id,r.obra_id,r.fecha,r.testigo1,r.testigo2,r.creado_por],[1,'ACTA ADMINISTRATIVA','w1','o1','2026-12-22','TESTIGO FIJO','TESTIGO DOS','usuario@prueba.invalid'],'registro en Actas');
 eq([r.motivo,r.detalle.formato,r.detalle.version],['INASISTENCIA: 09/12/2026, 15/12/2026 y 18/12/2026','RH-RES-02',1],'motivo con las fechas y datos del formato');
 ok(A.ventanas[0].html.includes('Texto escrito a mano.')&&!/data-c=|contenteditable/.test(A.ventanas[0].html),'se imprime lo guardado');
 eq([...new Set(A.escrituras.map(x=>x[0]))],['actas'],'sólo se escribe en Actas: ni trabajador, ni faltas, ni finiquitos');
 await A.imprime();eq([A.DB.actas.length,A.escrituras.length],[1,1],'imprimir otra vez no duplica el registro');

 /* ---------- Corregir y choque entre dos personas ---------- */
 A.closeModal();A.PLATINUM_FORMATOS_RH.corregir('a1');await espera();eq([A.E().campos.hechos,A.E().sucio],['Texto escrito a mano.',false],'se abre lo guardado sin cambios');
 await A.escribe('#frh-hoja td .va[data-c=puesto]','PUESTO CORREGIDO');await A.imprime();
 eq([A.DB.actas.length,A.DB.actas[0].updated_at,A.DB.actas[0].detalle.campos.puesto,A.DB.actas[0].actualizado_por],[1,'v2','PUESTO CORREGIDO','usuario@prueba.invalid'],'corrige el mismo registro');
 A.DB.actas[0].updated_at='v9';await A.escribe('#frh-hoja td .va[data-c=puesto]','OTRO');await A.imprime();
 ok(A.DB.actas[0].detalle.campos.puesto==='PUESTO CORREGIDO'&&/Otra persona cambió este documento/.test(A.avisos.at(-1)[0])&&A.ventanas.at(-1).cerrada,'no pisa el cambio de otra persona');
 A.confirma=false;A.preguntas.length=0;A.closeModal();ok(A.q('#frh-raiz')&&A.preguntas.length===1,'cerrar con cambios pregunta');A.confirma=true;A.closeModal();ok(!A.q('#frh-raiz'),'y se puede descartar');

 /* ---------- RH-RES-01, 03 y 04: treinta días, amparos y avisos ---------- */
 const B=contexto({vac:[{trabajador_id:'w1',fecha_inicio:'2026-12-04',fecha_fin:'2026-12-04',tipo:'PERMISO',activo:true}],imss:[{certificado_desde:'2026-12-08',certificado_hasta:'2026-12-10'}]});
 await B.abrir('w1','RH-RES-01');eq(B.E().tablas.faltas.map(x=>x.f),['2026-12-01','2026-12-15','2026-12-18'],'permiso e incapacidad no se proponen como falta injustificada');
 eq([B.E().iso.desde,B.E().iso.hasta],['2026-11-19','2026-12-18'],'período de treinta días que termina en la última falta');
 await B.marca('[data-falta="2026-12-09"]',true);ok(B.rojos().some(t=>/09\/12\/2026 tiene incapacidad del IMSS/.test(t)),'si se agrega un día amparado se advierte');
 await B.abrir('w1','RH-RES-04');ok(B.rojos().some(t=>/Van 3 faltas/.test(t)),'la causal pide cuatro o más');
 const C=contexto();await C.abrir('w1','RH-RES-04');e=C.E();
 eq([e.campos.fraccion,e.campos.desde,e.campos.hasta,e.tablas.faltas.length],['X','19/11/2026','18/12/2026',5],'aviso de rescisión con las cinco faltas');
 ok(/en 5 ocasiones: martes 1 de diciembre/.test(e.campos.hechos)&&C.PLATINUM_FORMATOS_RH._pruebas.avisos().some(a=>a[0]==='ok'),'hechos con las fechas exactas');
 await C.abrir('w1','RH-RES-03');eq(C.E().iso.limite,'2026-12-28','plazo de tres días hábiles: salta el 25 de diciembre y el fin de semana');
 const sin=contexto({faltas:[]});await sin.abrir('w1','RH-RES-01');await sin.clic('[data-a=salida][data-k=imprimir]');ok(sin.DB.actas.length===0&&/al menos una fecha/.test(sin.avisos.at(-1)[0]),'no se guarda un reporte sin faltas');
 await sin.pon('hasta','2026-12-20');sin.q('#frh-nueva').value='2026-12-16';await sin.clic('[data-a=agregar-falta]');eq(sin.E().tablas.faltas.map(x=>[x.f,x._c]),[['2026-12-16',false]],'se agrega una fecha que no está en el calendario');

 /* ---------- Testigos ---------- */
 const T=contexto();await T.abrir('w1','RH-RES-02');await T.pon('testigo2',' testigo  fijo ');await T.clic('[data-a=salida][data-k=imprimir]');ok(/personas distintas/.test(T.avisos.at(-1)[0]),'no se repite el testigo');
 await T.pon('testigo2','prueba  ficticio ana');await T.clic('[data-a=salida][data-k=imprimir]');ok(/no puede ser testigo de su propio/.test(T.avisos.at(-1)[0])&&T.DB.actas.length===0,'el trabajador no es su propio testigo');

 /* ---------- RH-RES-05: finiquito desde el papel guardado ---------- */
 const papel={entradas:{fecha_baja:'2026-12-22',fecha_pago:'2026-12-23',dias_pendientes:'3',dias_aguinaldo:'356',dias_vacaciones:'286',tabla_vacaciones:'14',numero_credito:'0000000001'},resultado:{salarios:1050,aguinaldo:5120.55,vacaciones:3839.45,prima:959.86,aguinaldo_acreditado:0,d001:210.33,credito:150,neto_con_credito:10609.53},revision:2,fecha_baja:'2026-12-22'};
 const F=contexto({papel});await F.abrir('w1','RH-RES-05');e=F.E();
 eq([e.campos.total_per,e.campos.total_ded,e.campos.neto],['10,969.86','360.33','10,609.53'],'percepciones, deducciones y neto iguales al papel');
 ok(F.q('[data-a=prima]')&&!e.tablas.finiquito.some(x=>x.k==='antiguedad'&&x.per),'la prima de antigüedad se sugiere, no se suma sola');
 await F.clic('[data-a=prima]');e=F.E();const pa=e.tablas.finiquito.find(x=>x.k==='antiguedad');
 // 2 años completos + 287/365 (11/03 al 22/12) = 2.7863 → 33.44 días × $350
 eq([pa.base,pa.per,e.campos.neto],['33.44 días','11,702.47','22,312.00'],'prima de antigüedad por artículo 162 y neto nuevo');
 const D=contexto({papel:{...papel,fecha_baja:'2026-12-20',entradas:{...papel.entradas,fecha_baja:'2026-12-20'}}});await D.abrir('w3','RH-RES-05');await espera();ok(D.rojos().some(t=>/finiquito registrado en la baja es de \$9,999\.00/.test(t)),'avisa si difiere del monto de la baja');

 /* ---------- Personalizar y usar siempre ---------- */
 const P=contexto({config:{'formatos_rh_JIRE_RH-RES-06':{v:3,ajustes:{t:{sub:'De otra persona'}}}}});await P.abrir('w1','RH-RES-04');await P.clic('[data-a=personalizar]');
 P.q('#frh-hoja .tx[data-t=titulo]').textContent='AVISO PROPIO';P.q('#frh-hoja .tx[data-t=titulo]').dispatchEvent(new (parseHTML('').window.Event)('input',{bubbles:true}));
 const intro=P.q('#frh-hoja .tx[data-t=intro]');intro.appendChild(P.document.createTextNode(' Texto propio.'));intro.dispatchEvent(new (parseHTML('').window.Event)('input',{bubbles:true}));
 ok(/\{empresa\}.*\{fraccion\}.*Texto propio\.$/.test(P.E().aj.t.intro),'el texto personalizado conserva los datos variables');
 await P.clic('[data-ocultar=pie]');await P.clic('[data-a=mas][data-k=parrafo]');await P.clic('[data-a=siempre]');
 const g=P.DB.config,g4=g['formatos_rh_JIRE_RH-RES-04'];ok(g4.v===1&&g4.ajustes.t.titulo==='AVISO PROPIO'&&g4.ajustes.o.pie===1&&g4.ajustes.x.length===1&&g['formatos_rh_JIRE_RH-RES-06'].v===3,'se guarda para la razón social sin tocar los otros formatos');
 ok(!JSON.stringify(g).includes('PRUEBA FICTICIO ANA'),'sin datos del trabajador');P.closeModal();
 await P.abrir('w2','RH-RES-04');const h2=P.q('#frh-hoja').textContent;ok(h2.includes('AVISO PROPIO')&&h2.includes('Texto propio.')&&h2.includes('OTRA FICTICIO BETO')&&!h2.includes('AVISO LEGAL'),'los siguientes documentos salen con lo personalizado');
 await P.clic('[data-a=personalizar]');P.q('#frh-hoja .tx[data-t=titulo]').textContent='AVISO A OTRA FICTICIO BETO';P.q('#frh-hoja .tx[data-t=titulo]').dispatchEvent(new (parseHTML('').window.Event)('input',{bubbles:true}));
 await P.clic('[data-a=siempre]');ok(/lleva el nombre o un dato del trabajador/.test(P.avisos.at(-1)[0])&&P.DB.config['formatos_rh_JIRE_RH-RES-04'].ajustes.t.titulo==='AVISO PROPIO','un texto con el nombre del trabajador no se vuelve formato');P.closeModal();
 P.PLATINUM_FORMATOS_RH.plantillas();await espera();await P.clic('[data-a=plantilla][data-k=RH-RES-05]');await P.escribe('#frh-hoja .va.s[data-c=rh]','ENCARGADA FICTICIA');await P.marca('#frh-ambas',true);await P.clic('[data-a=guardar-plantilla]');
 eq(['JIRE','PLATINUM'].map(c=>P.DB.config['formatos_rh_'+c+'_RH-RES-05'].ajustes.v),[{rh:'ENCARGADA FICTICIA'},{rh:'ENCARGADA FICTICIA'}],'un dato fijo se guarda en las dos razones sociales');

 /* ---------- Fallas y permiso de lectura ---------- */
 const X=contexto();X.falla='actas.insert';await X.abrir('w1','RH-RES-06');await X.clic('[data-a=salida][data-k=imprimir]');ok(X.ventanas[0].cerrada&&/No se guardó: falla simulada/.test(X.avisos.at(-1)[0])&&!X.E().guardado,'si no se guarda no se imprime');
 const L=contexto({lectura:true});await L.abrir('w1','RH-RES-02');await L.clic('[data-a=salida][data-k=imprimir]');ok(L.escrituras.length===0&&L.ventanas[0].html.includes('ACTA ADMINISTRATIVA POR INASISTENCIAS'),'sin permiso de edición imprime y no escribe');
 L.PLATINUM_FORMATOS_RH.plantillas();ok(/no puede cambiar los formatos/.test(L.avisos.at(-1)[0]),'ni cambia los formatos');

 /* ---------- Desde la baja ---------- */
 const G=contexto();G.modal('<p>Ficha</p>');const w1=G.WORKERS[0];Object.assign(w1,{estatus:'BAJA',fecha_baja:'2026-12-20',motivo_baja:'DESPIDO JUSTIFICADO (ART. 47 LFT)',observaciones:'Nota | BAJA: DESPIDO JUSTIFICADO (ART. 47 LFT) — Conducta ficticia. | otra'});
 const p=G.openRescision('w1');delete w1.fecha_baja;w1.observaciones='';await p;await espera();
 eq([G.E().clave,G.E().campos.efectiva,G.E().op.observacion,G.document.querySelectorAll('#modals .overlay').length],['RH-RES-04','20/12/2026','Conducta ficticia.',2],'aviso de rescisión con la fecha y la causa de la baja, sobre la ventana abierta');
 G.closeModal2();eq(G.document.querySelectorAll('#modals .overlay').length,1,'al cerrar queda la ventana anterior');
 w1.fecha_baja='2026-12-20';await G.openActaAbandono('w1');await espera();eq([G.E().clave,G.E().tablas.faltas.length],['RH-RES-02',5],'el abandono levanta el acta con todas las faltas del período');

 /* ---------- El documento sólo afirma lo que se consultó ---------- */
 const previo=(formato,fecha,x={})=>({id:'p-'+formato+fecha,trabajador_id:'w1',obra_id:'o1',tipo:'OTRO',fecha,activo:true,created_at:fecha,updated_at:'v1',creado_por:'otra@prueba.invalid',detalle:{formato,version:1,campos:{},tablas:{},marcas:{},op:{},pers:{},iso:{},...x}});
 let Z=contexto();await Z.abrir('w1','RH-RES-02');
 ok(/no hay permiso, vacaciones ni incapacidad registrados que amparen esa fecha/.test(Z.E().campos.hechos)&&!/se detectó/.test(Z.E().campos.hechos)&&Z.E().campos.anexos==='','con todo consultado se dice; el medio de control no se inventa');
 await Z.pon('medio','biometrico');ok(/se detectó en la revisión de: reporte biométrico/i.test(Z.E().campos.hechos)&&Z.E().marcas['ca.biometrico']&&Z.E().tablas.faltas[0].medio,'al elegir el medio se cita y se marca como anexo');
 Z=contexto({salud:false});await Z.abrir('w1','RH-RES-02');ok(/no hay permiso ni vacaciones registrados/.test(Z.E().campos.hechos)&&!/incapacidad/.test(Z.E().campos.hechos)&&Z.av('ambar').some(t=>/no puede ver las incapacidades/.test(t)),'sin permiso de salud no se afirma que no haya incapacidad');
 Z=contexto();Z.falla='vacaciones.select';await Z.abrir('w1','RH-RES-04');ok(!/sin permiso|acreditada/.test(Z.E().campos.hechos)&&Z.E().campos.sinpermiso===''&&Z.av('ambar').some(t=>/No se pudieron leer los permisos/.test(t)),'si la lectura falla el aviso de rescisión no afirma nada sobre permisos');
 Z=contexto();await Z.abrir('w1','RH-RES-04');ok(!/RH-RES-03/.test(Z.E().campos.sinpermiso),'no se cita una solicitud de aclaración que no existe');
 const todas=['2026-12-01','2026-12-04','2026-12-09','2026-12-15','2026-12-18'];
 Z=contexto({actasPrevias:[previo('RH-RES-03','2026-12-19',{tablas:{faltas:todas.map(f=>({f,_c:true}))}})]});await Z.abrir('w1','RH-RES-04');ok(/Obra en el expediente la solicitud de aclaración de inasistencias \(RH-RES-03\) de fecha 19 de diciembre de 2026/.test(Z.E().campos.sinpermiso),'si existe y cubre las fechas, se cita con su fecha');
 Z=contexto({actasPrevias:[previo('RH-RES-03','2026-12-19',{tablas:{faltas:[{f:'2026-12-15',_c:true}]},campos:{respuesta:'Acudí al hospital.'}})]});await Z.abrir('w1','RH-RES-04');
 ok(Z.rojos().some(t=>/15\/12\/2026.*Acudí al hospital/.test(t))&&Z.E().campos.sinpermiso===''&&!/sin causa justificada/.test(Z.E().campos.hechos),'la respuesta del trabajador impide afirmar que no hubo causa');
 await Z.escribe('#frh-hoja .va.ap[data-c=hechos]','Hechos propios.');ok(Z.av('ok').some(t=>/^4 faltas/.test(t)),'la fecha con respuesta no se cuenta como injustificada');

 /* ---------- Reingreso, faltas anuladas y otra causa ---------- */
 Z=contexto({actasPrevias:[previo('RH-RES-01','2026-12-02',{tablas:{faltas:[{f:'2026-12-01',_c:true}]}})]});Z.WORKERS[0].fecha_reingreso='2026-12-07';await Z.abrir('w1','RH-RES-01');
 eq(Z.E().tablas.faltas.map(r=>r.f),['2026-12-09','2026-12-15','2026-12-18'],'un reingreso no arrastra faltas de la relación anterior');
 await Z.abrir('w1','RH-RES-07');ok(!Z.E().marcas['ck.r01'],'ni marca documentos de la relación anterior');
 Z=contexto({actasPrevias:[previo('RH-RES-01','2026-12-12',{tablas:{faltas:[{f:'2026-12-10',_c:true},{f:'2026-12-11',_c:false}]}})]});await Z.abrir('w1','RH-RES-01');
 eq(Z.E().tablas.faltas.map(r=>r.f),['2026-12-01','2026-12-04','2026-12-09','2026-12-11','2026-12-15','2026-12-18'],'una falta que se corrigió en el calendario no vuelve; la agregada a mano sí');
 Z=contexto({faltas:['2026-12-15']});await Z.abrir('w1','RH-RES-04',{fecha_baja:'2026-12-20',observacion:'Conducta ficticia.',otraCausa:true});eq([Z.E().op.fraccion,Z.E().campos.hechos],['','Conducta ficticia.'],'un despido por otra causa no se presenta como inasistencias');
 await Z.clic('[data-a=salida][data-k=imprimir]');ok(Z.DB.actas.length===0&&/fracción/.test(Z.avisos.at(-1)[0]),'y pide indicar la fracción');
 Z=contexto({actasPrevias:[previo('RH-RES-03','2026-12-19'),previo('RH-RES-04','2026-12-20',{iso:{efectiva:'2026-12-20'}})]});await Z.abrir('w1','RH-RES-07');
 eq(['ck.r03','ck.r04','ck.r05'].map(k=>!!Z.E().marcas[k]),[false,false,false],'el control no marca respuesta, entrega ni pago que no constan');
 await Z.abrir('w1','RH-RES-06');eq(Z.E().iso.separacion,'2026-12-20','la separación sale del aviso de rescisión ya guardado');

 /* ---------- Un solo dato en el panel y en la hoja ---------- */
 Z=contexto();await Z.abrir('w1','RH-RES-03');const alta=Z.q('#frh-fecha');
 for(const v of ['0002-12-23','0020-12-23','0202-12-23'])await Z.pon('fecha',v);eq([Z.E().iso.fecha,Z.E().iso.limite],['2026-12-22','2026-12-28'],'el año a medio escribir no cambia nada');
 await Z.pon('fecha','2026-12-23');eq([Z.E().iso.fecha,Z.E().iso.limite,Z.q('#frh-fecha')===alta],['2026-12-23','2026-12-29',true],'cambia la fecha, recalcula el plazo y no se recrea el campo');
 await Z.pon('limite','2026-12-31');await Z.pon('fecha','2026-12-24');eq(Z.E().iso.limite,'2026-12-31','un plazo elegido a mano se respeta');
 await Z.escribe('#frh-hoja [data-tk=hora_limite]','9:30');eq(Z.E().iso.hora_limite,'09:30','la hora del plazo también');
 await Z.escribe('#frh-hoja [data-tk=lugar_limite]','OFICINA DE PRUEBA');eq([Z.E().op.lugar_limite,Z.q('#frh-lugar_limite')?.value??'OFICINA DE PRUEBA'],['OFICINA DE PRUEBA','OFICINA DE PRUEBA'],'lo escrito en la hoja es el mismo dato del panel');
 Z=contexto();await Z.abrir('w1','RH-RES-04');await Z.escribe('#frh-hoja [data-tk=efectiva]','20/12/2026');eq([Z.E().iso.efectiva,Z.E().campos.efectiva],['2026-12-20','20/12/2026'],'una fecha corregida en la hoja cambia la del documento');
 await Z.escribe('#frh-hoja [data-tk=efectiva]','20 de diciembre');ok(Z.rojos().some(t=>/no se reconoce como fecha/.test(t)),'una fecha incompleta se avisa');
 Z=contexto();await Z.abrir('w1','RH-RES-01');await Z.escribe('#frh-hoja [data-tabla=faltas][data-i="0"][data-c=justificante]','Receta médica');
 ok(Z.E().campos.total==='4 faltas: 04/12/2026, 09/12/2026, 15/12/2026 y 18/12/2026.'&&Z.av('ambar').some(t=>/01\/12\/2026 se capturó «Receta médica»/.test(t)),'una falta con justificante no se cuenta como injustificada');
 await Z.escribe('#frh-hoja [data-tabla=faltas][data-i="0"][data-c=justificante]','No presentó justificante');eq(Z.E().campos.total.slice(0,8),'5 faltas','escribir que no hubo justificante no la justifica');
 await Z.escribe('#frh-hoja [data-tabla=faltas][data-i="0"][data-c=aviso]','Avisó por teléfono');await Z.marca('[data-falta="2026-12-01"]',false);await Z.marca('[data-falta="2026-12-01"]',true);eq(Z.E().tablas.faltas[0].aviso,'Avisó por teléfono','quitar y volver a poner una fecha conserva lo escrito');
 await Z.marca('[data-falta="2026-12-04"]',false);await Z.pon('hasta','2026-12-20');ok(!Z.E().tablas.faltas.some(r=>r.f==='2026-12-04'),'mover el período no regresa la fecha que se desmarcó');
 await Z.escribe('#frh-hoja [data-tabla=faltas][data-i="1"][data-c=fecha]','10/12/2026');ok(Z.E().tablas.faltas.some(r=>r.f==='2026-12-10')&&Z.av('ambar').some(t=>/el calendario de faltas no cambia/.test(t)),'corregir la fecha en la hoja avisa que el calendario sigue igual');
 Z=contexto({faltas:['2026-12-18']});await Z.abrir('w1','RH-RES-01');await Z.clic('[data-fila="-1"][data-tabla=faltas]');eq([Z.E().tablas.faltas.length,Z.preguntas.length],[1,0],'«quitar renglón» no se lleva una falta cuando sólo sobran renglones vacíos');
 Z=contexto();await Z.abrir('w1','RH-RES-02');await Z.escribe('#frh-hoja .va[data-c=intervienen]','PERSONA ESCRITA');await Z.pon('testigo2','testigo tres');
 ok(Z.E().campos.intervienen==='PERSONA ESCRITA'&&Z.av('ambar').some(t=>/Personas que intervienen/.test(t)),'un texto propio se respeta y se avisa si quedó desfasado');
 await Z.clic('[data-a="soltar:intervienen"]');ok(/TESTIGO TRES/.test(Z.E().campos.intervienen),'«Actualizar» vuelve a la propuesta');

 /* ---------- Finiquito: sin inventar pago y sin perder lo escrito ---------- */
 const pap2={...papel,entradas:{...papel.entradas,sd:'400',fecha_alta:'2024-03-11'}};Z=contexto({papel:pap2});await Z.abrir('w1','RH-RES-05');
 ok(Z.E().campos.salario==='400.00'&&Z.av('ambar').some(t=>/salario \$400\.00 \(la ficha dice \$350\.00\)/.test(t)),'se imprime el salario del cálculo y se avisa si la ficha difiere');
 ok(!Z.E().iso.pago&&Z.E().campos.forma_pago==='TRANSFERENCIA'&&Z.av('info').some(t=>/Fecha prevista de pago en el papel: 23\/12\/2026/.test(t)),'la fecha de pago queda en blanco: no se afirma un pago');
 const fila=k=>Z.E().tablas.finiquito.findIndex(r=>r.k===k);await Z.escribe(`#frh-hoja [data-tabla=finiquito][data-i="${fila('otras')}"][data-c=per]`,'$500');
 eq([Z.E().tablas.finiquito[fila('otras')].per,Z.E().campos.total_per],['500.00','11,469.86'],'el importe escrito se normaliza y se suma');
 await Z.pon('terminacion','2026-12-21');await espera(12);ok(Z.E().tablas.finiquito[fila('otras')].per==='500.00'&&Z.rojos().some(t=>/escritos a mano para otra fecha/.test(t)),'al cambiar la fecha se conserva lo escrito y se advierte');
 await Z.clic('[data-a=recalcular]');await espera(12);ok(!Z.E().tablas.finiquito[fila('otras')].per&&!Z.rojos().some(t=>/para otra fecha/.test(t)),'y se puede volver a los importes del cálculo');
 await Z.escribe(`#frh-hoja [data-tabla=finiquito][data-i="${fila('otras')}"][data-c=per]`,'quinientos');ok(Z.rojos().some(t=>/No se suma: «quinientos»/.test(t)),'un importe con letra se avisa');
 Z=contexto({papel});Object.assign(Z.WORKERS[0],{motivo_baja:'RENUNCIA VOLUNTARIA',estatus:'BAJA',fecha_baja:'2026-12-22'});await Z.abrir('w1','RH-RES-05');ok(!Z.q('[data-a=prima]')&&/quince años/.test(Z.q('#frh-prima').textContent),'en renuncia con menos de quince años no se ofrece la prima de antigüedad');
 const fb=Z.PLATINUM_FORMATOS_RH._pruebas.armarFiniquito({dias_pendientes:'1',aviso_antiguedad:'Aviso de prueba'},{salarios:350},'x',false);eq([fb.nota,fb.pago,fb.filas[0].per],['Aviso de prueba','','350.00'],'la advertencia de antigüedad del cálculo llega al documento');

 /* ---------- Guardar: errores claros, sin duplicar ni cerrar a medias ---------- */
 Z=contexto();await Z.abrir('w1','RH-RES-06');Z.PLATINUM_FORMATOS_RH_NUCLEO.word&&(Z.JSZip=undefined);await Z.clic('.m-foot [data-a=salida][data-k=word]');
 ok(Z.DB.actas.length===1&&/Se guardó en Actas, pero no se pudo bajar el Word/.test(Z.avisos.at(-1)[0]),'si falla el Word se dice que sí se guardó');
 Z=contexto();await Z.abrir('w1','RH-RES-06');Z.q('.m-foot [data-a=salida][data-k=imprimir]').dispatchEvent(new (parseHTML('').window.Event)('click',{bubbles:true}));Z.closeModal();ok(Z.q('#frh-raiz')&&/Espera a que termine de guardar/.test(Z.avisos.at(-1)[0]),'no se cierra mientras se guarda');await espera();ok(Z.DB.actas.length===1&&Z.E().guardado.id==='a1','y el guardado termina bien');
 Z=contexto({papel});await Z.abrir('w1','RH-RES-05');await Z.pon('testigo1','x').catch(()=>{});await Z.imprime();eq([Z.DB.actas[0].testigo1,Z.DB.actas[0].tipo],['','CEDULA DE FINIQUITO'],'un formato sin testigos no guarda testigos');

 /* ---------- Formato de la empresa ---------- */
 const cfgRh={'formatos_rh_JIRE_RH-RES-03':{v:2,ajustes:{v:{rh:'ENCARGADA FICTICIA',lugar_limite:'OFICINA CENTRAL'}}}};
 Z=contexto({config:cfgRh});await Z.abrir('w1','RH-RES-03');eq([Z.E().campos.rh,Z.E().op.lugar_limite],['ENCARGADA FICTICIA','OFICINA CENTRAL'],'los datos fijos entran como valor inicial');
 await Z.pon('rh','otra persona');eq(Z.E().campos.rh,'OTRA PERSONA','y lo que se captura después manda');
 Z=contexto({config:cfgRh});await Z.abrir('w1','RH-RES-03');Z.DB.config['formatos_rh_JIRE_RH-RES-03'].v=7;await Z.clic('[data-a=personalizar]');Z.q('#frh-hoja .tx[data-t=titulo]').textContent='CHOQUE';Z.q('#frh-hoja .tx[data-t=titulo]').dispatchEvent(new (parseHTML('').window.Event)('input',{bubbles:true}));
 await Z.clic('[data-a=siempre]');ok(Z.DB.config['formatos_rh_JIRE_RH-RES-03'].v===7&&/otra persona cambió este formato/.test(Z.avisos.at(-1)[0]),'no se pisa el formato que otra persona cambió');
 for(const t of ['Aviso para Ana Prueba Ficticio','CURP: XAXA000101HDFXXX00']){Z.WORKERS[0].curp='XAXA000101HDFXXX00';Z.E().w.curp='XAXA000101HDFXXX00';Z.q('#frh-hoja .tx[data-t=titulo]').textContent=t;Z.q('#frh-hoja .tx[data-t=titulo]').dispatchEvent(new (parseHTML('').window.Event)('input',{bubbles:true}));await Z.clic('[data-a=siempre]');ok(/lleva el nombre o un dato del trabajador/.test(Z.avisos.at(-1)[0]),'el nombre en otro orden o la CURP tampoco se guardan: '+t);}
 Z=contexto();await Z.abrir('w1','RH-RES-06');await Z.clic('[data-a=personalizar]');await Z.clic('[data-a=mas][data-k=parrafo]');await Z.clic('[data-a=mas][data-k=apartado]');
 const vis=()=>Z.PLATINUM_FORMATOS_RH_NUCLEO.componer('RH-RES-06',Z.PLATINUM_FORMATOS_RH_NUCLEO.mezclar(Z.E().base,Z.E().aj)).bloques.map(b=>b.id),xs=()=>vis().filter(k=>/^x/.test(k));const [x1,x2]=xs();
 await Z.clic(`[data-mover="-1"][data-id="${x2}"]`);eq(xs(),[x2,x1],'un párrafo agregado se puede subir');const antesDe=vis().indexOf(x2);await Z.clic(`[data-mover="-1"][data-id="${x2}"]`);eq([vis().indexOf(x2),xs().length],[antesDe-1,2],'y sigue subiendo entre los apartados del formato');
 const NU=Z.PLATINUM_FORMATOS_RH_NUCLEO,cad={x:[{id:'xa',tipo:'parrafo',tras:'titulo',t:'uno'},{id:'xb',tipo:'parrafo',tras:'xa',t:'dos'}],o:{xa:1}};
 eq(NU.compactar('RH-RES-06',NU.limpiar(cad)).x.map(x=>[x.id,x.tras]),[['xb','titulo']],'al quitar un agregado, el de abajo conserva su lugar');
 const cad2={x:[{id:'xa',tipo:'parrafo',tras:'titulo',t:'1'},{id:'xc',tipo:'parrafo',tras:'titulo',t:'2'},{id:'xb',tipo:'parrafo',tras:'xa',t:'3'}],o:{xa:1}},sinQ=a=>NU.componer('RH-RES-06',a).bloques.filter(b=>!b.oculto).map(b=>b.id);eq(sinQ(NU.compactar('RH-RES-06',NU.limpiar(cad2))),sinQ(cad2),'guardar no cambia el orden de lo agregado');

 /* ---------- Centro cargado a medias, corrección y reingreso ---------- */
 Z=contexto();let completo=0;Z.OBRA_CARGA_COMPLETA=false;Z.OBRA_DATOS_ID='o1';Z.conCentroCompleto=f=>{completo++;return f();};await Z.abrir('w1','RH-RES-02');eq([completo,Z.E()?.clave],[1,'RH-RES-02'],'con la carga ligera primero se completa el centro');
 Z=contexto();await Z.abrir('w1','RH-RES-02');await Z.imprime();Z.closeModal();Z.VAC.push({trabajador_id:'w1',fecha_inicio:'2026-12-18',fecha_fin:'2026-12-18',tipo:'PERMISO',activo:true});const hechos0=Z.DB.actas[0].detalle.campos.hechos;Z.PLATINUM_FORMATOS_RH.corregir('a1');await espera(10);
 ok(Z.E().campos.hechos===hechos0&&!Z.E().sucio&&Z.rojos().some(t=>/18\/12\/2026 tiene permiso registrado/.test(t)),'al corregir se respeta lo guardado y se revisan otra vez los permisos');
 Z=contexto();Object.assign(Z.WORKERS[0],{fecha_reingreso:'2026-01-05',observaciones:'BAJA: DESPIDO JUSTIFICADO (ART. 47 LFT) — Causa de otra relación.'});await Z.openRescision('w1');await espera();eq(Z.E().op.observacion,'','un reingreso no hereda la causa de su baja anterior');

 /* ---------- Segunda revisión: una prueba por cada caso ---------- */
 const tec=(X,s,v)=>{const el=typeof s==='string'?X.q(s):s;assert(el,'no existe '+s);el.textContent=v;el.dispatchEvent(new (parseHTML('').window.Event)('input',{bubbles:true}));return el;};
 const cel=(i,c,t='faltas')=>`#frh-hoja [data-tabla=${t}][data-i="${i}"][data-c=${c}]`,filaDe=(X,f)=>X.E().tablas.faltas.findIndex(r=>r.f===f),sinCausa=/sin causa justificada acreditada/;
 // Justificante capturado en un documento y pisado por otro posterior.
 const renglones=(l,x={})=>l.map(f=>({f,_c:true,fecha:f,...(x[f]||{})}));
 for(const arrastre of [{},{'2026-12-15':{justificante:'SIN JUSTIFICANTE',_m:{justificante:true}}}]){
  Z=contexto({actasPrevias:[previo('RH-RES-01','2026-12-21',{tablas:{faltas:renglones(todas,{'2026-12-15':{justificante:'Receta médica, entregada el 21/12',_m:{justificante:true}}})}}),previo('RH-RES-03','2026-12-22',{iso:{limite:'2026-12-21'},tablas:{faltas:renglones(todas,arrastre)}})]});await Z.abrir('w1','RH-RES-04');
  ok(Z.rojos().some(t=>/15\/12\/2026.*Receta médica/.test(t))&&!sinCausa.test(Z.E().campos.hechos)&&Z.E().campos.sinpermiso==='','un documento posterior no borra el justificante capturado en otro');}
 // Manifestación en el acta y observaciones del reporte.
 Z=contexto({actasPrevias:[previo('RH-RES-02','2026-12-21',{tablas:{faltas:renglones(todas)},campos:{manifiesta_trabajador:'Estuve internado y entregué la incapacidad.'}})]});await Z.abrir('w1','RH-RES-04');
 ok(Z.rojos().some(t=>/manifestación del trabajador en RH-RES-02: «Estuve internado/.test(t))&&!sinCausa.test(Z.E().campos.hechos)&&!Z.av('ok').length,'lo que manifestó en el acta impide afirmar que no hubo causa');
 await Z.clic('[data-a^="contar:"]');ok(sinCausa.test(Z.E().campos.hechos)&&Z.av('ambar').some(t=>/Se cuentan como injustificadas porque así se indicó/.test(t))&&Z.av('ok').length===1,'quien revisa puede decidir que no las justifica, y queda dicho');
 await Z.imprime();await Z.abrir('w1','RH-RES-01');ok(Z.E().tablas.faltas.length===5&&Z.E().campos.total.startsWith('5 faltas')&&Z.q('[data-a^="nocontar:"]'),'la decisión se conserva en los demás documentos');
 await Z.clic('[data-a^="nocontar:"]');eq(Z.E().campos.total,'','y se puede deshacer');
 Z=contexto({actasPrevias:[previo('RH-RES-01','2026-12-21',{tablas:{faltas:renglones(todas)},campos:{observaciones:'Trajo receta el lunes.'}})]});await Z.abrir('w1','RH-RES-04');ok(Z.av('ambar').some(t=>/se observó: «Trajo receta el lunes\.»/.test(t)),'las observaciones de Recursos Humanos se muestran antes del aviso');
 for(const no of ['NO DESEA MANIFESTAR NADA','No respondió en el plazo','El trabajador no respondió','Se negó a firmar','No pidió permiso','No avisó ni pidió permiso','No se comunicó','No hubo aviso','No presentó justificante alguno','NO PRESENTO COMPROBANTE MEDICO','No avisó a su jefe','No, no avisó','Sin aviso']){
  Z=contexto({actasPrevias:[previo('RH-RES-03','2026-12-19',{iso:{limite:'2026-12-21'},tablas:{faltas:renglones(todas)},campos:{respuesta:no}})]});await Z.abrir('w1','RH-RES-04');ok(sinCausa.test(Z.E().campos.hechos)&&!Z.rojos().length,'«'+no+'» no es un justificante');}
 for(const si of ['No avisó, presentó justificante','NO SE PRESENTO POR INCAPACIDAD','No avisó presentó justificante','No hubo falta','No faltó','No avisó porque estaba en el hospital','No pidió permiso avisó al jefe','Se negó a firmar, trae receta','No tuvo faltas']){
  Z=contexto({actasPrevias:[previo('RH-RES-03','2026-12-19',{iso:{limite:'2026-12-21'},tablas:{faltas:renglones(todas)},campos:{respuesta:si}})]});await Z.abrir('w1','RH-RES-04');ok(!sinCausa.test(Z.E().campos.hechos)&&Z.rojos().length>0,'«'+si+'» sí se revisa');}
 // Incidentes de la obra y caso del IMSS sin certificado.
 Z=contexto({incidentes:[{incapacidad_desde:'2026-12-15',incapacidad_hasta:'2026-12-18',dias_incapacidad:4}]});await Z.abrir('w1','RH-RES-04');eq(Z.E().tablas.faltas.map(r=>r.f),['2026-12-01','2026-12-04','2026-12-09'],'la incapacidad registrada en Incidentes también ampara');
 Z=contexto();Z.falla='control_incidentes_laborales.select';await Z.abrir('w1','RH-RES-04');ok(!/incapacidad/.test(Z.E().campos.sinpermiso)&&Z.av('ambar').some(t=>/incapacidades/.test(t)),'si Incidentes no se pudo leer no se afirma que no haya incapacidad');
 Z=contexto({imss:[{certificado_desde:null,certificado_hasta:null,fecha_evento:'2026-12-15',estado:'PENDIENTE_CERTIFICADO'}]});await Z.abrir('w1','RH-RES-04');eq(Z.E().tablas.faltas.map(r=>r.f),['2026-12-01','2026-12-04','2026-12-09'],'con un certificado pendiente la falta no se propone sola');
 await Z.marca('[data-falta="2026-12-18"]',true);ok(Z.rojos().some(t=>/18\/12\/2026 hay un caso del IMSS del 15\/12\/2026 con certificado pendiente/.test(t))&&!sinCausa.test(Z.E().campos.hechos),'y si se agrega se advierte');
 await Z.clic('[data-a="contar:2026-12-18"]');ok(sinCausa.test(Z.E().campos.hechos),'hasta que alguien decide contarla');
 Z=contexto({imss:[{certificado_desde:null,certificado_hasta:null,fecha_evento:'2026-12-02',estado:'DESCARTADO'}]});await Z.abrir('w1','RH-RES-04');eq(Z.E().tablas.faltas.length,5,'un caso descartado sin certificado no detiene nada');
 // Fecha que no está en el calendario.
 Z=contexto({faltas:['2026-12-09','2026-12-15','2026-12-18'],actasPrevias:[previo('RH-RES-02','2026-12-17',{tablas:{faltas:[{f:'2026-12-16',_c:false}]}})]});await Z.abrir('w1','RH-RES-04');
 ok(Z.rojos().some(t=>/^16\/12\/2026: no está registrada como falta en el calendario/.test(t))&&!Z.av('ok').length&&Z.av('ambar').some(t=>/sólo 3 están en el calendario/.test(t))&&!/calendario de asistencia/.test(Z.E().campos.sinpermiso),'una fecha agregada a mano no completa la causal ni se atribuye al calendario');
 // Plazo abierto de la solicitud de aclaración.
 Z=contexto({actasPrevias:[previo('RH-RES-03','2026-12-22',{iso:{limite:'2026-12-28'},tablas:{faltas:renglones(todas)}})]});await Z.abrir('w1','RH-RES-04');ok(Z.rojos().some(t=>/vence el 28\/12\/2026 y no hay respuesta/.test(t))&&!sinCausa.test(Z.E().campos.hechos),'con el plazo abierto se advierte y no se afirma que no hubo causa');
 Z=contexto({actasPrevias:[previo('RH-RES-03','2026-12-15',{iso:{limite:'2026-12-18'},tablas:{faltas:renglones(todas)}})]});await Z.abrir('w1','RH-RES-04');ok(!Z.rojos().length&&sinCausa.test(Z.E().campos.hechos),'vencido el plazo, ya no');
 // Causa y fecha de la separación.
 Z=contexto();Object.assign(Z.WORKERS[0],{estatus:'BAJA',fecha_baja:'2026-12-20',motivo_baja:'DESPIDO JUSTIFICADO (ART. 47 LFT)',observaciones:'BAJA: DESPIDO JUSTIFICADO (ART. 47 LFT) — Robo ficticio.'});await Z.openRescision('w1');await espera();await Z.clic('[data-a=lista]');await Z.clic('[data-a=formato][data-k=RH-RES-04]');
 ok(Z.av('ambar').some(t=>/Robo ficticio/.test(t))&&Z.E().iso.efectiva==='2026-12-20','la causa de la baja no se pierde al volver a la lista de formatos');
 Z.closeModal();await Z.openActaForm('w1','RH-RES-04');await espera();ok(Z.av('ambar').some(t=>/Robo ficticio/.test(t)),'ni al abrirlo desde Actas');await Z.abrir('w1','RH-RES-02');ok(Z.av('ambar').some(t=>/En la separación se capturó: «Robo ficticio/.test(t)),'y el acta la recuerda');
 Z=contexto();Object.assign(Z.WORKERS[0],{estatus:'BAJA',fecha_baja:'2026-12-20',motivo_baja:'RENUNCIA VOLUNTARIA',observaciones:'BAJA: RENUNCIA VOLUNTARIA'});await Z.abrir('w1','RH-RES-04');ok(Z.rojos().some(t=>/registrada como RENUNCIA VOLUNTARIA/.test(t)),'un aviso de rescisión sobre una renuncia se advierte');
 // Prima de antigüedad: reingreso y documento guardado.
 Z=contexto({papel});Z.WORKERS[0].motivo_baja='RENUNCIA VOLUNTARIA';await Z.abrir('w1','RH-RES-05');ok(Z.q('[data-a=prima]'),'el motivo de una baja anterior no quita la prima a quien sigue activo');
 Z=contexto({papel:pap2});await Z.abrir('w1','RH-RES-05');await Z.imprime();Z.closeModal();Object.assign(Z.WORKERS[0],{sd:'500',fecha_reingreso:'2025-12-01'});Z.PLATINUM_FORMATOS_RH.corregir('a1');await espera(10);await Z.clic('[data-a=prima]');
 eq(Z.E().tablas.finiquito.find(x=>x.k==='antiguedad').per,'13,374.25','al corregir, la prima sale del salario y el ingreso que imprime el documento');
 // Calendario ilegible y traslado de centro.
 Z=contexto({actasPrevias:[previo('RH-RES-01','2026-12-21',{tablas:{faltas:renglones(todas,Object.fromEntries(todas.map(f=>[f,{justificante:'Receta médica',_m:{justificante:true}}])))}})]});Z.falla='incidencias_empleados.select';await Z.abrir('w1','RH-RES-04');ok(Z.rojos().some(t=>/Receta médica/.test(t))&&!sinCausa.test(Z.E().campos.hechos),'si el calendario no se lee, lo capturado en otros documentos se conserva');
 Z=contexto({otras:[previo('RH-RES-03','2026-12-19',{iso:{limite:'2026-12-21'},tablas:{faltas:renglones(todas)},campos:{respuesta:'Entregó incapacidad en la otra obra.'}})]});ok(!Z.ACTAS.length,'(el centro abierto no trae ese documento)');await Z.abrir('w1','RH-RES-04');ok(Z.rojos().some(t=>/otra obra/.test(t)),'se toma en cuenta lo que contestó en el centro anterior');
 // Aviso de rescisión viejo de alguien activo.
 Z=contexto({actasPrevias:[previo('RH-RES-04','2026-10-05',{iso:{efectiva:'2026-10-05'}})]});await Z.abrir('w1','RH-RES-06');ok(Z.av('ambar').some(t=>/se tomó del aviso de rescisión \(05\/10\/2026\)/.test(t)),'se dice de dónde salió la fecha cuando no hay baja');
 // Falta corregida en la hoja.
 Z=contexto({faltas:['2026-12-09','2026-12-15','2026-12-18']});await Z.abrir('w1','RH-RES-01');await Z.escribe(cel(filaDe(Z,'2026-12-18'),'fecha'),'17/12/2026');await Z.imprime();await Z.abrir('w1','RH-RES-04');
 eq(Z.E().tablas.faltas.map(r=>r.f),['2026-12-09','2026-12-15','2026-12-17'],'una falta corregida no se cuenta dos veces');ok(Z.rojos().some(t=>/Van 3 faltas/.test(t))&&Z.q('[data-falta="2026-12-18"]'),'la causal sigue sin cumplirse y la fecha original queda sin marcar');
 await Z.pon('hasta','2026-12-22');eq(Z.E().tablas.faltas.length,3,'ni al mover el período');
 Z=contexto();await Z.abrir('w1','RH-RES-01');await Z.escribe(cel(4,'fecha'),'');ok(!Z.E().tablas.faltas.some(r=>!r.f&&(r.aviso||r.justificante||r.jornada)),'borrar la fecha de un renglón no deja textos sin día');
 // Totales escritos a mano.
 Z=contexto({papel});await Z.abrir('w1','RH-RES-05');await Z.escribe('#frh-hoja .va[data-c=neto]','$10,609.53');ok(!Z.E().manual.neto,'escribir el mismo neto no lo deja fijo');
 await Z.escribe('#frh-hoja .va[data-c=neto]','$10,000');eq(Z.E().campos.neto,'10,000.00','el neto se guarda sin signo de pesos');ok(Z.rojos().some(t=>/El neto está escrito a mano \(\$10,000\.00\) y los renglones dan \$10,609\.53/.test(t)),'un neto que no cuadra se advierte');
 await Z.imprime();ok(/NETO \$10,000\.00$/.test(Z.DB.actas[0].motivo),'sin «$$» en Actas');await Z.clic('[data-a="soltar:neto"]');eq(Z.E().campos.neto,'10,609.53','y se puede volver a la suma');
 // Prima con la base retocada.
 await Z.clic('[data-a=prima]');const ip=Z.E().tablas.finiquito.findIndex(x=>x.k==='antiguedad');await Z.escribe(cel(ip,'base','finiquito'),'33.44 días x $350');await Z.pon('terminacion','2026-12-20');await espera(12);const np=Z.E().tablas.finiquito.find(x=>x.k==='antiguedad');ok(np.base==='33.44 días x $350'&&np.per&&np.per!=='11,702.47','la prima se recalcula y respeta la base que se retocó');
 // Aguinaldo pagado después de guardar el papel.
 for(const [acr,re] of [[5120.55,/toma \$0\.00 de aguinaldo ya pagado y hoy constan \$5,120\.55/],[0,/Reserva de prueba/]]){Z=contexto({papel});Z.PLATINUM_PRESTACIONES_FUENTES={cargar:async()=>({aguinaldo_acreditado:acr}),decision:()=>{throw Error('Reserva de prueba');}};await Z.abrir('w1','RH-RES-05');await espera(12);ok(Z.rojos().some(t=>re.test(t)),'el papel guardado se revisa contra el aguinaldo de hoy');}
 Z=contexto({papel});Z.PLATINUM_PRESTACIONES_FUENTES={cargar:async()=>({aguinaldo_acreditado:0}),decision(){}};await Z.abrir('w1','RH-RES-05');await espera(12);eq(Z.rojos(),[],'y si nada cambió no molesta');
 // Año con dos dígitos.
 Z=contexto();await Z.abrir('w1','RH-RES-06');const fs2=Z.q('#frh-separacion');fs2.setAttribute('type','date');Object.defineProperty(fs2,'type',{value:'date'});fs2.value='0027-01-05';fs2.dispatchEvent(new (parseHTML('').window.Event)('change',{bubbles:true}));fs2.dispatchEvent(new (parseHTML('').window.Event)('focusout',{bubbles:true}));await espera();eq([Z.E().iso.separacion,fs2.value],['2027-01-05','2027-01-05'],'05/01/27 es 2027');
 // Falta quitada en un documento guardado.
 Z=contexto();await Z.abrir('w1','RH-RES-01');await Z.marca('[data-falta="2026-12-15"]',false);await Z.imprime();Z.closeModal();Z.PLATINUM_FORMATOS_RH.corregir('a1');await espera(10);await Z.pon('hasta','2026-12-19');ok(!Z.E().tablas.faltas.some(r=>r.f==='2026-12-15'),'al corregir, la fecha que se había quitado no regresa');
 // Nombre, centro y jornada corregidos en la hoja.
 Z=contexto();await Z.abrir('w1','RH-RES-02');await Z.escribe('#frh-hoja td .va[data-c=trabajador]','PRUEBA FICTICIO ANITA');ok(/El trabajador PRUEBA FICTICIO ANITA no se presentó/.test(Z.E().campos.hechos),'el nombre corregido llega a los hechos');
 await Z.abrir('w1','RH-RES-04');await Z.escribe('#frh-hoja td .va[data-c=centro]','BODEGA FICTICIA');ok(/en el centro de trabajo BODEGA FICTICIA/.test(Z.E().campos.hechos),'el centro también');
 Z=contexto();await Z.abrir('w1','RH-RES-01');await Z.escribe('#frh-hoja td .va[data-c=jornada]:not([data-tabla])','Lunes a viernes de 14:00 a 22:00 h');eq([Z.E().op.lv,Z.E().tablas.faltas[0].jornada,Z.q('#frh-lv').value],['14:00 a 22:00 h','14:00 a 22:00 h','14:00 a 22:00 h'],'el horario de la hoja llega a los renglones y a Datos');
 await Z.escribe('#frh-hoja td .va[data-c=jornada]:not([data-tabla])','Turno mixto');ok(Z.rojos().some(t=>/«Turno mixto»\) no es el de los renglones/.test(t)),'y si no se puede separar se advierte');await Z.pon('sab','');eq(Z.E().campos.jornada,'Turno mixto','cambiar el sábado no borra lo escrito');
 ok(Z.PLATINUM_FORMATOS_RH_NUCLEO.AUTOMATICOS.has('jornada'),'el horario no se fija en el formato de la empresa');
 // Ciudad escrita junto a la fecha.
 Z=contexto();await Z.abrir('w1','RH-RES-04');await Z.escribe('#frh-hoja .va[data-c=lugarfecha]','Otra Ciudad, 22 de diciembre de 2026');await Z.pon('fecha','2026-12-23');eq(Z.E().campos.lugarfecha,'Otra Ciudad, 23 de diciembre de 2026','cambiar la fecha conserva la ciudad escrita');
 await Z.escribe('#frh-hoja .va[data-c=lugarfecha]','Otra Ciudad, 19-dic-2026');ok(Z.rojos().some(t=>/no se reconoce ahí la fecha del documento/.test(t)),'una fecha que no se entiende se advierte');
 // Textos largos.
 Z=contexto();await Z.abrir('w1','RH-RES-02');const largo='Declaración. '.repeat(700);await Z.escribe('#frh-hoja .va[data-c=manifiesta_trabajador]',largo);eq(Z.E().campos.manifiesta_trabajador.length,largo.length,'una declaración larga no se corta');
 // Segunda acta por la misma falta.
 await Z.imprime();await Z.abrir('w1','RH-RES-02');eq(Z.E().tablas.faltas.map(r=>r.f),['2026-12-15'],'la siguiente acta parte de la última falta que aún no tiene');await Z.marca('[data-falta="2026-12-18"]',true);ok(Z.rojos().some(t=>/Ya hay un acta por la falta del 18\/12\/2026/.test(t)),'y repetirla se advierte');
 // Expediente completo.
 await Z.marca('[data-falta="2026-12-18"]',false);await Z.imprime();Z.closeModal();Z.ACTAS.push(previo('RH-RES-05','2023-05-10'));await Z.abrir('w1');ok(/Imprimir sus 2 documento/.test(Z.q('[data-a=paquete]').textContent),'el botón cuenta los documentos de la relación vigente');
 await Z.clic('[data-a=paquete]');eq((Z.ventanas.at(-1).html.match(/class="pagina"/g)||[]).length,2,'y ésos son los que imprime');
 // Testigo dado de baja.
 Z=contexto();Z.WORKERS.push(persona('t1','TESTIGO','FIJO',900,{estatus:'BAJA'}),persona('t2','TESTIGO','DOS NUEVO',901));await Z.abrir('w1','RH-RES-02');eq(Z.E().campos.testigo1,'','no se propone como testigo a quien ya no está');ok([...Z.document.querySelectorAll('#frh-gente option')].some(o=>o.getAttribute('value')==='TESTIGO FICTICIO DOS NUEVO'),'y los nombres salen de la ficha de hoy');
 await Z.pon('testigo2','testigo ficticio fijo');ok(Z.av('ambar').some(t=>/está dado de baja: confirma que puede firmar/.test(t)),'si se escribe, se avisa');
 // Respuesta perdida después de guardar.
 Z=contexto();await Z.abrir('w1','RH-RES-06');Z.perdida='actas.insert';await Z.imprime();eq([Z.DB.actas.length,Z.avisos.at(-1)[0]],[1,'Guardado en Actas.'],'si se corta la conexión después de guardar, se reconoce');
 await Z.escribe('#frh-hoja td .va[data-c=puesto]','OTRO PUESTO');Z.perdida='actas.update';await Z.imprime();eq([Z.DB.actas.length,Z.DB.actas[0].detalle.campos.puesto,Z.avisos.at(-1)[0]],[1,'OTRO PUESTO','Guardado en Actas.'],'al corregir también');
 Z=contexto();await Z.abrir('w1','RH-RES-06');Z.falla='actas.select';Z.perdida='actas.insert';await Z.imprime();ok(/^No se pudo confirmar si se guardó/.test(Z.avisos.at(-1)[0])&&Z.ventanas.at(-1).cerrada,'sin conexión se dice que no se sabe');Z.falla='';await Z.escribe('#frh-hoja td .va[data-c=puesto]','PUESTO FINAL');await Z.imprime();eq([Z.DB.actas.length,Z.DB.actas[0].detalle.campos.puesto],[1,'PUESTO FINAL'],'y volver a guardar no duplica');
 // Formato de la empresa desde un documento viejo.
 Z=contexto();await Z.abrir('w1','RH-RES-06');await Z.imprime();Z.closeModal();Z.DB.config['formatos_rh_JIRE_RH-RES-06']={v:1,ajustes:{t:{pie:'PIE DE OTRA PERSONA'}}};Z.PLATINUM_FORMATOS_RH.corregir('a1');await espera(10);await Z.clic('[data-a=personalizar]');tec(Z,'#frh-hoja .tx[data-t=titulo]','TITULO NUEVO');Z.confirma=false;await Z.clic('[data-a=siempre]');
 ok(/es distinto del que lleva este documento/.test(Z.preguntas.at(-1))&&Z.DB.config['formatos_rh_JIRE_RH-RES-06'].v===1,'antes de reemplazar un formato más nuevo se dice');Z.confirma=true;Z.perdida='config.update';await Z.clic('[data-a=siempre]');ok(Z.DB.config['formatos_rh_JIRE_RH-RES-06'].v===2&&/Listo/.test(Z.avisos.at(-1)[0]),'y si la respuesta se pierde no se culpa a nadie');
 // Personalizar: lo que no cabe se dice.
 Z=contexto();await Z.abrir('w1','RH-RES-07');await Z.clic('[data-a=personalizar]');await Z.clic('[data-a=mas][data-k=firma]');ok(/no tiene a la vista el bloque de firmas/.test(Z.avisos.at(-1)[0])&&!Z.E().sucio&&!(Z.E().aj.x||[]).length,'«＋ Firma» donde no hay firmas no deja un agregado invisible');
 Z=contexto();Z.PLATINUM_FORMATOS_RH.plantillas();await espera();await Z.clic('[data-a=plantilla][data-k=RH-RES-01]');ok(!Z.q('[data-fila][data-tabla=faltas]'),'en la muestra no se ofrecen renglones que no se guardan');
 Z=contexto();await Z.abrir('w1','RH-RES-04');await Z.pon('fraccion','II');await Z.clic('[data-a=personalizar]');await Z.clic('[data-a=mas][data-k=parrafo]');const xid=Z.E().aj.x[0].id,lugar=()=>[...Z.document.querySelectorAll('#frh-hoja .blq')].findIndex(b=>b.dataset.b===xid);let l0=lugar();
 for(let i=0;i<4;i++){await Z.clic(`[data-mover="-1"][data-id="${xid}"]`);const l=lugar();eq(l,l0-1,'cada clic sube un lugar');l0=l;}

 /* ---------- Tercera revisión ---------- */
 const contesta=(txt,x={})=>contexto({...x,actasPrevias:[previo('RH-RES-03','2026-12-19',{iso:{limite:'2026-12-21'},tablas:{faltas:renglones(todas)},campos:{respuesta:txt}})]});
 for(const si of ['No quiso recibir el justificante el residente','Se negó a recibir el justificante el residente','No me dio permiso el residente','No le contestó el residente','Nadie me avisó','No se le avisó','No hubo residente en la obra','No contestó la empresa']){Z=contesta(si);await Z.abrir('w1','RH-RES-04');ok(!sinCausa.test(Z.E().campos.hechos)&&Z.rojos().length>0,'«'+si+'» habla de la empresa: se revisa');}
 for(const no of ['No avisó a su jefe ni a la empresa','No me avisó','No contestó los mensajes de su jefe']){Z=contexto();await Z.abrir('w1','RH-RES-01');await Z.escribe(cel(0,'aviso'),no);ok(Z.E().campos.total.startsWith('5 faltas'),'«'+no+'» en la columna sigue siendo una negativa');}
 // La decisión vale para lo que se vio al tomarla, y la última manda.
 Z=contexto();await Z.abrir('w1','RH-RES-01');for(let i=0;i<5;i++)await Z.escribe(cel(i,'aviso'),'Mandó mensaje');await Z.clic('[data-a^="contar:"]');ok(Z.E().campos.total.startsWith('5 faltas'),'se decide contarlas');await Z.imprime();Z.DB.actas.push({...previo('RH-RES-03','2026-12-22',{iso:{limite:'2026-12-21'},tablas:{faltas:renglones(todas)},campos:{respuesta:'Estuve internado en el IMSS.'}}),updated_at:'v2'});
 await Z.abrir('w1','RH-RES-04');ok(Z.rojos().some(t=>/«Mandó mensaje»; además, una respuesta del trabajador en RH-RES-03: «Estuve internado/.test(t))&&!sinCausa.test(Z.E().campos.hechos),'un motivo nuevo vuelve a preguntarse');
 const con=(f,x,o={})=>({...previo(f,'2026-12-21',{iso:{limite:'2026-12-21'},tablas:{faltas:renglones(todas,{'2026-12-15':x})}}),...o}),rec={justificante:'Receta médica',_m:{justificante:true}};
 Z=contexto({actasPrevias:[con('RH-RES-01',{...rec,_n:'«Receta médica»',_k:'2026-12-21T10:00:00Z'},{updated_at:'2026-12-21T10:00:00Z'}),con('RH-RES-03',{...rec,_n:'',_k:'2026-12-22T10:00:00Z'},{updated_at:'2026-12-22T10:00:00Z'})]});await Z.abrir('w1','RH-RES-04');ok(Z.rojos().some(t=>/15\/12\/2026.*Receta médica/.test(t)),'«No contarla» se conserva en el siguiente documento');
 // Manda lo último que se corrigió, aunque sea en un documento de fecha anterior.
 Z=contexto({faltas:['2026-12-09','2026-12-15','2026-12-18'],actasPrevias:[{...previo('RH-RES-01','2026-12-20',{tablas:{faltas:[{f:'2026-12-09',_c:true},{f:'2026-12-15',_c:true},{f:'2026-12-17',_o:'2026-12-18'}]}}),updated_at:'2026-12-22T12:00:00Z'},{...previo('RH-RES-03','2026-12-21',{iso:{limite:'2026-12-21'},tablas:{faltas:renglones(['2026-12-09','2026-12-15','2026-12-18'])}}),updated_at:'2026-12-21T12:00:00Z'}]});await Z.abrir('w1','RH-RES-04');
 eq(Z.E().tablas.faltas.map(r=>r.f),['2026-12-09','2026-12-15','2026-12-17'],'la falta corregida después no se suma a la original');await Z.marca('[data-falta="2026-12-18"]',true);ok(Z.rojos().some(t=>/^17\/12\/2026: no está registrada/.test(t))&&!Z.av('ok').length,'y si se agregan las dos, la que no está en el calendario se señala');
 // Incapacidad vigente junto a un caso descartado, caso viejo e incidente sin fechas.
 const caso=(estado,x={})=>({certificado_desde:'2026-12-15',certificado_hasta:'2026-12-18',estado,fecha_evento:'2026-12-15',...x});
 for(const imss of [[caso('DESCARTADO'),caso('EN_SEGUIMIENTO')],[caso('EN_SEGUIMIENTO'),caso('DESCARTADO')]]){Z=contexto({imss});await Z.abrir('w1','RH-RES-04');await Z.marca('[data-falta="2026-12-15"]',true);ok(Z.rojos().some(t=>/15\/12\/2026 tiene incapacidad del IMSS registrada/.test(t))&&!Z.q('[data-a^="contar:"]'),'un caso descartado no tapa la incapacidad vigente');}
 const pend=f=>caso('PENDIENTE_CERTIFICADO',{certificado_desde:null,certificado_hasta:null,fecha_evento:f});
 Z=contexto({imss:[pend('2025-02-10')]});Z.WORKERS[0].fecha_reingreso='2026-06-01';await Z.abrir('w1','RH-RES-04');eq(Z.E().tablas.faltas.length,5,'un caso pendiente de la relación anterior no detiene nada');
 Z=contexto({imss:[pend('2026-02-10')]});await Z.abrir('w1','RH-RES-01');ok(!Z.E().tablas.faltas.some(r=>r.f)&&Z.av('ambar').some(t=>/no se propusieron: hay un caso del IMSS del 10\/02\/2026 con certificado pendiente/.test(t)),'si uno vigente detiene la propuesta, se explica');
 Z=contexto({incidentes:[{tipo:'INCAPACIDAD',fecha_hora:'2026-12-15T15:00:00+00:00',incapacidad_desde:null,incapacidad_hasta:null,dias_incapacidad:4},{tipo:'ACCIDENTE',fecha_hora:'2026-12-01T15:00:00+00:00',incapacidad_desde:null,dias_incapacidad:null}]});await Z.abrir('w1','RH-RES-04');eq(Z.E().tablas.faltas.map(r=>r.f),['2026-12-01','2026-12-04','2026-12-09'],'una incapacidad guardada sin fechas también se revisa');
 // Actas por falta del formato anterior.
 const vieja={...previo('X','2026-12-16'),detalle:{formato:'FALTAS_INJUSTIFICADAS',falta:{fecha:'2026-12-15'},manifestacion:'Estuve internado en el IMSS.'}};Z=contexto({actasPrevias:[vieja]});await Z.abrir('w1','RH-RES-04');ok(Z.rojos().some(t=>/manifestación del trabajador en el acta del 16\/12\/2026: «Estuve internado/.test(t)),'lo que manifestó en un acta del formato anterior también cuenta');
 for(const [txt,si] of [['No dio respuesta a la solicitud',false],['Pendiente',false],['Se niega a firmar',false],['Estuve enfermo, traigo receta',true]]){Z=contesta(txt);await Z.abrir('w1','RH-RES-07');eq(!!Z.E().marcas['ck.r03'],si,'control: «'+txt+'»');}
 // Fecha mal escrita y corregida.
 Z=contexto();await Z.abrir('w1','RH-RES-01');await Z.escribe(cel(4,'fecha'),'17/12/2026');await Z.escribe(cel(4,'fecha'),'18/12/2026');await Z.pon('hasta','2026-12-22');eq(Z.E().tablas.faltas.map(r=>r.f),todas,'una fecha escrita por error no vuelve al mover el período');
 // Horario escrito de otra forma.
 for(const [j,rojo] of [['L-V 08:00-17:00 hrs, S 09:00-13:00',false],['Lunes a sábado de 8 a 17 h',false],['De 8:00 a.m. a 5:00 p.m.',false],['Lunes a viernes 8:00 a 17:00 h con comida de 14:00 a 15:00 h',false],['Turno mixto de 14:00 a 22:00 h',true],['18:00 a 17:00 h',true],['Nocturno',true]]){Z=contexto();await Z.abrir('w1','RH-RES-01');await Z.escribe('#frh-hoja td .va[data-c=jornada]:not([data-tabla])',j);eq(Z.rojos().some(t=>/El horario escrito en la hoja/.test(t)),rojo,'horario «'+j+'»');}
 // Volver a redactar no borra lo que no puede proponer.
 Z=contexto();await Z.abrir('w1','RH-RES-04');await Z.escribe('#frh-hoja .va[data-c=sinpermiso]','El residente confirmó que no autorizó.');await Z.escribe('#frh-hoja .va[data-c=hechos]','Relato propio.');await Z.marca('[data-falta="2026-12-15"]',false);await Z.clic('[data-a=redactar]');ok(Z.E().campos.sinpermiso==='El residente confirmó que no autorizó.'&&/4 ocasiones/.test(Z.E().campos.hechos),'sólo se redactan de nuevo los hechos');
 await Z.escribe('#frh-hoja .va[data-c=hechos]','Agredió al residente.');await Z.pon('fraccion','II');ok(!Z.q('[data-a=redactar]')||!Z.rojos().some(t=>/Cambiaste la causal/.test(t)),'sin texto que proponer no se ofrece borrarlo');await Z.clic('[data-a="dejar:hechos"]');ok(Z.E().campos.hechos==='Agredió al residente.'&&!Z.rojos().some(t=>/Cambiaste la causal/.test(t)),'y se puede confirmar que es correcto');
 // Ciudad con la fecha vacía un instante.
 Z=contexto();await Z.abrir('w1','RH-RES-04');await Z.escribe('#frh-hoja .va[data-c=lugarfecha]','Otra Ciudad, 22 de diciembre de 2026');await Z.pon('fecha','');await Z.pon('fecha','2026-12-21');eq(Z.E().campos.lugarfecha,'Otra Ciudad, 21 de diciembre de 2026','la ciudad se conserva aunque la fecha pase por vacía');
 // Otra falta sobre un acta ya guardada.
 Z=contexto();await Z.abrir('w1','RH-RES-02');await Z.imprime();await Z.marca('[data-falta="2026-12-18"]',false);await Z.marca('[data-falta="2026-12-15"]',true);ok(Z.rojos().some(t=>/ya está guardado como el acta de la falta del 18\/12\/2026.*se reemplaza por la del 15\/12\/2026/.test(t)),'cambiar la falta de un acta guardada se advierte');await Z.marca('[data-falta="2026-12-18"]',true);ok(!Z.rojos().some(t=>/ya está guardado como/.test(t)),'agregar otra a la misma acta, no');
 // Reintentos.
 Z=contexto();await Z.abrir('w1','RH-RES-06');Z.falla='actas.select';Z.perdida='actas.insert';await Z.imprime();Z.falla='';Object.assign(Z.DB.actas[0],{updated_at:'v2'});Z.DB.actas[0].detalle.campos.puesto='DE OTRA PERSONA';await Z.imprime();ok(Z.DB.actas.length===1&&Z.DB.actas[0].detalle.campos.puesto==='DE OTRA PERSONA'&&/Otra persona cambió este documento/.test(Z.avisos.at(-1)[0]),'el reintento no borra lo que otra persona corrigió');
 Z=contexto();await Z.abrir('w1','RH-RES-06');await Z.imprime();await Z.escribe('#frh-hoja td .va[data-c=puesto]','CAMBIO UNO');Z.falla='actas.select';Z.perdida='actas.update';await Z.imprime();await Z.escribe('#frh-hoja td .va[data-c=puesto]','CAMBIO DOS');Z.falla='actas.update';await Z.imprime();Z.falla='';await Z.imprime();eq([Z.DB.actas.length,Z.DB.actas[0].detalle.campos.puesto,Z.avisos.at(-1)[0]],[1,'CAMBIO DOS','Guardado en Actas.'],'tras dos cortes se guarda lo último sin acusar a nadie');
 Z=contexto({faltas:['2026-12-01','2026-12-09','2026-12-15','2026-12-18']});await Z.abrir('w1','RH-RES-04');await Z.escribe(cel(3,'fecha'),'16/12/2026');ok(!Z.av('ok').length&&Z.rojos().some(t=>/sólo 3 están en el calendario/.test(t)),'una fecha escrita en la hoja tampoco completa la causal');
 // Formato de la empresa con cortes.
 const titula=async(X,v)=>{tec(X,'#frh-hoja .tx[data-t=titulo]',v);await X.clic('[data-a=siempre]');};
 Z=contexto();await Z.abrir('w1','RH-RES-06');await Z.clic('[data-a=personalizar]');const cf=Z.sb.from;let caida=true;Z.sb.from=t=>{const b=cf(t);if(t==='config'&&caida){const m=b.maybeSingle;b.maybeSingle=()=>{m();return {then:(s,n)=>Promise.resolve({data:null,error:{message:'sin red'}}).then(s,n)};};}return b;};Z.perdida='config.insert';await titula(Z,'UNO');ok(/^No se pudo confirmar si se guardó el formato/.test(Z.avisos.at(-1)[0]),'sin respuesta no se dice que falló');
 caida=false;await titula(Z,'DOS');eq([Z.DB.config['formatos_rh_JIRE_RH-RES-06'].v,Z.DB.config['formatos_rh_JIRE_RH-RES-06'].ajustes.t.titulo],[2,'DOS'],'y el reintento guarda encima de lo propio');
 Z=contexto({papel});await Z.abrir('w1','RH-RES-05');await Z.clic('[data-a=personalizar]');await Z.escribe(cel(5,'concepto','finiquito'),'Vales de despensa');await Z.clic('[data-a=siempre]');ok(/renombraste en la tabla no se incluyen/.test(Z.preguntas.at(-1)),'un concepto renombrado no se promete como formato');
 // Lista atrasada.
 Z=contexto();await Z.abrir('w1','RH-RES-06');await Z.imprime();Z.closeModal();Object.assign(Z.DB.actas[0],{updated_at:'v5'});Z.DB.actas[0].detalle.campos.puesto='LO ÚLTIMO';Z.PLATINUM_FORMATOS_RH.corregir('a1');await espera(10);eq([Z.E().campos.puesto,Z.E().guardado.updated_at],['LO ÚLTIMO','v5'],'se abre lo último que tiene la base');
 // Borrador de separación cerrado y baja registrada después.
 Z=contexto({papel:null});await Z.abrir('w1','RH-RES-04',{fecha_baja:'2026-12-10',observacion:'Borrador.'});await Z.imprime();Z.closeModal();Object.assign(Z.WORKERS[0],{estatus:'BAJA',fecha_baja:'2026-12-12',motivo_baja:'DESPIDO JUSTIFICADO (ART. 47 LFT)',monto_finiquito:9000});Z.PLATINUM_FORMATOS_RH.corregir('a1');await espera(10);await Z.clic('[data-a=lista]');await Z.clic('[data-a=formato][data-k=RH-RES-05]');await espera(12);eq(Z.E().iso.terminacion,'2026-12-12','el recibo toma la baja registrada y no el borrador ya cerrado');
 // Totales con letra, base e ingreso corregidos en la hoja.
 for(const v of ['10,609.53 (DIEZ MIL SEISCIENTOS NUEVE PESOS 53/100 M.N.)','$10,609.53 M.N.']){Z=contexto({papel});await Z.abrir('w1','RH-RES-05');await Z.escribe('#frh-hoja .va[data-c=neto]',v);ok(!Z.rojos().some(t=>/El neto está escrito a mano/.test(t)),'el neto con letra se entiende');}
 Z=contexto({papel:pap2});await Z.abrir('w1','RH-RES-05');await Z.escribe('#frh-hoja .va[data-c=salario]','500');await Z.escribe('#frh-hoja td .va[data-c=ingreso]','11/03/2020');ok(Z.rojos().some(t=>/base salarial escrita en la hoja es \$500\.00, pero los importes se calcularon con \$400\.00/.test(t))&&Z.rojos().some(t=>/ingreso escrito en la hoja es 11\/03\/2020/.test(t)),'la base y el ingreso de la hoja deben ser los del cálculo');
 await Z.clic('[data-a="soltar:salario"]');eq(Z.E().campos.salario,'400.00','y se puede volver a los del cálculo');
 // Recibo guardado antes de pagar el aguinaldo.
 Z=contexto({papel});let pagado=0;Z.PLATINUM_PRESTACIONES_FUENTES={cargar:async()=>({aguinaldo_acreditado:pagado}),decision(){}};await Z.abrir('w1','RH-RES-05');await espera(12);await Z.imprime();Z.closeModal();const vuelve=async()=>{Z.PLATINUM_FORMATOS_RH.corregir('a1');await espera(14);};await vuelve();eq(Z.rojos(),[],'sin cambios no avisa');Z.closeModal();pagado=5120.55;await vuelve();ok(Z.rojos().some(t=>/se guardó con \$0\.00 de aguinaldo ya pagado y hoy constan \$5,120\.55/.test(t))&&!Z.E().sucio,'al reabrir el recibo se revisa el aguinaldo pagado');
 // Traslado: el control dice dónde están los demás.
 Z=contexto({otras:[previo('RH-RES-01','2026-12-02')]});await Z.abrir('w1','RH-RES-07');ok(Z.av('ambar').some(t=>/documentos guardados en otro centro \(RH-RES-01\)/.test(t)),'el control avisa de los documentos de otro centro');
 // Párrafo agregado largo.
 Z=contexto();await Z.abrir('w1','RH-RES-06');await Z.clic('[data-a=personalizar]');await Z.clic('[data-a=mas][data-k=parrafo]');tec(Z,`#frh-hoja .tx[data-t="${Z.E().aj.x[0].id}"]`,'Texto largo. '.repeat(700)+'FINAL');await Z.imprime();ok(/FINAL/.test(Z.ventanas.at(-1).html),'un párrafo largo no se corta');

 /* ---------- Hoja y Word ---------- */
 const hm=N.hoja({clave:'RH-RES-05',empresa:EMP,campos:{salario:'$ 350.00'},tablas:{},marcas:{}});ok(/\$<span[^>]*>350\.00</.test(hm)&&!/\$<span[^>]*>\s*\$/.test(hm),'el signo de pesos no se duplica');
 ok(!/fue escuchado/.test(N.hoja({clave:'RH-ACTA',empresa:EMP,campos:{},tablas:{},marcas:{}}))&&/NEGATIVA A FIRMAR/.test(N.hoja({clave:'RH-ACTA',empresa:EMP,campos:{},tablas:{},marcas:{}})),'el acta general no afirma que se escuchó al trabajador: deja el apartado para asentarlo');
 const pg=N.paginas([{clave:'RH-RES-04',empresa:EMP,campos:{trabajador:'PRUEBA "X"} FICTICIO'},tablas:{},marcas:{}}],'x');ok(/@page h0\{@bottom-right\{content:"RH-RES-04 · PRUEBA {1,4}X {1,4}FICTICIO · hoja " counter\(page\)/.test(pg),'cada hoja siguiente lleva clave, trabajador y número');


 /* ---------- Word y expediente ---------- */
 const doc={clave:'RH-RES-02',empresa:EMP,campos:{trabajador:'PRUEBA & <FICTICIO>',hechos:'Uno.\nDos.'},tablas:{},marcas:{'ca.lista':true}};
 const zip=await JSZip.loadAsync(Buffer.from(await (await N.word([doc,{...doc,clave:'RH-RES-06'}],{})).arrayBuffer())),xml=await zip.file('word/document.xml').async('string');
 ok(['[Content_Types].xml','_rels/.rels','word/styles.xml'].every(f=>zip.file(f))&&xml.includes('PRUEBA &amp; &lt;FICTICIO&gt;')&&xml.includes('CONSTANCIA DE ENTREGA DE BIENES'),'el .docx lleva los dos formatos y escapa el texto');
 ok((xml.match(/<w:p>/g)||[]).length===(xml.match(/<\/w:p>/g)||[]).length&&(xml.match(/<w:tbl>/g)||[]).length===(xml.match(/<\/w:tbl>/g)||[]).length,'XML equilibrado');
 const pw=await zip.file('word/footer1.xml').async('string');ok(/RH-RES-02 · PRUEBA &amp; &lt;FICTICIO&gt; · hoja /.test(pw)&&/ PAGE /.test(pw)&&(xml.match(/<w:footerReference/g)||[]).length===2&&(xml.match(/<w:pgNumType w:start="1"\/>/g)||[]).length===2,'el Word también lleva clave, trabajador y número en cada hoja');
 A.WORKERS&&await A.abrir('w1');await A.clic('[data-a=paquete]');ok(/ACTA ADMINISTRATIVA POR INASISTENCIAS/.test(A.ventanas.at(-1).html),'se imprime el expediente del trabajador');

 /* ---------- Integración ---------- */
 const fuentes={ACTAS:[['ACTA ADMINISTRATIVA'],['SUSPENSION'],['AVISO DE RESCISION'],['CEDULA DE FINIQUITO'],['ENTREGA DE BIENES']].map(([tipo])=>({trabajador_id:'w1',tipo}))},campos=Function('g','with(g){'+funcion(leer('frontend/modulos/11-expedientes-excel.js'),'expedienteCampos')+';return expedienteCampos;}')(new Proxy(fuentes,{has:(t,k)=>typeof k==='string'&&!(k in globalThis),get:(t,k)=>k in t?t[k]:typeof k==='string'&&/^[A-Z_]+$/.test(k)?[]:()=>''}))({id:'w1',docs:{}}).filter(Array.isArray);
 eq(['Actas administrativas','Otros documentos de Recursos Humanos'].map(k=>campos.find(f=>f[0]===k)?.[1]),[2,3],'la ficha de Excel cuenta aparte las actas y los demás documentos');
 const mods=JSON.parse(leer('frontend/modulos.json')).modules,pos=n=>mods.indexOf('frontend/modulos/'+n+'.js');ok(pos('107-formatos-rh')>pos('24-actas-nom035')&&pos('108-formatos-rh-captura')===pos('107-formatos-rh')+1,'módulos registrados en orden');
 const mig=fs.readdirSync('supabase/migrations').filter(f=>/_formatos_rh_tipos_documento\.sql$/.test(f));eq(mig.length,1,'migración de tipos');
 const sql=leer('supabase/migrations/'+mig[0]);ok([...new Set(Object.values(N.CATALOGO).map(c=>c.tipo).filter(Boolean))].concat(['AMONESTACION ESCRITA','LLAMADA DE ATENCION','SUSPENSION']).every(t=>sql.includes(`'${t}'`)),'la base acepta todos los tipos que guarda la captura');
 ok(/PLATINUM_FORMATOS_RH\?\.antesCerrar/.test(funcion(util,'closeModal'))&&/PLATINUM_FORMATOS_RH\?\.antesCerrar/.test(funcion(util,'closeModal2')),'cerrar la ventana respeta lo escrito');
 console.log(`PASS formatos RH: ${comprobaciones} comprobaciones (paquete completo, prellenado, captura, personalización, guardado con control de cambios, baja, Word y expediente).`);
})().catch(x=>{console.error(x);process.exit(1);});
