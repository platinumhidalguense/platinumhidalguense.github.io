// Un camino claro para crear cheques: quién puede, volver a Pendientes sin perder filtros, cancelar con su propio motivo y chequeras. Código real de 00, 49, 89 y de la revisión del sábado.
const {tomar,caja,correr,modulo,leer,plano,settle,assert}=require('./soporte_correccion_cheques.cjs'),crypto=require('node:crypto');
const FILAS=[{trabajador_id:'w1',numero:101,nombre:'PERSONA UNO',contratista:'C',concepto:'NOMINA',importe_confirmado:900,importe_provisional:900,puede_prerregistrar:true,prerregistro:{id:'pr1',estado:'PENDIENTE'}},{trabajador_id:'w2',numero:102,nombre:'PERSONA DOS',contratista:'C',concepto:'NOMINA',importe_confirmado:800,puede_prerregistrar:true}];
function preparar(respuestas={}){
 const c=caja({crypto:{randomUUID:()=>'op'},semObra:()=>38,isoWeek:()=>38,WORKERS:[{id:'w1',no_trab:101,nombre:'PERSONA UNO',curp:'XXXX000000XXXXXX00'},{id:'w2',no_trab:102,nombre:'PERSONA DOS',curp:'XXXX000000XXXXXX01'}]}),llamadas=[];c.llamadas=llamadas;
 c.sb={rpc:async(n,p)=>{const a=p.p_accion||'',d=p.p_datos||{};llamadas.push([n,a,plano(d)]);
  if(n==='control_pagos_sabado'&&a==='PENDIENTES')return {data:respuestas.pendientes||{filas:FILAS,total:120,por_pagina:50,conteos:{nomina:120},prerregistro_abierto:true}};
  if(n==='control_pagos_sabado')return {data:{estado:'OK',prerregistros:[],cancelados:1}};
  return {data:null,error:{message:'sin respaldo ficticio'}};}};
 correr(c,modulo('89-cheques-preregistro.js'));return c;
}
(async()=>{
 // 1. El permiso de crear es de administración o contabilidad activas.
 {const c=caja();correr(c,'var ES_VIP,ES_ADMIN,PUEDE_EDITAR_TRABAJADORES,PUEDE_ELIMINAR_CHEQUES,PUEDE_CREAR_CHEQUES,SOLO_CONTRATOS;'+tomar('00-configuracion-utilidades.js',['esAdmin','cargaPermisos','puedeCrearCheque','puedeEditarTrabajador']));
  const de=async u=>{c.sb={rpc:async()=>({data:false}),from:()=>({select(){return this;},eq(){return this;},limit:async()=>({data:[u]})})};await correr(c,'cargaPermisos()');return correr(c,'puedeCrearCheque()');};
  const base={activo:true,puede_escribir:true,full_access:false};
  assert.deepEqual([await de({...base,rol:'ADMIN',full_access:true}),await de({...base,rol:'CONTADOR'}),await de({...base,rol:'CAPTURA'}),await de({...base,rol:'CONTADOR',puede_escribir:false}),await de({...base,rol:'CONTADOR',activo:false})],[true,true,false,false,false]);}
 // 2. Captura consulta la lista, sin controles que el servidor le rechazaría al final.
 {const c=preparar();c.crea=false;const P=c.window.PLATINUM_CHEQUES_PRERREGISTRO;P.pendientes({semana:39});await settle();const t=c.$('modals');
  assert.equal(t.querySelectorAll('[data-cpp-crear],[data-cpp-cancelar],#cpp-motivo,#cpp-sabado').length,0);assert(c.$('cpp-prerregistrar').hasAttribute('hidden')&&/Administración o contabilidad/.test(t.textContent)&&/PERSONA DOS/.test(t.textContent));
  c.closeModal();P.crear({});assert(!c.$('cpr-preparar')&&/administración o contabilidad/.test(c.avisos.at(-1)[0]),'se dice al abrir, no después de llenar');}
 // 3. Una lista vacía por falta de cierre no dice que todos cobraron, y lleva a revisar la semana.
 {const c=preparar({pendientes:{filas:[],total:0,por_pagina:50,conteos:{nomina:0},prerregistro_abierto:true}});let rev;c.conciliarSemana=s=>{rev=s;};c.window.PLATINUM_CHEQUES_PRERREGISTRO.pendientes({semana:38});await settle();
  assert(/no tiene nómina en un cierre/.test(c.$('cpp-aviso').textContent)&&/No significa que todos hayan cobrado/.test(c.$('cpp-lista').textContent));c.$('cpp-revisar-semana').click();await settle();assert.equal(rev,38);}
 // 4. Crear desde Pendientes y volver conserva semana, búsqueda y página; cancelar pide su propio motivo.
 {const c=preparar(),P=c.window.PLATINUM_CHEQUES_PRERREGISTRO;P.pendientes({semana:39,q:'PER',pagina:1});await settle();
  assert.deepEqual([c.llamadas.at(-1)[2].semana,c.llamadas.at(-1)[2].q,c.llamadas.at(-1)[2].pagina],[39,'PER',1]);
  c.document.querySelector('[data-cpp-crear="w2"]').click();await settle();assert(c.$('cpr-preparar'));c.$('cpr-volver').click();await settle();
  assert.deepEqual([c.$('cpp-semana').value,c.$('cpp-q').value,c.llamadas.at(-1)[2].pagina],['39','PER',1],'regresa a la misma lista');
  c.$('cpp-motivo').value='Sin cuenta bancaria registrada';const n=c.llamadas.length;c.document.querySelector('[data-cpp-cancelar="pr1"]').click();await settle();c.document.querySelector('[data-cpp-cancelar-si]').click();await settle();
  assert.equal(c.llamadas.length,n,'el motivo de prerregistrar no sirve para cancelar');assert(/motivo/.test(c.$('cpp-error').textContent));
  c.$('cpp-cancela-motivo').value='Ya registró su cuenta';c.document.querySelector('[data-cpp-cancelar-si]').click();await settle();assert(JSON.stringify(c.llamadas).includes('Ya registró su cuenta'));}
 // 5. Chequeras: un tropiezo de red se reintenta una vez y los originales se releen de cinco en cinco.
 {const c=caja();let activas=0,pico=0,bajadas=0;const bytes=new Uint8Array([1,2,3]),huella=crypto.createHash('sha256').update(bytes).digest('hex');
  c.sha256Hex=async b=>crypto.createHash('sha256').update(b).digest('hex');Object.assign(c,{cqContexto(){},cqLeerCheques:async()=>[],cqLeerExpedientes:async()=>{},cqSelloLegajo:()=>'s',cqPrepararLegajo:async()=>{}});
  const filas=Array.from({length:12},(_,i)=>({cheque:{id:'c'+i,consecutivo:String(i)},recs:[{id:'r',archivo:'ruta'+i}],reciboId:'r',preparado:{huella}}));c.cqPlan=()=>({filas:filas.map(f=>({cheque:f.cheque,recs:f.recs})),errores:[]});
  const fallo=new Set(['ruta3']);c.sb={storage:{from:()=>({download:async r=>{bajadas++;activas++;pico=Math.max(pico,activas);await new Promise(x=>setImmediate(x));activas--;if(fallo.delete(r))return {data:null,error:{message:'red'}};return {data:{arrayBuffer:async()=>(r==='ruta7'?new Uint8Array([9]):bytes).buffer},error:null};}})}};
  correr(c,tomar('49-chequeras-fisicas.js',['cqBajar','cqRevalidarDisponibles']));c.p={filas,bloques:[],obra:'A'};const cambios=plano(await correr(c,'cqRevalidarDisponibles({},p,{})'));
  assert.deepEqual(cambios,['7'],'sólo el original que cambió queda fuera');assert.equal(bajadas,13);assert(pico>1&&pico<=5,'hasta cinco a la vez: '+pico);}
 // 6. Revisión del sábado: el título sigue a la semana y la guía no borra el motivo escrito.
 {const c=caja({setInterval:()=>0,clearInterval(){}});correr(c,leer('platinum-pagos-sabado.js'));const S=c.window.PLATINUM_PAGOS_SABADO;let creado;c.window.PLATINUM_CHEQUES_PRERREGISTRO={crear:o=>{creado=plano(o);}};
  const vacio=sem=>({obra_id:'A',semana:sem,filas:[],retiros:[],total:0,pagina:0,por_pagina:50,resumen:{},fecha_revision:'2026-12-19T18:00:00Z',fecha_servidor:'2026-12-22T18:00:00Z',habilitado:true,huella:'h'});
  const ctx={obra:c.OBRA,empresaNombre:'E',sb:{rpc:async(n,p)=>({data:p.p_accion==='PERMISOS'?{confirmar:true,retirar:true,transferencia:true}:vacio(p.p_datos.semana)})}};
  S.configure({context:()=>ctx,$:c.$,esc:c.esc,money:c.money,table:(h,r)=>r.join(''),modal:c.modal,close:c.closeModal,toast:c.toast,week:()=>38,reload:async()=>{},onChange(){},banner(){},openCierre(){}});
  await S.abrir(39,'PROPUESTA','102','w2');await settle();assert(/S39/.test(c.$('pago-sabado-titulo').textContent),c.$('modals').textContent.slice(0,300));
  assert(/Esa persona no aparece/.test(c.$('modals').textContent),'una búsqueda sin resultado explica qué hacer');
  const nota=c.$('pago-sabado-reason');assert(nota,'hay campo de motivo');{nota.value='Sin cuenta bancaria';S.manual();await S.cargar();await settle();assert.equal(c.$('pago-sabado-reason').value,'Sin cuenta bancaria');}
  await S.semana(37);await settle();assert(/S37/.test(c.$('pago-sabado-titulo').textContent));
  await S.abrir(39,'PROPUESTA','102','w2');await settle();S.individual();await settle();assert.deepEqual(creado,{obra_id:'A',semana:39,trabajador_id:'w2'});}
 console.log('OK creación de cheques: permisos, regreso, cancelación, chequeras y revisión del sábado');
})().catch(e=>{console.error(e);process.exit(1);});
