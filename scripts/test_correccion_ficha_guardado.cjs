/* Altas, fichas, reingresos, pausas, contratistas y permisos cuando la respuesta del servidor se pierde o alguien más guardó antes:
   nunca se duplica, no se culpa a otra persona de un cambio propio y lo ajeno no se pisa. Código real, base simulada y datos ficticios. */
'use strict';
const assert=require('node:assert/strict'),{pagina,modulo,partes,espera}=require('./soporte_interfaz.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a??null)),b,m);n++;},ok=(v,m)=>{assert(v,m);n++;};
/* Tabla con versión por fila. perder = números de petición que sí se ejecutan pero sin respuesta; fuera = que ni llegan. */
function base(filas,{llave='id',unica=null}={}){
 const b={filas,registro:[],perder:[],fuera:[],reloj:1,entre:null};let k=0;
 b.from=tabla=>{const o={op:'select',f:[]},q={insert(d){o.op='insert';o.d=d;return q;},update(d){o.op='update';o.d=d;return q;},select:()=>q,order:()=>q,limit:()=>q,eq(c,v){o.f.push([c,v]);return q;},maybeSingle(){o.una=true;return q;},single(){o.una=true;return q;},
  then:(si,no)=>Promise.resolve().then(async()=>{
   const i=++k,corte={data:null,error:{message:'TypeError: Failed to fetch',code:''}};b.registro.push([o.op,tabla,o.d]);if(b.fuera.includes(i))return corte;
   const van=b.filas.filter(x=>o.f.every(([c,v])=>x[c]===v));let r;
   if(o.op==='insert'){if(b.filas.some(x=>x[llave]===o.d[llave]||unica&&unica(x,o.d)))r={data:null,error:{code:'23505',message:'duplicate key value violates unique constraint'}};else{const x={...o.d,updated_at:'v'+b.reloj++};b.filas.push(x);r={data:[{...x}],error:null};}}
   else if(o.op==='update'){for(const x of van)Object.assign(x,structuredClone(o.d),{updated_at:'v'+b.reloj++});r={data:van.map(x=>({...x})),error:null};}
   else r={data:o.una?van[0]?{...van[0]}:null:van.map(x=>({...x})),error:null};
   await b.entre?.(o,i);return b.perder.includes(i)?corte:r;
  }).then(si,no)};return q;};
 b.pedir=()=>{k=0;b.registro=[];b.perder=[];b.fuera=[];return b;};return b;
}
const nombre=w=>[w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' ');
function mundo(sb,html=''){
 const p=pagina(html,{fullName:nombre});p.crypto=require('node:crypto').webcrypto;
 p.usar(modulo('00')+partes('07',['_uuid'])+partes('29',['exigeEdicion','unaVez','motivoNoGuardado','guardarCaptura','doPendiente']));
 p.avisos=[];p.usar("function toast(m,c,a){__avisos.push([c||'',String(m),a?.texto||'']);} function markWrite(){} function refreshCounts(){} function puedeEditarTrabajador(){return true;} async function loadObraData(){} function navObservarModal(){}".replaceAll('__avisos','avisos'));
 p.fijar({sb,USER:{id:'u',email:'captura@prueba.local'},OBRA:{id:'A',nombre:'CENTRO A',empresa_codigo:'JIRE'},OBRAS:[{id:'A',nombre:'CENTRO A'}],WORKERS:[]});
 p.$=id=>p.document.getElementById(id);p.fullName=nombre;return p;
}
(async()=>{
 const persona={obra_id:'A',no_trab:151,primer_apellido:'EJEMPLO',segundo_apellido:'UNO',nombres:'PERSONA',curp:null,sd:362,telefono:'7710000001'};
 // 1. Alta: la respuesta se pierde y ni siquiera se puede releer. Repetir, incluso con otro número o teléfono, deja una sola ficha.
 {const b=base([]),p=mundo(b,'<div id="worker-form-body"></div>');p.usar(partes('05',['guardarRegistroTrabajador']));p.$('worker-form-body')._wfOp=p.nuevaOperacion();
  b.perder=[1];let r=await p.guardarRegistroTrabajador({...persona},null);eq([r.error,r.repetido,b.filas.length],[null,true,1],'respuesta perdida: reconoce el alta');
  b.filas.length=0;p.$('worker-form-body')._wfOp=p.nuevaOperacion();b.pedir().perder=[1];b.fuera=[2];r=await p.guardarRegistroTrabajador({...persona},null);
  ok(/no sabemos si el alta quedó guardad/.test(r.error?.message),'sin poder releer no afirma nada: '+r.error?.message);
  b.pedir();r=await p.guardarRegistroTrabajador({...persona,no_trab:152,telefono:'7710000002'},null);eq([r.error,b.filas.map(x=>[x.no_trab,x.telefono])],[null,[[152,'7710000002']]],'el reintento corrige la misma ficha, no crea otra');
  // Con el número en blanco lo asigna el servidor al crearla: corregir ese intento no se lo quita.
  b.filas.length=0;p.$('worker-form-body')._wfOp=p.nuevaOperacion();b.pedir().perder=[1];b.fuera=[2];b.entre=o=>{if(o.op==='insert')b.filas.at(-1).no_trab??=151;};await p.guardarRegistroTrabajador({...persona,no_trab:null},null);
  b.pedir();r=await p.guardarRegistroTrabajador({...persona,no_trab:null,telefono:'7710000003'},null);eq([r.error,b.filas.map(x=>[x.no_trab,x.telefono])],[null,[[151,'7710000003']]],'conserva el número que ya le tocó');}
 // 1 bis. Se corrige la CURP de un intento que sí se guardó: su NSS es de esta misma captura, no de otra persona. El de alguien más sigue deteniendo.
 {const h=require('./soporte_padron_alta.cjs').crear({}),{c}=h;c.openForm();await h.paso();await h.paso();const op=h.$('worker-form-body')._wfOp,datos={...c.collectForm(),nombres:'PERSONA',curp:'FIEP850101HHGCXR01',nss:'11908511113'};
  const con=id=>{c.WORKERS=[{id,obra_id:'A',no_trab:7,nombres:'PERSNA',curp:'FIEP850101HHGCXR19',nss:'11908511113',estatus:'ACTIVO'}];return c.validateWorker(datos,null).errs.filter(m=>/ya pertenece a otra persona/.test(m)).length;};
  ok(op?.id,'la captura lleva su propia referencia');eq([con(op.id),con('otra')],[0,1]);}
 // 2. Edición: el intento propio que sí llegó no se atribuye a otra persona; lo que otra persona guardó no se pisa.
 {const b=base([{id:'w1',...persona,updated_at:'v0'}]),p=mundo(b,'<div id="worker-form-body" data-worker-id="w1" data-worker-version="v0" data-worker-obra="A"></div>');p.usar(partes('05',['guardarRegistroTrabajador']));
  b.perder=[1];b.fuera=[2];let r=await p.guardarRegistroTrabajador({telefono:'111'},'w1');ok(r.error&&!r.error.conflicto,'no dice que la ficha cambió');
  b.pedir();r=await p.guardarRegistroTrabajador({telefono:'222'},'w1');eq([r.error,b.filas[0].telefono],[null,'222'],'corrige sobre su propio intento');
  b.filas[0].telefono='999';b.filas[0].updated_at='otra';b.pedir();r=await p.guardarRegistroTrabajador({telefono:'333'},'w1');eq([r.error?.conflicto,b.filas[0].telefono],[true,'999'],'el cambio de otra persona se conserva y se avisa');}
 // 3. El número ya lo tiene alguien con el mismo nombre: lleva a esa ficha en lugar de sugerir el siguiente número.
 {const p=mundo({rpc:async()=>({data:{siguiente:152,ocupado:true,papelera:false,nombre:'PERSONA EJEMPLO UNO',estatus:'ACTIVO'},error:null}),from:()=>base([{id:'w9',obra_id:'A',no_trab:151}]).from('trabajadores')});
  p.usar(partes('05',['numeroTitular','esNumeroOcupado','numeroOcupado','errorGuardarTrabajador']));
  const e=await p.errorGuardarTrabajador({code:'23505',message:'uq_trab_obra_num'},{...persona},true).catch(x=>x),m=String(e?.message||e);
  ok(/mismo nombre/.test(m)&&/ya quedó guardada/.test(m)&&!/^No se guardó: No se guardó/.test(m),m);}
 // 4. Reingreso: la respuesta se pierde y se reconoce; dos clics escriben una vez.
 {const w={id:'w1',...persona,estatus:'BAJA',fecha_alta:'2026-01-05',fecha_baja:'2026-11-30',updated_at:'v0'},b=base([w]),p=mundo(b);p.usar(partes('06',['doReactivar','dibujarReingreso','saveReingreso']));p.usar('function reingresoDatos(w){return "<p>Sueldo "+w.sd+"</p>";} var OBRA_CARGA_COMPLETA=false;');
  const leidas=[];p.window.PLATINUM_PERSONAL={contexto:()=>1,vigente:()=>true,aplicarFila(){},trabajador:async id=>{leidas.push(id);p.fijar({WORKERS:[{...w,sd:362}]});return {...w,sd:362};},seccion:async t=>{leidas.push(t);}};
  p.fijar({WORKERS:[{...w}]});await p.doReactivar('w1');eq(leidas,['w1','descuentos'],'con la lista ligera primero lee la ficha completa y sus créditos');ok(/Sueldo 362/.test(p.document.body.textContent),'y muestra el sueldo con el que vuelve');
  p.$('reingreso-fecha').value='2026-12-21';b.perder=[1];const uno=p.saveReingreso(),dos=p.saveReingreso();ok(p.$('reingreso-guardar').disabled,'queda ocupado');await uno;await dos;
  eq([b.filas[0].estatus,b.registro.filter(x=>x[0]==='update').length],['ACTIVO',1],'un solo envío');ok(p.avisos.length===1&&/ya había quedado guardado/.test(p.avisos[0][1])&&p.avisos[0][0]==='ok',JSON.stringify(p.avisos));}
 // 5. Pausar: igual; y si la persona ya no está activa, no se anuncia como hecho.
 {const b=base([{id:'w1',...persona,estatus:'ACTIVO',updated_at:'v0'}]),p=mundo(b,'<select id="pd-motivo"><option selected>OTRO</option></select><input id="pd-detalle" value="">');b.perder=[1];await p.doPendiente('w1');
  eq([b.filas[0].estatus,p.avisos.at(-1)[0]],['PENDIENTE','ok']);ok(/Ya había quedado pausado/.test(p.avisos.at(-1)[1]),p.avisos.at(-1)[1]);
  b.filas[0].estatus='BAJA';b.pedir();await p.doPendiente('w1');eq([b.filas[0].estatus,p.avisos.at(-1)[0]],['BAJA','err'],'una baja no se pausa');}
 // 6. Contratistas.
 {const b=base([],{unica:(x,d)=>x.nombre===d.nombre}),campos='cn-rfc cn-reg cn-act cn-vig cn-notas cn-obra'.split(' ').map(i=>`<input id="${i}">`).join('')+'<input id="cn-nombre"><select id="cn-tipo"><option value="NO" selected></option></select>',p=mundo(b,campos+'<div id="ctr-lista"></div>');
  p.usar(partes('30',['CONTRATISTAS_LISTA','CONTRATISTA_CAMPOS','contratistaFallo','crearContratista','guardarContratista']));p.lista=b;
  p.fijar({CONTRATISTAS:[]});p.usar('async function cargarContratistas(){CONTRATISTAS=lista.filas.map(x=>({...x}));} function esVip(){return true;} function toggleNuevoContratista(){} function renderContratistasLista(){for(const c of CONTRATISTAS)CONTRATISTAS_LISTA.set(c.id,c);} function updateAlertas(){}');
  p.$('cn-nombre').value='obras ejemplo';b.perder=[1];await p.crearContratista();eq([b.filas.length,p.avisos.at(-1)[0]],[1,'ok'],'respuesta perdida: queda uno y no dice que es de otro centro');
  p.fijar({CONTRATISTAS:[]});p.$('cn-nombre').value='OBRAS EJEMPLO';b.pedir();await p.crearContratista();ok(b.filas.length===1&&/ya estaba registrado en tu lista/.test(p.avisos.at(-1)[1]),p.avisos.at(-1)[1]);
  const c=b.filas[0];Object.assign(c,{repse_registro:'AR1',repse_vigencia:null,notas:'',updated_at:'v0'});await p.correr('cargarContratistas()');p.correr('renderContratistasLista()');
  p.$('ctr-lista').innerHTML=`<div data-ctr="${c.id}" data-version="v0">${['rfc','reg','act','vig','obra','not'].map(k=>`<input id="ctr-${k}-0">`).join('')}<input type="checkbox" id="ctr-na-0" checked></div>`;p.$('ctr-reg-0').value='AR1';p.$('ctr-not-0').value='llamar el lunes';
  Object.assign(c,{repse_registro:'AR9/2026',updated_at:'v9'});b.pedir();await p.guardarContratista(c.id,0);eq([c.repse_registro,c.notas,p.avisos.at(-1)[0]],['AR9/2026','','err'],'el folio que capturó otra persona no regresa al anterior');ok(/otra persona cambió este contratista/.test(p.avisos.at(-1)[1]));
  p.document.querySelector('[data-ctr]').dataset.version='v9';p.$('ctr-reg-0').value='AR9/2026';b.pedir();await p.guardarContratista(c.id,0);eq([c.notas,p.avisos.at(-1)[0]],['LLAMAR EL LUNES','ok'],'sobre lo actual sí se guarda');}
 // 7. Permisos de un usuario.
 {const u={user_id:'ana',email:'ana@prueba.local',nombre:'ANA',rol:'CAPTURISTA',activo:true,full_access:false,puede_escribir:true,puede_eliminar:false,solo_contratos:false,empresas_permitidas:['PLATINUM'],obras_permitidas:[],updated_at:'v0'},b=base([u],{llave:'user_id'}),p=mundo(b),m=modulo('43');
  p.usar(m.slice(m.indexOf('/* ---------- USUARIOS Y PERMISOS')));p.fijar({ES_ADMIN:true,ES_VIP:true,OBRAS:[{id:'A',nombre:'CENTRO A',empresa_codigo:'PLATINUM'}]});const A=p.PLATINUM_USUARIOS;
  await A.abrir();A.editar('ana');p.$('us-nombre').value='ANA UNO';b.pedir().perder=[1];await A.guardar();eq([b.filas[0].nombre,p.avisos.at(-1)],['ANA UNO',['ok','Tu cambio ya había quedado guardado.','']]);
  A.editar('ana');p.$('us-nombre').value='ANA DOS';b.pedir().perder=[1];b.fuera=[2];await A.guardar();ok(/no sabemos si/.test(p.$('us-error').textContent),p.$('us-error').textContent);
  p.$('us-nombre').value='ANA TRES';b.pedir();await A.guardar();eq([b.filas[0].nombre,p.avisos.at(-1)[1]],['ANA TRES','Permisos guardados.'],'corrige sobre su propio intento');
  A.editar('ana');p.$('us-nombre').value='ANA CUATRO';Object.assign(b.filas[0],{activo:false,updated_at:'otra'});b.pedir();await A.guardar();eq([b.filas[0].nombre,b.filas[0].activo],['ANA TRES',false],'lo que cambió otra persona no se pisa');ok(/alguien cambió estos permisos/.test(p.$('us-error').textContent));}
 // 8. Todo guardado de estas ventanas queda ocupado hasta la respuesta: un doble clic o cerrar a medias no puede duplicar ni perder la siguiente captura.
 {const f=modulo('04')+modulo('05')+modulo('06')+modulo('29')+modulo('30');
  for(const x of ['saveNuevaObra','doPendiente(','saveAjusteRetencion(','saveExcepcion(','doActivar(','eliminarTrabajador(','restaurarTrabajador(','marcarAbsorbidosMasivo'])ok(new RegExp('onclick="unaVez\\(this,(\\(\\)=>)?'+x.replace('(','\\(')).test(f)&&!f.includes('onclick="'+x),x);
  for(const x of ['saveReingreso','confirmarRestauracion','saveIMSSWorker','guardarSobreFichaNueva']){const i=f.indexOf('async function '+x+'(');ok(i>0&&/unaVez\(btn,/.test(f.slice(i,f.indexOf('\n}\n',i))),x);}}
 await espera();console.log('PASS guardado de fichas, contratistas y permisos: '+n+' comprobaciones.');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
