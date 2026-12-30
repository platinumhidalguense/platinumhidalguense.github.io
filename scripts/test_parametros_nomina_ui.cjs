// Parámetros de nómina, pantalla (29/12/2026): propuesta del cambio de año, vista previa, guardar, sólo lectura, bloqueos y
// respuestas atrasadas. El servidor es simulado; personas ficticias; sin red.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),{parseHTML}=require('linkedom');
let n=0;const J=x=>JSON.parse(JSON.stringify(x)),eq=(a,b,m)=>{assert.deepEqual(J(a),J(b),m);n++;},ok=(c,m)=>{assert(c,m);n++;};
const {document,window}=parseHTML('<html><body><div id="modals"></div></body></html>');
Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._v??(this.querySelector('option[selected]')||this.querySelector('option'))?.getAttribute('value')??'';},set(v){this._v=String(v);}});
const code=[];for(const p of JSON.parse(fs.readFileSync('frontend/modulos.json')).modules){const s=fs.readFileSync(p,'utf8');for(const k of acorn.parse(s,{ecmaVersion:'latest'}).body)if(k.type==='FunctionDeclaration'||k.type==='VariableDeclaration'&&k.declarations.some(d=>['PERIODOS','ISR_M','ISR_A','F_SEM','SEMANA1','normSem'].includes(d.id.name)))code.push(s.slice(k.start,k.end));}
const box={CFGEMP:{},ES_VIP:false,ES_ADMIN:false,DESC:[],WORKERS:[],OBRA:{id:'o1',nombre:'CENTRO UNO'},OBRAS:[],USER:{id:'u'},console,document,setTimeout,clearTimeout};box.window=box;vm.createContext(box);vm.runInContext(code.join('\n'),box);

let escritura=true,editor=true,espera=null,fallo=null,plan=null,rpcs=[],avisos=[],recargas=[],centroRecargado=0,lecturas=0;
const persona=(no,obra,x={})=>({id:'w'+no,no_trab:no,obra_id:obra,nombres:'PERSONA '+no,primer_apellido:'FICTICIA',segundo_apellido:'<b>',estatus:'ACTIVO',periodo_pago:'SEMANAL',sd:362,sdi:379.8521,sal_semanal:2400.26,...x});
const GENTE=[persona(1,'o1'),persona(2,'o1',{sal_semanal:3000}),persona(3,'o2'),persona(4,'o1',{periodo_pago:'QUINCENAL'})];
const par=(d,h,pago,dias,parte,x={})=>({semana:parte==='1'?40:41,numero_noi:null,desde:d,hasta:h,fecha_pago:pago,parametros:{dias_pago:dias,dias_laborables:6,subsidio:'NORMAL',prestamos:'COMPLETO',parte,...x}});
const centros=()=>[{obra_id:'o1',nombre:'CENTRO UNO',empresa_codigo:'PLATINUM',activos:3,semana_hoy:40,configurados:[],historial:[]},{obra_id:'o2',nombre:'CENTRO DOS',empresa_codigo:'PLATINUM',activos:1,semana_hoy:53,configurados:[],historial:[]},{obra_id:'o3',nombre:'SIN GENTE',empresa_codigo:'PLATINUM',activos:0,semana_hoy:40,configurados:[],historial:[]}];
let datos=centros(),conFaltas=null,DIFS=[],INTERNOS=[],alGuardar=null,errorDifs=null;
const previa=q=>({hoy:'2026-12-29',firma:'f1',centros:q.obras.map(o=>({obra_id:o,nombre:datos.find(c=>c.obra_id===o).nombre,activos:1,cambia:true,mueve:true,
 primera:{semana:40,desde:q.fecha,hasta:q.corte||'2027-01-03',dias:4,fecha_pago:'2026-12-30',parametros:q.primera,cambia:true,antes:{desde:'2026-12-28',hasta:'2027-01-03',dias:7,fecha_pago:'2027-01-01'}},segunda:{semana:41,desde:'2027-01-01',hasta:'2027-01-10',dias:10,fecha_pago:'2027-01-08',parametros:q.segunda,cambia:true,antes:{desde:'2027-01-04',hasta:'2027-01-10',dias:7,fecha_pago:'2027-01-08'}},
 imss:o==='o1'?[{caso_id:'c1',numero:1,dias_primera:4,dias_segunda:8,semana_id_primera:'s1',semana_id_segunda:'s2'}]:[],bloqueos:plan?.[o]||[],avisos:[{tipo:'PAGOS',texto:'Aviso <i>de prueba</i>'}]}))});
/* Días propios por persona: mismo contrato que el servidor. */
const contr=w=>GENTE.find(g=>g.id===w)?.contratista||'';
const mitad=(q,k)=>{const x=k==='primera'?[q.fecha,q.corte]:[P.repartir(q.fecha,q.corte).segunda.desde,'2027-01-10'];return {semana:k==='primera'?40:41,desde:x[0],hasta:x[1],fecha_pago:q[k].fecha_pago,parametros:{dias_pago:P.repartir(q.fecha,q.corte)[k].dias,dias_laborables:q[k].dias_laborables,subsidio:q[k].subsidio,prestamos:q[k].prestamos}};};
const suyas=(q,o)=>GENTE.filter(w=>w.obra_id===o&&q.personas.includes(w.id));
const previaPersonas=q=>({hoy:'2026-12-29',firma:'fp',centros:q.obras.map(o=>{const c=datos.find(c=>c.obra_id===o),xs=suyas(q,o);return {obra_id:o,nombre:c.nombre,cambia:true,mueve:true,propios:(c.personas||[]).some(x=>q.personas.includes(x.trabajador_id)),personas:xs.map(w=>({id:w.id,numero:w.no_trab,contratista:contr(w.id)})),
 ...(q.quitar?{primera:null,segunda:null}:Object.fromEntries(['primera','segunda'].map(k=>[k,{...mitad(q,k),dias:P.repartir(q.fecha,q.corte)[k].dias,cambia:true,antes:{desde:'2026-12-28',hasta:'2026-12-31',dias:4,fecha_pago:'2026-12-30'}}]))),imss:[],...(conFaltas?{faltas:conFaltas}:{}),bloqueos:plan?.[o]||[],avisos:DIFS.length?[{tipo:'DIFERENCIALES',texto:'Aviso del servidor sobre diferenciales'}]:[]};})});
const guardarPersonas=q=>{datos=datos.map(c=>{if(!q.obras.includes(c.obra_id))return c;const resto=(c.personas||[]).filter(x=>!q.personas.includes(x.trabajador_id));return {...c,personas:q.quitar?resto:[...resto,...suyas(q,c.obra_id).map(w=>({trabajador_id:w.id,numero:w.no_trab,nombre:w.nombres,contratista:contr(w.id),estatus:'ACTIVO',lunes:q.fecha,primera:mitad(q,'primera'),segunda:mitad(q,'segunda')}))]};});};
/* Diferenciales y control interno en memoria: se filtran como en la base y el upsert respeta la llave persona y semana. */
const tabla=t=>{assert(['diferenciales','sueldos_internos'].includes(t),t);const f=[],q={select:()=>q,in:(k,v)=>{f.push(x=>v.includes(x[k]));return q;},eq:(k,v)=>{f.push(x=>x[k]===v);return q;},
 upsert:(filas,o)=>{assert.deepEqual(J(o),{onConflict:'trabajador_id,semana'});q.van=J(filas);return q;},
 then:(r,m)=>Promise.resolve().then(()=>{if(!q.van)return {data:J((t==='diferenciales'?DIFS:INTERNOS).filter(x=>f.every(g=>g(x)))),error:null};if(errorDifs)return {data:null,error:{message:errorDifs}};
  for(const x of q.van){const i=DIFS.findIndex(d=>d.trabajador_id===x.trabajador_id&&d.semana===x.semana);if(i<0)DIFS.push(x);else DIFS[i]={...DIFS[i],...x};}return {data:null,error:null};}).then(r,m)};return q;};
Object.assign(box,{today:()=>'2026-12-29',$:id=>document.getElementById(id),esc:v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),money:v=>Number(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}),fmtD:f=>f?String(f).slice(0,10).split('-').reverse().join('/'):'',fullName:w=>[w.primer_apellido,w.segundo_apellido,w.nombres].join(' '),
 toast:(m,t)=>avisos.push([t||'',m]),textoError:e=>e.message,markWrite(){},puedeEditarTrabajador:()=>editor,closeModal(){},cargarValoresFiscales:async()=>true,
 modal:h=>{document.getElementById('modals').innerHTML='<div>'+h+'</div>';},fetchAllRows:async f=>f(),loadObraData:async()=>{centroRecargado++;},
 sb:{rpc:async(f,p)=>{assert.equal(f,'control_parametros_nomina');rpcs.push(J([p.p_accion,p.p_datos]));if(fallo&&(!fallo.solo||fallo.solo===p.p_accion))return {data:null,error:{message:fallo.solo?fallo.texto:fallo}};
   if(p.p_accion==='LEER')return {data:{hoy:'2026-12-29',escritura,centros:J(datos)},error:null};
   const r=p.p_datos.personas?previaPersonas(p.p_datos):previa(p.p_datos);if(p.p_accion==='PREVER'){if(espera)await espera;return {data:r,error:null};}
   alGuardar?.();if(p.p_datos.personas){guardarPersonas(p.p_datos);return {data:{guardados:r.centros.length,centros:r.centros.map(c=>({...c,personas:c.personas.length,quitar:!!p.p_datos.quitar,faltas:(p.p_datos.faltas||[])}))},error:null};}
   datos=datos.map(c=>p.p_datos.obras.includes(c.obra_id)?{...c,configurados:p.p_datos.restablecer?[]:[par('2026-12-28','2026-12-31','2026-12-30',4,'1'),par('2027-01-01','2027-01-10','2027-01-08',10,'2')],imss_pendientes:c.obra_id==='o1'?[40,41].map((s,i)=>({caso_id:'c1',numero:1,semana:s,dias:[4,8][i],movida:true})):[]}:c);return {data:{guardados:r.centros.length,centros:r.centros},error:null};},
  from:t=>{if(t!=='trabajadores')return tabla(t);lecturas++;const f=[];const q={select:()=>q,in:(k,v)=>{f.push(w=>v.includes(w[k]));return q;},eq:(k,v)=>{if(k!=='eliminado')f.push(w=>w[k]===v);return q;},then:(r,m)=>Promise.resolve({data:GENTE.filter(w=>f.every(g=>g(w))),error:null}).then(r,m)};return q;}},
 PLATINUM_PERIODOS:{cargar:async(o,a,forzar)=>{assert.equal(forzar,true);recargas.push(o);}}});
box.FISC();const v=(clave,valor)=>({clave,desde:'2027-01-01',hasta:'2027-01-31',valor,fuente:'DOF'});box.FISC.valores=[...box.FISC.base,v('SUBSIDIO_PCT',17.82),v('SUBSIDIO_TOPE',12699.39),v('SM_GENERAL',348.12)];
vm.runInContext(fs.readFileSync('frontend/modulos/114-parametros-nomina.js','utf8'),box);
const P=box.PLATINUM_PARAMETROS,q=s=>document.querySelector(s),texto=s=>(q(s)?.textContent||'').replace(/\s+/g,' '),turno=()=>new Promise(r=>setTimeout(r,5));
const pulsar=async s=>{const b=typeof s==='string'?q(s):s;assert(b,'botón '+s);b.dispatchEvent(new window.Event('click',{bubbles:true}));await turno();},r0=()=>q('#pn-root');
const cambiar=async(s,x)=>{const e=q(s);assert(e,'campo '+s);for(const k in x)Object.defineProperty(e,k,{configurable:true,writable:true,value:x[k]});r0().onchange({target:e});await turno();};
const conClic=()=>{if(r0()&&!r0()._ok){r0()._ok=true;r0().addEventListener('click',e=>r0().onclick?.(e));}};
const nativo=()=>{const e=document.createElement('div');let c=0;e.onclick=()=>c++;e.dispatchEvent(new window.Event('click'));return c>0;};
const abrir=async()=>{const p=P.abrir();if(!nativo())conClic();await p;await turno();};

(async()=>{
 /* ---------- Propuesta del cambio de año ---------- */
 await abrir();
 ok(/28\/12\/2026 al 31\/12\/2026 \(4 días, con valores de 2026\) y 01\/01\/2027 al 10\/01\/2027 \(10 días, con valores de 2027\)/.test(texto('[data-pn-anio]')),'explica las dos nóminas');ok(/CENTRO UNO, CENTRO DOS\./.test(texto('[data-pn-anio]')),'sólo centros con personal semanal');
 eq([q('#pn-dias').getAttribute('value'),texto('#pn-dias2')],['7','7'],'abre en la semana actual, normal');
 await pulsar('[data-pn="anio"]');eq(rpcs.at(-1),['PREVER',{obras:['o1','o2'],fecha:'2026-12-28',corte:'2026-12-31',primera:{fecha_pago:'2026-12-30',dias_laborables:6,subsidio:'NORMAL',prestamos:'COMPLETO'},segunda:{fecha_pago:'2027-01-08',dias_laborables:6,subsidio:'NORMAL',prestamos:'COMPLETO'}}],'los datos exactos que se envían');
 eq([q('#pn-dias').getAttribute('value'),texto('#pn-dias2')],['4','10']);
 const form=texto('#pn-form');ok(/15\.02% de la UMA: \$17\.61 por día, \$70\.44 por 4 días/.test(form),'subsidio de diciembre');ok(/17\.82% de la UMA: \$20\.89 por día, \$208\.93 por 10 días/.test(form),'subsidio de enero');ok(/\$348\.12/.test(form)&&/× 10 × 12 ÷ 365 falta capturar/.test(form),'dice qué falta de 2027');
 const pre=texto('#pn-previa');ok(/Para el pago del 08\/01\/2027 falta capturar: Tarifa mensual de ISR/.test(pre));ok(!/Para el pago del 30\/12\/2026/.test(pre));
 ok(/#1 \(4 y 8 días\)/.test(pre),'incapacidad repartida');ok(/1 persona tiene un neto capturado a mano/.test(pre));ok(/\$1,371\.58/.test(pre)&&/\$3,461\.77/.test(pre),'importes de 4 y de 10 días');ok(!/PERSONA 4/.test(pre),'los quincenales no entran');
 ok(/Días de pago 4, Periodicidad Semanal, fecha de pago 30\/12\/2026/.test(pre)&&/Generar corte anual/.test(pre),'qué capturar en NOI');
 ok(!q('#pn-previa i')&&!q('#pn-previa td b b')&&/Aviso <i>de prueba<\/i>/.test(pre),'los textos se escapan');

 /* ---------- Guardar ---------- */
 ok(q('#pn-guardar').hasAttribute('disabled')||q('#pn-guardar').disabled,'apagado sin confirmar');await pulsar('#pn-guardar');eq(rpcs.at(-1)[0],'PREVER','sin confirmar no guarda');
 await cambiar('#pn-ok',{checked:true});Object.defineProperty(q('#pn-ref'),'value',{configurable:true,writable:true,value:'abc'});await pulsar('#pn-guardar');eq(rpcs.at(-1)[0],'PREVER','el motivo es obligatorio');
 q('#pn-ref').value='Cambio de año';await cambiar('#pn-ok',{checked:true});ok(!q('#pn-guardar').disabled);recargas=[];await pulsar('#pn-guardar');await turno();
 {const g=rpcs.filter(x=>x[0]==='GUARDAR');eq(g.length,1);eq([g[0][1].firma,g[0][1].confirmado,g[0][1].referencia,g[0][1].corte,g[0][1].obras],['f1',true,'Cambio de año','2026-12-31',['o1','o2']]);}
 eq(recargas,['o1','o2'],'los calendarios se vuelven a leer');eq(centroRecargado,1,'y las retenciones del centro abierto');
 ok(/Guardado\. CENTRO UNO, CENTRO DOS/.test(texto('[data-pn-hecho]')));eq([...document.querySelectorAll('[data-pn="imss"]')].map(b=>[b.dataset.sem,b.textContent]),[['40','S40 · 4 días · recalcular'],['41','S41 · 8 días · recalcular']],'qué incapacidades hay que volver a aplicar');ok(/detienen la proyección/.test(texto('[data-pn-imss]')));
 ok(!q('[data-pn-anio]'),'ya no propone partir');eq(document.querySelectorAll('[data-pn="restablecer"]').length,2);

 /* ---------- Las dos nóminas van juntas ---------- */
 await pulsar('[data-pn="editar"]');await pulsar('[data-pn="despues"]');eq([q('#pn-fecha').getAttribute('value'),q('#pn-dias').getAttribute('value')],['2027-01-11','7'],'desde una semana partida se avanza a la que sigue de las dos');
 await pulsar('[data-pn="antes"]');eq([q('#pn-fecha').getAttribute('value'),q('#pn-dias').getAttribute('value')],['2026-12-28','4'],'y se vuelve al par');
 await cambiar('#pn-fecha',{value:'2027-01-04'});eq([q('#pn-fecha').getAttribute('value'),q('#pn-dias').getAttribute('value')],['2026-12-28','4'],'el lunes 4 de enero abre el par, no otra semana');

 /* ---------- Editar y volver a semanas normales ---------- */
 await pulsar('[data-pn="restablecer"]');eq(rpcs.at(-1),['PREVER',{obras:['o1'],fecha:'2026-12-28',restablecer:true}]);ok(/vuelven a ser semanas normales/.test(texto('#pn-previa')));eq(q('#pn-ref').getAttribute('value')||'','','el motivo se escribe');
 await pulsar('[data-pn="editar"]');eq(texto('#pn-previa'),'','editar borra la vista previa anterior');eq(q('#pn-dias').getAttribute('value'),'4');

 /* ---------- Cambios del formulario ---------- */
 await cambiar('#pn-dias',{value:'3'});eq([q('#pn-corte').getAttribute('value'),texto('#pn-dias2'),q('[data-pn-campo="fecha_pago"][data-k="primera"]').getAttribute('value')],['2026-12-30','11','2026-12-30'],'tres días y once');
 await cambiar('#pn-dias',{value:'14'});eq(q('#pn-corte').getAttribute('value'),'2026-12-30','catorce no se acepta');ok(/1 a 13 días/.test(avisos.at(-1)[1]));
 await cambiar('#pn-corte',{value:'2027-01-03'});eq([q('[data-pn-campo="fecha_pago"][data-k="primera"]').getAttribute('value'),q('[data-pn-campo="fecha_pago"][data-k="segunda"]').getAttribute('value')],['2027-01-01','2027-01-08'],'en domingo vuelve al pago de viernes');
 await cambiar('[data-pn-campo="subsidio"][data-k="primera"]',{value:'NO'});ok(/No se aplica/.test(texto('#pn-form')));
 await cambiar('#pn-fecha',{value:'2027-01-20'});eq(q('#pn-fecha').getAttribute('value'),'2027-01-18','cualquier fecha lleva al lunes de su semana');ok(!/No se aplica/.test(texto('#pn-form')),'otra semana empieza normal');
 await cambiar('#pn-fecha',{value:'2026-12-30'});eq(q('#pn-dias').getAttribute('value'),'4','una semana configurada muestra lo guardado');

 /* ---------- Bloqueos, respuestas atrasadas y errores ---------- */
 plan={o1:[{tipo:'CIERRE',texto:'La semana 40 ya está en autorizado.'}]};await pulsar('[data-pn="prever"]');ok(/ya está en autorizado/.test(texto('#pn-previa'))&&/No se puede guardar todavía/.test(texto('#pn-previa')));ok(!q('#pn-guardar'),'con un bloqueo no hay botón de guardar');plan=null;
 {let suelta;espera=new Promise(r=>suelta=r);await pulsar('[data-pn="prever"]');await cambiar('#pn-dias',{value:'5'});suelta();espera=null;await turno();await turno();eq(texto('#pn-previa'),'','una vista previa de otros datos no se muestra');}
 {const antes=rpcs.length;for(const c of document.querySelectorAll('[data-pn-centro]')){Object.defineProperty(c,'checked',{configurable:true,writable:true,value:false});r0().onchange({target:c});}await pulsar('[data-pn="prever"]');eq(rpcs.length,antes,'sin centros no consulta');ok(/al menos un centro/.test(avisos.at(-1)[1]));}
 // El servidor no reconoce la fecha: se dice y no se enseñan importes de otros días.
 {const antes=box.sb.rpc;box.sb.rpc=async(f,p)=>p.p_accion==='PREVER'?{data:{firma:'x',centros:p.p_datos.obras.map(o=>({obra_id:o,nombre:'CENTRO UNO',cambia:false,error:'Esos días pertenecen a otra nómina',bloqueos:[{tipo:'CALENDARIO',texto:'Esos días pertenecen a otra nómina'}],avisos:[]}))},error:null}:antes(f,p);
  await abrir();await pulsar('[data-pn="prever"]');ok(/pertenecen a otra nómina/.test(texto('#pn-previa'))&&!q('#pn-previa .stats')&&!q('#pn-guardar'));box.sb.rpc=antes;}
 // Se guardó pero la respuesta se perdió: se vuelve a leer y se confirma.
 {datos=centros();const antes=box.sb.rpc;box.sb.rpc=async(f,p)=>{const r=await antes(f,p);return p.p_accion==='GUARDAR'?{data:null,error:{message:'Failed to fetch'}}:r;};
  await abrir();await pulsar('[data-pn="anio"]');q('#pn-ref').value='Cambio de año';await cambiar('#pn-ok',{checked:true});recargas=[];await pulsar('#pn-guardar');await turno();
  ok(/Guardado\. CENTRO UNO, CENTRO DOS/.test(texto('[data-pn-hecho]')),'sí quedó guardado');eq(recargas,['o1','o2']);eq(avisos.at(-1),['ok','Los parámetros sí quedaron guardados.']);
  datos=centros();box.sb.rpc=async(f,p)=>p.p_accion==='GUARDAR'?{data:null,error:{message:'Failed to fetch'}}:antes(f,p);
  await abrir();await pulsar('[data-pn="anio"]');q('#pn-ref').value='Cambio de año';await cambiar('#pn-ok',{checked:true});await pulsar('#pn-guardar');await turno();
  ok(!q('[data-pn-hecho]')&&q('#pn-guardar')&&avisos.at(-1)[0]==='err','y si no se guardó, se dice y se puede reintentar');box.sb.rpc=antes;}
 // Al volver otro día, las incapacidades pendientes siguen a la vista.
 datos=centros();datos[0].imss_pendientes=[{caso_id:'c1',numero:1,semana:41,dias:8,movida:false}];await abrir();ok(/esos días se pagarían completos/.test(texto('[data-pn-imss]'))&&!/detienen/.test(texto('[data-pn-imss]')));eq([...document.querySelectorAll('[data-pn="imss"]')].map(b=>[b.dataset.caso,b.dataset.sem,b.textContent]),[['c1','41','S41 · 8 días']]);
 fallo='Could not find the function public.control_parametros_nomina';await abrir();ok(/No se pudieron leer los parámetros/.test(texto('#pn-estado'))&&q('[data-pn="reintentar"]'),'servidor sin actualizar: se dice y se puede reintentar');fallo=null;await pulsar('[data-pn="reintentar"]');ok(q('#pn-form'));

 /* ---------- Teclear una fecha: el campo no se reemplaza a media captura y se aplica al salir ---------- */
 datos=centros();await abrir();
 {const e=q('#pn-fecha'),b=q('[data-pn="prever"]'),poner=x=>Object.defineProperty(e,'value',{configurable:true,writable:true,value:x});
  for(const parte of ['0002-12-28','0020-12-28','2026-12-01','2027-01-18']){r0().onkeydown({target:e,key:'2'});poner(parte);r0().onchange({target:e});eq(texto('#pn-dias2'),'7');ok(q('#pn-fecha')===e,'el mismo campo');}
  eq(e.getAttribute('value'),'2026-12-28','nada cambia mientras se teclea');r0().onkeydown({target:e,key:'Enter'});await turno();
  eq([e.getAttribute('value'),e.value],['2027-01-18','2027-01-18'],'Enter la aplica');ok(q('#pn-fecha')===e&&q('[data-pn="prever"]')===b,'ni el campo ni el botón se sustituyen');}
 {const e=q('#pn-corte'),b=q('[data-pn="prever"]');r0().onkeydown({target:e,key:'1'});Object.defineProperty(e,'value',{configurable:true,writable:true,value:'2027-01-22'});r0().onchange({target:e});eq(q('#pn-dias').value,'7');
  e.dispatchEvent(new window.Event('focusout',{bubbles:true}));await turno();eq([q('#pn-dias').value,texto('#pn-dias2')],['5','9'],'salir del campo la aplica');ok(q('[data-pn="prever"]')===b);}

 // Escape cancela lo tecleado: ni se aplica ni avisa.
 {const e=q('#pn-corte'),antes=avisos.length,previo=e.value;r0().onkeydown({target:e,key:'3'});e.value='2027-01-31';r0().onkeydown({target:e,key:'Escape'});eq(e.value,previo);e.dispatchEvent(new window.Event('focusout',{bubbles:true}));await turno();eq([avisos.length,q('#pn-dias').value],[antes,'5']);}

 /* ---------- «Guardado» sólo habla de lo último ---------- */
 datos=centros();await abrir();await pulsar('[data-pn="anio"]');q('#pn-ref').value='Cambio de año';await cambiar('#pn-ok',{checked:true});
 {let durante;const antes=box.sb.rpc;box.sb.rpc=async(f,p)=>{if(p.p_accion==='GUARDAR')durante=[...document.querySelectorAll('#pn-form input,#pn-form select,#pn-form button:not([data-pn="valores"])')].every(e=>e.disabled||e.hasAttribute('disabled'));return antes(f,p);};await pulsar('#pn-guardar');await turno();box.sb.rpc=antes;ok(durante,'mientras guarda, el formulario no se puede cambiar');ok([...document.querySelectorAll('#pn-form input')].every(e=>!e.disabled&&!e.hasAttribute('disabled')),'y después vuelve');
  // Tampoco mientras se vuelve a leer lo guardado.
  datos=centros();await abrir();await pulsar('[data-pn="anio"]');await cambiar('#pn-ok',{checked:true});let suelta,leyendo;const esperar=new Promise(r=>suelta=r);box.sb.rpc=async(f,p)=>{if(p.p_accion==='LEER'){leyendo=true;await esperar;}return antes(f,p);};
  q('#pn-ref').value='Cambio de año';await pulsar('#pn-guardar');await turno();ok(leyendo&&q('#pn-corte').disabled,'sigue apagado durante la relectura');suelta();await turno();await turno();box.sb.rpc=antes;ok(!q('#pn-corte').disabled&&q('[data-pn-hecho]'));}
 ok(q('[data-pn-hecho]'));await cambiar('#pn-dias',{value:'5'});ok(!q('[data-pn-hecho]'),'al cambiar algo desaparece');

 /* ---------- Reglas, centros con otros parámetros y mitades de otro par ---------- */
 datos=centros();datos[1].configurados=[par('2026-12-28','2027-01-03','2027-01-01',7,'1',{dias_laborables:5,prestamos:'PROPORCIONAL'}),par('2027-01-04','2027-01-10','2027-01-08',7,'2',{subsidio:'NO'})];await abrir();
 ok(/5 días a la semana · préstamos en proporción/.test(texto('#pn-cuerpo'))&&/sin subsidio/.test(texto('#pn-cuerpo')),'lo configurado dice sus reglas');
 for(const c of document.querySelectorAll('[data-pn-centro]')){Object.defineProperty(c,'checked',{configurable:true,writable:true,value:c.dataset.pnCentro==='o2'});r0().onchange({target:c});}
 eq([q('[data-pn-campo="dias_laborables"][data-k="primera"]').value,q('[data-pn-campo="subsidio"][data-k="segunda"]').value],['5','NO'],'al elegir otro centro se muestra lo que tiene');ok(!q('[data-pn-distintos]'));
 await cambiar('#pn-dias',{value:'4'});ok(/CENTRO DOS hoy tiene 7 días con pago 01\/01\/2027, 5 días a la semana, préstamos en proporción/.test(texto('[data-pn-distintos]')),'con cambios propios avisa de lo que va a reemplazar');
 {const antes=box.sb.rpc;box.sb.rpc=async(f,p)=>{const r=await antes(f,p);if(p.p_accion==='PREVER')for(const c of r.data.centros)c.primera.antes.parametros={dias_laborables:5,subsidio:'NORMAL',prestamos:'PROPORCIONAL'};return r;};
  await cambiar('[data-pn-campo="prestamos"][data-k="primera"]',{value:'COMPLETO'});await pulsar('[data-pn="prever"]');eq([...document.querySelectorAll('[data-pn-regla]')].map(x=>x.textContent),['Cambia: préstamos en proporción → préstamos completos','Cambia: con subsidio → sin subsidio'],'la vista previa dice qué reglas cambian');box.sb.rpc=antes;}
 datos=centros();datos[0].configurados=[par('2026-12-28','2027-01-03','2026-12-31',7,'1',{subsidio:'NO'})];await abrir();await cambiar('#pn-fecha',{value:'2026-12-21'});
 eq([q('[data-pn-campo="fecha_pago"][data-k="segunda"]').value,q('[data-pn-campo="subsidio"][data-k="segunda"]').value],['2026-12-31','NO'],'desde la semana anterior, la segunda conserva lo guardado');

 /* ---------- Días propios: por contratista o uno por uno ---------- */
 {const partido=()=>[par('2026-12-28','2026-12-31','2026-12-30',4,'1'),par('2027-01-01','2027-01-10','2027-01-08',10,'2')],antesGente=GENTE.splice(0);
  GENTE.push(...[[1,'UNO'],[2,'UNO'],[5,'DOS'],[6,'DOS'],[7,'DOS']].map(([no,c])=>persona(no,'o1',{contratista:c})),persona(3,'o2',{contratista:'UNO'}),persona(4,'o1',{periodo_pago:'QUINCENAL',contratista:'UNO'}));
  datos=centros();datos[0]={...datos[0],activos:5,configurados:partido(),contratistas:[{nombre:'DOS',activos:3},{nombre:'UNO',activos:2}],personas:[]};
  const marcar=async(s,v)=>{const e=q(s);assert(e,'casilla '+s);Object.defineProperty(e,'checked',{configurable:true,writable:true,value:v});r0().onchange({target:e});await turno();};
  const radio=async v=>{const e=q('[data-pn-alcance="'+v+'"]');r0().onchange({target:e});await turno();await turno();};
  await abrir();eq([q('#pn-dias').getAttribute('value'),!!q('[data-pn-contratistas]')],['4',false],'abre en lo que tiene el centro, para todos');
  await radio('ALGUNAS');
  eq([q('#pn-dias').getAttribute('value'),texto('#pn-dias2'),...['primera','segunda'].map(k=>q('[data-pn-campo="fecha_pago"][data-k="'+k+'"]').getAttribute('value'))],['7','7','2026-12-30','2027-01-08'],'propone la semana completa con los pagos del centro');
  ok(/semana completa/.test(texto('[data-pn-propuesta]')));eq([...document.querySelectorAll('[data-pn-contratista]')].map(x=>[x.dataset.pnContratista,x.parentNode.textContent.replace(/\s+/g,' ').trim()]),[['DOS','DOS (3)'],['UNO','UNO (2)']],'los contratistas del centro y cuántos semanales tienen');
  eq(document.querySelectorAll('[data-pn-persona]').length,5,'sin los quincenales');
  const antes=rpcs.length;await pulsar('[data-pn="prever"]');eq(rpcs.length,antes,'sin elegir a nadie no consulta');ok(/un contratista o una persona/.test(avisos.at(-1)[1]));
  await marcar('[data-pn-contratista="UNO"]',true);eq(texto('[data-pn-elegidos]'),'2 personas elegidas');
  await marcar('[data-pn-persona="w5"]',true);eq([texto('[data-pn-elegidos]'),q('[data-pn-contratista="DOS"]').parentNode.textContent.includes('(1 de 3)')],['3 personas elegidas',true],'un contratista y además una persona suelta');
  {const b=q('#pn-buscar');b.value='persona 6';r0().oninput({target:b});eq([...document.querySelectorAll('[data-pn-persona]')].map(x=>x.dataset.pnPersona),['w6'],'busca por nombre');b.value='';r0().oninput({target:b});eq(document.querySelectorAll('[data-pn-persona]').length,5);}
  await pulsar('[data-pn="prever"]');
  eq(rpcs.at(-1),['PREVER',{obras:['o1'],fecha:'2026-12-28',personas:['w1','w2','w5'],filtro:'UNO (2), DOS (1 de 3)',corte:'2027-01-03',primera:{fecha_pago:'2026-12-30',dias_laborables:6,subsidio:'NORMAL',prestamos:'COMPLETO'},segunda:{fecha_pago:'2027-01-08',dias_laborables:6,subsidio:'NORMAL',prestamos:'COMPLETO'}}],'lo que se envía');
  ok(/3 personas: UNO \(2\), DOS \(1\)/.test(texto('#pn-previa')),texto('#pn-previa').slice(0,400));ok(/3Personas elegidas/.test(texto('#pn-previa .stats').replace(/\s/g,'').replace('Personaselegidas','Personas elegidas')),'calcula sólo a los elegidos');
  ok(/Días de pago 7/.test(texto('#pn-previa'))&&/elige los dos archivos a la vez/.test(texto('[data-pn-noi-aparte]')),'qué hacer en NOI');ok(!/NOI_CONCILIA/.test(texto('#pn-previa')));
  await marcar('[data-pn-persona="w5"]',false);eq(texto('#pn-previa'),'','cambiar la selección borra la vista previa');await marcar('[data-pn-persona="w5"]',true);await pulsar('[data-pn="prever"]');
  q('#pn-ref').value='Se les paga la semana completa';await cambiar('#pn-ok',{checked:true});eq(q('#pn-guardar').textContent,'Guardar para 3 personas');recargas=[];await pulsar('#pn-guardar');await turno();await turno();
  eq([rpcs.filter(x=>x[0]==='GUARDAR').at(-1)[1].personas,recargas],[['w1','w2','w5'],['o1']]);ok(/Guardado\. 3 personas de CENTRO UNO/.test(texto('[data-pn-hecho]')),texto('[data-pn-hecho]'));
  const fila=texto('[data-pn-propios]');ok(/CENTRO UNO3 personas: UNO \(2\), DOS \(1 de 3\)/.test(fila)&&/2 de DOS/.test(fila),'dice quiénes son y cuántos del contratista siguen al centro: '+fila);ok(/7 días · se paga 30\/12\/2026/.test(fila));
  eq([q('#pn-dias').getAttribute('value'),!!q('[data-pn-contratistas]')],['4',false],'el centro conserva sus cuatro días');
  // Dos reglas distintas en la misma nómina.
  await radio('ALGUNAS');await marcar('[data-pn-persona="w6"]',true);await cambiar('#pn-dias',{value:'5'});await cambiar('[data-pn-campo="subsidio"][data-k="primera"]',{value:'NO'});await pulsar('[data-pn="prever"]');q('#pn-ref').value='Otro acuerdo';await cambiar('#pn-ok',{checked:true});await pulsar('#pn-guardar');await turno();await turno();
  eq(document.querySelectorAll('[data-pn="editar-grupo"]').length,2,'dos grupos con lo suyo');ok(/5 días · se paga .*sin subsidio/.test(texto('[data-pn-propios]')),texto('[data-pn-propios]'));
  // «Todo el centro» no toca a quien tiene lo suyo y así lo calcula.
  await pulsar('[data-pn="prever"]');eq([rpcs.at(-1)[1].personas,q('#pn-previa .stats .n').textContent],[undefined,'1'],'en el cálculo del centro sólo queda quien lo sigue');
  // Editar y quitar un grupo.
  await pulsar(document.querySelectorAll('[data-pn="editar-grupo"]')[0]);await turno();eq([texto('[data-pn-elegidos]'),q('#pn-dias').getAttribute('value')],['3 personas elegidas','7']);
  const orden=()=>[...document.querySelectorAll('[data-pn-persona]')].map(x=>x.dataset.pnPersona);
  // Quitarle la palomita a una no la regresa al centro: se dice y se puede regresar sólo a ésa.
  {const antes=orden(),nodo=q('[data-pn-persona="w5"]');await marcar('[data-pn-persona="w5"]',false);eq([orden(),q('[data-pn-persona="w5"]')===nodo,texto('[data-pn-elegidos]')],[antes,true,'2 personas elegidas'],'marcar no reordena ni sustituye la lista');
   ok(/#5 .*conserva sus días propios/.test(texto('[data-pn-fuera]')),texto('[data-pn-fuera]'));await pulsar('[data-pn="regresar"]');await turno();eq(rpcs.at(-1),['PREVER',{obras:['o1'],fecha:'2026-12-28',personas:['w5'],filtro:'DOS (1 de 3)',quitar:true}]);eq(q('#pn-guardar').textContent,'Que sigan al centro');}
  // En «Que sigan al centro» se puede dejar fuera a alguno y sigue siendo quitar.
  await pulsar(document.querySelectorAll('[data-pn="quitar-grupo"]')[0]);await turno();await turno();eq(orden().sort(),['w1','w2','w5'],'sólo la gente del grupo');await marcar('[data-pn-persona="w5"]',false);await pulsar('[data-pn="prever"]');
  eq([rpcs.at(-1)[1].personas,rpcs.at(-1)[1].quitar,q('#pn-guardar').textContent],[['w1','w2'],true,'Que sigan al centro']);await pulsar('[data-pn="ninguno"]');{const antes=rpcs.length;await pulsar('[data-pn="prever"]');eq(rpcs.length,antes,'sin nadie no se pide');}
  // La fecha de pago no se mueve al viernes al volver a siete días.
  await radio('TODO');await radio('ALGUNAS');await cambiar('#pn-dias',{value:'5'});await cambiar('#pn-dias',{value:'7'});await marcar('[data-pn-persona="w7"]',true);await pulsar('[data-pn="prever"]');eq([rpcs.at(-1)[1].corte,rpcs.at(-1)[1].primera.fecha_pago,rpcs.at(-1)[1].segunda.fecha_pago],['2027-01-03','2026-12-30','2027-01-08'],'sigue el pago del 30/12');
  await cambiar('[data-pn-campo="fecha_pago"][data-k="primera"]',{value:'2026-12-29'});await cambiar('#pn-dias',{value:'1'});await cambiar('#pn-dias',{value:'7'});await pulsar('[data-pn="prever"]');eq(rpcs.at(-1)[1].primera.fecha_pago,'2026-12-29','la que se escribió vuelve con los días');
  // Si se corta la red al guardar a alguien nuevo, no se dice que quedó; la lista vuelve a leerse y se puede reintentar.
  q('#pn-ref').value='Se corta la red';await cambiar('#pn-ok',{checked:true});avisos=[];fallo={solo:'GUARDAR',texto:'Failed to fetch'};const leidos=centroRecargado;await pulsar('#pn-guardar');for(let i=0;i<6;i++)await turno();fallo=null;eq(centroRecargado,leidos+1,'con error también se releen los descuentos: pudo guardarse');
  ok(!avisos.some(a=>/sí quedaron/.test(a[1]))&&avisos.some(a=>a[0]==='err'),JSON.stringify(avisos));ok(!q('[data-pn-hecho]'));eq([orden().length,q('[data-pn-persona="w7"]').hasAttribute('checked')],[5,true],'la lista vuelve con lo elegido');
  await pulsar('[data-pn="prever"]');ok(q('#pn-guardar'),'se puede reintentar');
  // Se perdió sólo la respuesta: sí quedó y lo dice con la cuenta correcta.
  q('#pn-ref').value='Se pierde la respuesta';await cambiar('#pn-ok',{checked:true});avisos=[];fallo={solo:'GUARDAR',texto:'Failed to fetch'};guardarPersonas({...rpcs.at(-1)[1]});await pulsar('#pn-guardar');for(let i=0;i<6;i++)await turno();fallo=null;
  ok(avisos.some(a=>/sí quedaron guardados/.test(a[1])),JSON.stringify(avisos));ok(/1 persona de CENTRO UNO/.test(texto('[data-pn-hecho]')),texto('[data-pn-hecho]'));datos[0].personas=datos[0].personas.filter(x=>x.trabajador_id!=='w7');await abrir();
  // Un grupo que ya sólo tiene bajas se ve mientras sus nóminas sigan vigentes.
  {const guarda=J(datos[0].personas);datos[0].personas.push({...guarda[0],trabajador_id:'w99',numero:99,estatus:'BAJA',lunes:'2026-12-21'});await abrir();ok(/1 persona dada de baja/.test(texto('[data-pn-propios]')),texto('[data-pn-propios]'));datos[0].personas=guarda;await abrir();}
  await pulsar(document.querySelectorAll('[data-pn="quitar-grupo"]')[0]);await turno();await turno();eq(rpcs.at(-1),['PREVER',{obras:['o1'],fecha:'2026-12-28',personas:['w1','w2','w5'],filtro:'UNO (2), DOS (1 de 3)',quitar:true}]);ok(/vuelven a llevar lo mismo que su centro/.test(texto('#pn-previa')));
  q('#pn-ref').value='Siguen al centro';await cambiar('#pn-ok',{checked:true});await pulsar('#pn-guardar');await turno();await turno();eq(document.querySelectorAll('[data-pn="editar-grupo"]').length,1);ok(/vuelven a llevar lo mismo que su centro/.test(texto('[data-pn-hecho]')));
  // Un bloqueo del servidor detiene también a los grupos.
  plan={o1:[{tipo:'CIERRE',texto:'La semana 40 ya está en autorizado.'}]};await radio('ALGUNAS');await marcar('[data-pn-contratista="UNO"]',true);await pulsar('[data-pn="prever"]');ok(!q('#pn-guardar')&&/ya está en autorizado/.test(texto('#pn-previa')));plan=null;
  // Faltas ya capturadas: se enseña el antes y el después y se mandan los importes nuevos junto con los días.
  {const F=[{trabajador_id:'w1',numero:1,antes:[{semana:40,monto:1371.58},{semana:41,monto:756.46}],eventos:[],primera:['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-02','2027-01-03'],segunda:[]},{trabajador_id:'wBaja',numero:77,antes:[{semana:41,monto:380}],eventos:[],primera:[],segunda:['2027-01-05']}];
   GENTE.push(persona(77,'o1',{id:'wBaja',estatus:'BAJA'}));conFaltas=F;await abrir();await radio('ALGUNAS');await marcar('[data-pn-contratista="UNO"]',true);await pulsar('[data-pn="prever"]');await turno();
   ok(/las faltas de 2 personas que se vuelven a calcular/.test(texto('[data-pn-faltas]')),texto('#pn-previa'));ok(/28\/12, 29\/12, 30\/12, 31\/12, 02\/01, 03\/01S40: \$1,371\.58S41: \$756\.46S40: 6 faltas, \$2,400\.26/.test(texto('[data-pn-faltas]')),texto('[data-pn-faltas]'));ok(/#77 .*S41: 1 falta, \$/.test(texto('[data-pn-faltas]')),'también quien ya es baja');ok(!q('[data-pn-faltas] b b'));
   q('#pn-ref').value='Semana completa';await cambiar('#pn-ok',{checked:true});await pulsar('#pn-guardar');for(let i=0;i<4;i++)await turno();const g=rpcs.filter(x=>x[0]==='GUARDAR').at(-1)[1];
   eq(g.faltas.map(x=>[x.trabajador_id,x.primera,x.segunda===null]),[['w1',2400.26,true],['wBaja',null,false]],'importes por persona y por nómina');ok(g.faltas[1].segunda>0);ok(/Las faltas de 2 personas ya tienen su importe nuevo/.test(texto('[data-pn-hecho]')),texto('[data-pn-hecho]'));
   // Si no se puede calcular el de alguien, se dice de quién y no deja guardar.
   conFaltas=[{...F[0],trabajador_id:'noexiste',numero:88}];await abrir();await radio('ALGUNAS');await marcar('[data-pn-contratista="UNO"]',true);await pulsar('[data-pn="prever"]');await turno();ok(!q('#pn-guardar')&&/No se pudo leer la ficha de #88/.test(texto('#pn-previa')),texto('#pn-previa'));conFaltas=null;GENTE.pop();}
  // Diferenciales ya guardados: los del control interno se recalculan con los días nuevos; lo puesto a mano se conserva.
  {const neto=box.nominaSemanal(GENTE[0],{fecha:'2026-12-30'}).neto,dif=(real,dias)=>dias===7?box.redondearCentavos(real-neto):box.redondearCentavos(real*4/7-box.nominaSemanal(GENTE[0],{dias:4,parametros:{dias_pago:4,dias_laborables:6,subsidio:'NORMAL',prestamos:'COMPLETO'},fecha:'2026-12-30'}).neto);
   const D=(t,monto)=>({id:'d'+t,obra_id:'o1',trabajador_id:t,semana:40,monto,activo:true}),[u,v2]=['w1','w2'];INTERNOS=[u,v2].map(t=>({trabajador_id:t,obra_id:'o1',sueldo_imss:neto,sueldo_real:3200}));
   const antesNet=GENTE.map(w=>w.sal_semanal);for(const w of GENTE)w.sal_semanal=neto;const c4=dif(3200,4),c7=dif(3200,7);ok(c4>0&&c7>c4);
   const elige=async()=>{await abrir();await radio('ALGUNAS');await marcar('[data-pn-contratista="UNO"]',true);await pulsar('[data-pn="prever"]');await turno();},guarda=async()=>{q('#pn-ref').value='Semana completa';await cambiar('#pn-ok',{checked:true});await pulsar('#pn-guardar');for(let i=0;i<6;i++)await turno();};
   DIFS=[D(u,c4),D(v2,c4)];const con4=c=>{c.primera.antes.parametros={dias_pago:4,dias_laborables:6,subsidio:'NORMAL',prestamos:'COMPLETO'};return c;},rpc0=box.sb.rpc;box.sb.rpc=async(f,p)=>{const r=await rpc0(f,p);for(const c of r.data?.centros||[])if(c.primera?.antes){con4(c);c.primera.parametros={dias_pago:7,...c.primera.parametros};c.segunda.antes={desde:'2027-01-01',hasta:'2027-01-10',dias:10,fecha_pago:'2027-01-08',parametros:{dias_pago:10,dias_laborables:6,subsidio:'NORMAL',prestamos:'COMPLETO'}};c.segunda.parametros=null;}return r;};
   box.ES_VIP=false;await elige();ok(/Aviso del servidor sobre diferenciales/.test(texto('#pn-previa'))&&!q('[data-pn-difs]'),'sin control interno sólo queda el aviso');await guarda();eq(DIFS.map(d=>d.monto),[c4,c4],'y no se mueve nada');
   box.ES_VIP=true;box.USER.email='prueba@ficticio.test';DIFS=[D(u,c4),D(v2,777)];await elige();
   ok(q('[data-pn-difs]')&&texto('#pn-previa').includes('de $'+box.money(c4)+' a $'+box.money(c7)),texto('#pn-previa'));ok(/#2 \(\$777\.00\)/.test(texto('[data-pn-difs-mano]')),texto('[data-pn-difs-mano]'));ok(!/Aviso del servidor/.test(texto('#pn-previa')));
   await guarda();eq(DIFS.map(d=>[d.trabajador_id,d.monto]),[[u,c7],[v2,777]],'el diferencial se mueve con los días y lo puesto a mano no');ok(/1 diferencial se volvió a calcular/.test(texto('[data-pn-hecho]')),texto('[data-pn-hecho]'));
   // Alguien lo cambió entre la revisión y el guardado, o la base lo rechaza: no se pisa y se dice.
   DIFS=[D(u,c4)];await elige();alGuardar=()=>{DIFS[0].monto=650;};await guarda();alGuardar=null;eq(DIFS[0].monto,650);ok(/#1.*alguien los cambió/.test(texto('[data-pn-difs-faltan]')),texto('[data-pn-hecho]'));
   DIFS=[D(u,c4)];await elige();errorDifs='S40 está autorizada';avisos=[];await guarda();errorDifs=null;ok(/S40 está autorizada/.test(texto('[data-pn-difs-faltan]'))&&avisos.some(a=>a[0]==='err'&&/faltó volver a calcular 1 diferencial/.test(a[1])),JSON.stringify(avisos));
   // Se perdió la respuesta de GUARDAR: los días sí quedaron, y el diferencial también se mueve y se dice.
   const enviado=async()=>{q('#pn-ref').value='Se pierde la respuesta';await cambiar('#pn-ok',{checked:true});avisos=[];fallo={solo:'GUARDAR',texto:'Failed to fetch'};guardarPersonas({...rpcs.at(-1)[1]});};
   DIFS=[D(u,c4),D(v2,777)];await elige();await enviado();{const n=centroRecargado;await pulsar('#pn-guardar');for(let i=0;i<9;i++)await turno();fallo=null;eq([DIFS.map(d=>d.monto),centroRecargado],[[c7,777],n+2],'recalcula y vuelve a leer');}
   ok(avisos.some(a=>/sí quedaron guardados/.test(a[1]))&&/1 diferencial se volvió a calcular/.test(texto('[data-pn-hecho]')),texto('[data-pn-hecho]'));
   DIFS=[D(u,c4)];await elige();await enviado();errorDifs='S40 está autorizada';await pulsar('#pn-guardar');for(let i=0;i<9;i++)await turno();fallo=errorDifs=null;ok(/S40 está autorizada/.test(texto('[data-pn-difs-faltan]'))&&/faltó volver a calcular/.test(avisos.at(-1)[1]),JSON.stringify(avisos));
   // Si de verdad no se guardó, el diferencial tampoco se toca.
   DIFS=[D(u,c4)];await elige();q('#pn-ref').value='No se guardó';await cambiar('#pn-ok',{checked:true});datos[0].personas=[];fallo={solo:'GUARDAR',texto:'Failed to fetch'};await pulsar('#pn-guardar');for(let i=0;i<9;i++)await turno();fallo=null;eq(DIFS[0].monto,c4);
   // Se cerró la ventana mientras guardaba y la base rechazó el diferencial: se avisa igual.
   DIFS=[D(u,c4)];await elige();errorDifs='S40 está autorizada';avisos=[];alGuardar=()=>{document.getElementById('modals').innerHTML='';};await guarda();alGuardar=errorDifs=null;ok(avisos.some(a=>/faltó volver a calcular 1 diferencial/.test(a[1])),JSON.stringify(avisos));
   // Dos clics seguidos en «Ver cómo queda» y la primera lectura llega al final: las faltas salen en la vista y se envían.
   DIFS=[D(u,c4)];conFaltas=[{trabajador_id:'w1',numero:1,antes:[{semana:40,monto:300}],eventos:[],primera:['2026-12-28'],segunda:[]}];await abrir();await radio('ALGUNAS');await marcar('[data-pn-contratista="UNO"]',true);
   {const from=box.sb.from;let lenta=true;box.sb.from=t=>{const x=from(t);if(t!=='diferenciales'||!lenta)return x;lenta=false;const si=x.then.bind(x);x.then=(r,m)=>new Promise(ok=>setTimeout(ok,40)).then(()=>new Promise((a,b)=>si(a,b))).then(r,m);return x;};
    await pulsar('[data-pn="prever"]');await pulsar('[data-pn="prever"]');await new Promise(r=>setTimeout(r,80));box.sb.from=from;ok(q('[data-pn-faltas]')&&q('[data-pn-difs]'),texto('#pn-previa'));await guarda();ok(rpcs.filter(x=>x[0]==='GUARDAR').at(-1)[1].faltas?.[0].primera>0,'con sus importes');conFaltas=null;}
   box.ES_VIP=false;DIFS=[];INTERNOS=[];box.sb.rpc=rpc0;GENTE.forEach((w,i)=>{w.sal_semanal=antesNet[i];});}
  GENTE.splice(0,GENTE.length,...antesGente);}

 /* ---------- Cuenta de consulta ---------- */
 escritura=false;await abrir();ok(!q('[data-pn="prever"]')&&!q('[data-pn="restablecer"]')&&!q('[data-pn="anio"]'),'sin acciones');ok([...document.querySelectorAll('#pn-form input,#pn-form select')].every(e=>e.hasAttribute('disabled')),'campos apagados');escritura=true;
 editor=false;await abrir();ok(!q('[data-pn="prever"]'));editor=true;
 console.log('PASS parámetros de nómina, pantalla: '+n+' comprobaciones');
})().catch(e=>{console.error(e);process.exit(1);});
