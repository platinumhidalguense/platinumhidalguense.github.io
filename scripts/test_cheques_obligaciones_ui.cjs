// Contratos de interfaz del agente 1 (obligaciones y prerregistro de cheques, 2026-12-07). VM sin navegador, datos ficticios.
// Cubre: revisión del sábado (prerregistro visible, selección de prerregistrados, apertura del prerregistro, finiquitos
// idempotentes), aviso del jueves (40), acceso desde el visor (41), control de pagos por trabajador_id y concepto (16),
// aviso de transferencia en la baja (76) y transferencia de centro sin cheques tecleados (29).
const fs=require('node:fs'),vm=require('node:vm'),acorn=require('acorn'),assert=require('node:assert/strict');
let n=0;const ok=(v,m)=>{assert.ok(v,m);n++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const fuente=f=>fs.readFileSync(f,'utf8');
const funciones=(archivo,nombres)=>{const t=fuente(archivo),a=acorn.parse(t,{ecmaVersion:'latest'});
 return nombres.map(x=>{const f=a.body.find(y=>y.type==='FunctionDeclaration'&&y.id.name===x);if(!f)throw Error('Falta '+x+' en '+archivo);return t.slice(f.start,f.end);}).join('\n');};
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');

(async()=>{
 // ---------- platinum-pagos-sabado.js ----------
 {const nodes=new Map(),el=id=>nodes.get(id)||null,calls=[],notas=[];let vista='',abiertos=[],cerrado=0;
  const html=s=>{for(const id of ['pago-sabado-body','pago-sabado-stale','pago-sabado-reason','pago-sabado-selected','pago-sabado-q','pago-sabado-filter'])if(s.includes('id="'+id+'"')&&!nodes.has(id))nodes.set(id,{value:'',hidden:true,innerHTML:''});};
  const body={_h:'',get innerHTML(){return this._h;},set innerHTML(s){this._h=s;html(s);}};nodes.set('pago-sabado-body',body);
  const data={huella:'h1',habilitado:true,pagina:0,por_pagina:50,total:3,resumen:{},filas:[
   {trabajador_id:'w1',numero:1,nombre:'PERSONA UNO',importe:900,estado:'ELEGIBLE_CONFIRMACION',prerregistro:{id:'p1',estado:'PENDIENTE',importe_provisional:880,importe_confirmado:null}},
   {trabajador_id:'w2',numero:2,nombre:'PERSONA DOS',importe:700,estado:'ELEGIBLE_CONFIRMACION',prerregistro:null},
   {trabajador_id:'w3',numero:3,nombre:'PERSONA TRES',importe:500,estado:'TRANSFERENCIA_REGISTRADA',prerregistro:{id:'p3',estado:'CUBIERTO_TRANSFERENCIA',importe_provisional:500}}],retiros:[]};
  let finiquito={data:{estado:'CONCILIADO_BANCO',repetida:true}};
  const ctx={obra:{id:'o',nombre:'CENTRO FICTICIO'},empresaNombre:'EMPRESA FICTICIA',sb:{rpc:async(nombre,j)=>{calls.push({nombre,...j});
   if(nombre==='control_flujo_operar')return finiquito;return {data:structuredClone(j.p_accion==='PERMISOS'?{admin:true,confirmar:true,retirar:true,transferencia:true}:j.p_accion==='AVISO'?{semana:11}:j.p_accion==='FINIQUITOS'?finiquitos:data)};}}};
  const finiquitos={huella:'hf',total:1,habilitado:true,filas:[{id:'f1',trabajador_id:'w9',numero:9,nombre:'PERSONA NUEVE',importe:100,estado:'LISTO_TRANSFERENCIA',pago_id:'pg1'}]};
  const caja={Date,Intl,crypto:{randomUUID:()=>'uuid'},setInterval:()=>1,clearInterval:()=>{},confirm:()=>true,prompt:()=> 'CONFIRMAR TRANSFERENCIA'};
  caja.PLATINUM_CHEQUES_PRERREGISTRO={pendientes:o=>abiertos.push(o)};
  vm.createContext(caja);vm.runInContext(fuente('platinum-pagos-sabado.js'),caja);const api=caja.PLATINUM_PAGOS_SABADO;
  api.configure({context:()=>ctx,$:el,esc,money:x=>Number(x).toFixed(2),table:(h,r)=>r.join(''),modal:s=>{vista=s;html(s);},close:()=>cerrado++,toast:(...a)=>notas.push(a),week:()=>11,reload:async()=>{},onChange:()=>{},banner:()=>{}});
  await api.abrir(11);
  ok(vista.includes("prerregistro()")&&vista.includes('Prerregistro del jueves'),'la revisión ofrece el prerregistro del jueves');
  ok(body.innerHTML.includes('Prerregistrado: cobrará por cheque · provisional $880.00'),'la fila muestra el prerregistro con importe provisional');
  ok(body.innerHTML.includes('Prerregistro cubierto por transferencia'),'cubierto por transferencia visible');
  api.seleccionarPrerregistrados();
  ok(body.innerHTML.includes('1 seleccionado(s) · 1 listo(s)'),'sólo se seleccionan prerregistrados listos');
  ok(body.innerHTML.includes("seleccionar('w1',this.checked)")&&/checked\s+onchange="PLATINUM_PAGOS_SABADO.seleccionar\('w1'/.test(body.innerHTML)&&!/checked\s+onchange="PLATINUM_PAGOS_SABADO.seleccionar\('w2'/.test(body.innerHTML),'w1 marcado; w2 sin prerregistro no');
  await api.prerregistro();eq(abiertos.map(o=>o.semana),[11],'abre la lista de pendientes del módulo de cheques en la semana elegida');ok(cerrado===1,'cierra la revisión antes de abrir el prerregistro');
  delete caja.PLATINUM_CHEQUES_PRERREGISTRO;await api.prerregistro(12);ok(notas.at(-1)[0].includes('Actualiza la plataforma'),'sin el módulo avisa en lugar de fallar en silencio');
  ok(!calls.some(c=>['PRERREGISTRAR','CREAR'].includes(c.p_accion)),'abrir y seleccionar no escriben');
  // Finiquitos: reintento ya registrado (B9) se informa como conciliado.
  await api.abrir(11);await api.modo('FINIQUITOS');api.seleccionar('f1',true);el('pago-sabado-reason').value='Transferencia ficticia ya conciliada';await api.confirmar();
  const tf=calls.filter(c=>c.nombre==='control_flujo_operar');
  ok(tf.length===1&&tf[0].p_accion==='TRANSFERIR_FINIQUITO'&&tf[0].p_datos.pago_id==='pg1','finiquito por transferencia usa la RPC idempotente');
  ok(notas.at(-1)[0].includes('1 finiquito(s) conciliado(s) (1 ya estaban registrados)')&&notas.at(-1)[1]==='ok','reintento ya registrado se informa como conciliado, no como error');
 }
 // ---------- 40: aviso del jueves y del sábado ----------
 {let cfg=null;const nodo={hidden:true,innerHTML:''};const caja={window:{PLATINUM_PAGOS_SABADO:{configure:c=>cfg=c}},$:id=>id==='pago-sabado-aviso'?nodo:null,OBRA:{id:'o'},sb:{},esc,money:x=>x,ctrlTabla:()=>'',modal2:()=>{},closeModal2:()=>{},
   toast:()=>{},semObra:()=>11,loadObraData:async()=>{},razonSocialEmpresa:()=>'',empresaDeObra:()=>''};
  caja.PLATINUM_PAGOS_SABADO=caja.window.PLATINUM_PAGOS_SABADO;vm.createContext(caja);vm.runInContext(fuente('frontend/modulos/40-pagos-sabado-adaptadores.js'),caja);
  cfg.banner({semana:11,habilitado:false,prerregistro_abierto:true});
  ok(!nodo.hidden&&nodo.innerHTML.includes('PLATINUM_PAGOS_SABADO.prerregistro(11)')&&nodo.innerHTML.includes('No crea cheques'),'jueves: aviso de prerregistro');
  cfg.banner({semana:11,habilitado:true,prerregistro_abierto:true});ok(nodo.innerHTML.includes('Revisar pagos')&&!nodo.innerHTML.includes('prerregistro('),'sábado: revisión del lote');
  cfg.banner({semana:11,habilitado:false,prerregistro_abierto:false});ok(nodo.hidden,'antes del jueves no hay aviso');
  cfg.banner({error:true});ok(nodo.hidden,'error del sondeo oculta el aviso');
 }
 // ---------- 41: acceso desde el visor ----------
 {const t=fuente('frontend/modulos/41-visor-semanal-pagos.js');let cfg=null,llamado=null;
  const caja={window:{PLATINUM_PAGOS_SABADO:{prerregistro:s=>llamado=s}},sb:{},OBRA:{id:'o'},VIEW:'pagos',razonSocialEmpresa:()=>'',empresaDeObra:()=>'',$:()=>null,esc,money:x=>x,toast:()=>{},openImportPago:()=>{}};
  vm.createContext(caja);vm.runInContext(t.replace('function configure(options){cfg=options;}','function configure(options){cfg=options;root.__cfg=options;}'),caja);
  ok(t.includes("btn('Pendientes de cheque / prerregistro','prerregistro()')"),'el visor ofrece los pendientes de cheque');
  await caja.window.__cfg.prerregistro(14);eq(llamado,14,'el visor delega con la semana elegida');
 }
 // ---------- 16: control de pagos por trabajador_id y concepto ----------
 {const t=funciones('frontend/modulos/16-control-pagos-folios.js',['cpConceptoPago','cpBuild','cpRevisarCheque','cpRender']);const abiertos=[];let out='';
  const W=[{id:'a',no_trab:1,nombre:'MISMO NOMBRE'},{id:'b',no_trab:2,nombre:'MISMO NOMBRE'},{id:'c',no_trab:3,nombre:'PERSONA TRES'},{id:'d',no_trab:4,nombre:'PERSONA CUATRO'},{id:'e',no_trab:5,nombre:'PERSONA CINCO'}];
  const caja={window:{PLATINUM_FLOWS:{pagosUnicos:x=>x},PLATINUM_IMPORTACION_BANCARIA:{abrir:o=>abiertos.push(o)}},WORKERS:W,fullName:w=>w.nombre,normSem:x=>String(x).replace(/\D/g,''),
   semRange:n=>['2026-12-0'+n,'2026-12-1'+n],today:()=>'2026-12-07',money:x=>Number(x).toFixed(2),esc,esAdmin:()=>false,puedeEditarTrabajador:()=>false,toast:()=>{},
   $:id=>id==='cp-out'?{set innerHTML(s){out=s;},get innerHTML(){return out;}}:null,
   CHEQUES:[{id:'q1',trabajador_id:'a',nombre:'MISMO NOMBRE',semana:'S5',tipo_pago:'CHEQUE',estatus:'EXPEDIDO',importe:900,obra_id:'o',num_cheque:'1'},
    {id:'q2',trabajador_id:'c',nombre:'PERSONA TRES',semana:'S5',tipo_pago:'FINIQUITO',estatus:'EXPEDIDO',importe:3000,obra_id:'o',num_cheque:'2'},
    {id:'q3',trabajador_id:'d',nombre:'PERSONA CUATRO',semana:'S5',tipo_pago:'CHEQUE',estatus:'PENDIENTE',importe:700,obra_id:'o'},
    {id:'q4',trabajador_id:'e',nombre:'PERSONA CINCO',semana:'S5',tipo_pago:'FINIQUITO',estatus:'ENTREGADO',importe:2500,obra_id:'o',num_cheque:'4'},
    {id:'q5',trabajador_id:null,nombre:'MISMO NOMBRE',semana:'S5',tipo_pago:'CHEQUE',estatus:'EXPEDIDO',importe:900,obra_id:'o',num_cheque:'5'}],
   PAGOS:[{id:'p1',trabajador_id:'b',titular:'MISMO NOMBRE',semana:'S5',estado:'EXITOSO',importe:900},
    {id:'p2',trabajador_id:'c',titular:'PERSONA TRES',semana:'S5',estado:'EXITOSO',importe:1200,banco_contexto:{concepto:'NOMINA'}},
    {id:'p3',trabajador_id:'d',titular:'PERSONA CUATRO',semana:'S5',estado:'EXITOSO',importe:700},
    {id:'p4',trabajador_id:'e',titular:'PERSONA CINCO',semana:'S5',estado:'EXITOSO',importe:2500}],FINTRANS:[]};
  vm.createContext(caja);vm.runInContext(t,caja);vm.runInContext('cpBuild()',caja);const rows=caja.window._CP;
  const fila=(tid,c)=>rows.find(o=>o.tid===tid&&o.concepto===c);
  ok(fila('a','NOMINA')&&fila('b','NOMINA')&&!fila('a','NOMINA').dup&&!fila('b','NOMINA').dup,'homónimos no se mezclan: cheque de uno y transferencia del otro no son doble pago');
  ok(rows.some(o=>o.sinVinculo&&o.chq[0]?.id==='q5'&&!o.dup),'cheque sin trabajador queda aparte, nunca se une por nombre');
  ok(!fila('c','FINIQUITO').dup&&!fila('c','NOMINA').dup,'finiquito expedido y transferencia de nómina no son doble pago');
  ok(fila('d','NOMINA').pendienteConTransf&&!fila('d','NOMINA').dup,'pendiente con transferencia: sustituir al conciliar, no doble');
  ok(fila('e','FINIQUITO').dup,'finiquito entregado y transferencia sin concepto por el mismo importe: posible doble');
  ok(out.includes("cpRevisarCheque('q4')")&&!out.includes('pagoCancelarCheque'),'revisar abre la conciliación bancaria, no la eliminación');
  vm.runInContext("cpRevisarCheque('q3')",caja);
  eq(JSON.parse(JSON.stringify(abiertos.at(-1))),{obra_id:'o',semana:5,anio:2026,concepto:'NOMINA',trabajador_id:'d'},'ruta financiera con centro, semana, ejercicio, concepto y trabajador');
 }
 // ---------- 16: conciliación documental, doble pago por concepto ----------
 {const t=funciones('frontend/modulos/16-control-pagos-folios.js',['cpConceptoPago','concBuild']);let filas=null;
  const W=[{id:'c',no_trab:3},{id:'e',no_trab:5}];
  const caja={window:{PLATINUM_FLOWS:{pagosUnicos:x=>x}},WORKERS:W,CIERRES:[],normSem:x=>String(x).replace(/\D/g,''),redondearCentavos:x=>x,money:x=>x,
   $:id=>id==='conc-sem'?{value:'5'}:null,skeletonRows:()=>'',concFuentesSemana:async()=>[],ctrlEsperadosPagoSemana:()=>[],concRender:()=>{filas=caja.window._CONC;},toast:()=>{},
   CHEQUES:[{trabajador_id:'c',semana:'S5',tipo_pago:'FINIQUITO',estatus:'EXPEDIDO',importe:3000},{trabajador_id:'e',semana:'S5',tipo_pago:'CHEQUE',estatus:'EXPEDIDO',importe:800}],
   PAGOS:[{trabajador_id:'c',semana:'S5',estado:'EXITOSO',importe:1200,banco_contexto:{concepto:'NOMINA'}},{trabajador_id:'e',semana:'S5',estado:'EXITOSO',importe:800}]};
  vm.createContext(caja);vm.runInContext(t,caja);await vm.runInContext('concBuild()',caja);
  const f=id=>filas.find(o=>o.w.id===id).flags;
  ok(!f('c').includes('DOBLE PAGO'),'conciliación: finiquito con cheque y nómina por transferencia no es doble pago');
  ok(f('e').includes('DOBLE PAGO'),'conciliación: nómina con cheque y transferencia sí es doble pago');
 }
 // ---------- 76: aviso de transferencia importada en la baja ----------
 {const t=funciones('frontend/modulos/76-baja-finiquito.js',['bajaTransferenciasFiniquito']);const caja={money:x=>Number(x).toFixed(2),esc};vm.createContext(caja);vm.runInContext(t,caja);
  const f=(c,n)=>vm.runInContext(`bajaTransferenciasFiniquito(${JSON.stringify(c)},${n})`,caja);
  eq([...f({},1500).metodos],['CHEQUE','GESTION_POSTERIOR'],'sin transferencias: cheque por defecto');
  let r=f({transferencias_finiquito:[{importe:1500,fecha:'2026-12-03',folio:'F1',concepto:'FINIQUITO'}]},1500);
  eq([...r.metodos],['GESTION_POSTERIOR'],'transferencia de finiquito importada: no se ofrece cheque');ok(r.aviso.includes('No se creará cheque')&&r.aviso.includes('$1500.00'),'aviso con importe y acción');
  r=f({transferencias_finiquito:[{importe:800,fecha:'2026-12-03',folio:'F2',concepto:null}]},1500);
  eq([...r.metodos],['CHEQUE','GESTION_POSTERIOR'],'otra transferencia sin concepto: se avisa pero se conserva el cheque');ok(r.aviso.includes('Revisa que no correspondan'),'aviso de revisión');
  eq([...f({transferencias_finiquito:[{importe:1500}]},0).metodos],['SIN_PAGO'],'importe cero: sin pago');
  eq([...f({transferencia:{importe:1500},transferencias_finiquito:[{importe:1500,concepto:'FINIQUITO'}]},1500).metodos],['TRANSFERENCIA'],'excepción autorizada conserva su destino');
 }
 // ---------- 29: transferencia de centro sin cheques tecleados ----------
 {const t=funciones('frontend/modulos/29-bajas-creditos-motor.js',['execTransferencia']);const escrituras=[];
  const tabla=nombre=>({select:()=>({eq:async()=>({data:[{no_trab:7}]}),single:async()=>({data:{id:'nuevo'}})}),
   update:d=>({eq:async()=>{escrituras.push([nombre,'update',d]);return {};}}),insert:d=>{escrituras.push([nombre,'insert',d]);return {select:()=>({single:async()=>({data:{id:'nuevo'}})}),then:r=>r({})};}});
  const nodos={'tr-dest':{value:'destino'},'tr-modo':{value:'B',selectedIndex:1},'tr-fecha':{value:'2026-12-02'},'tr-0':{checked:true},'tr-f-0':{value:'2500'}};
  const caja={window:{_TR:[{id:'w1',nombres:'PERSONA',observaciones:''}]},OBRAS:[{id:'destino',nombre:'DESTINO FICTICIO'}],OBRA:{id:'o',nombre:'ORIGEN FICTICIO'},
   $:id=>nodos[id]||null,toast:()=>{},today:()=>'2026-12-02',empresaDeObra:()=>'ALFA',confirm:()=>true,markWrite:()=>{},isoWeekDe:()=>49,money:x=>x,USER:{email:'prueba@ficticio.test'},
   DESC:[],closeModal:()=>{},loadObraData:async()=>{},refreshCounts:()=>{},sb:{from:tabla}};
  vm.createContext(caja);vm.runInContext(t,caja);await vm.runInContext('execTransferencia()',caja);
  ok(escrituras.some(([t,a,d])=>t==='trabajadores'&&a==='update'&&d.estatus==='BAJA'),'la transferencia registra la baja');
  ok(!escrituras.some(([t])=>t==='cheques'),'ya no inserta un cheque con el monto tecleado');
  ok(fuente('frontend/modulos/29-bajas-creditos-motor.js').includes('El cheque de finiquito no se genera aquí')&&!fuente('frontend/modulos/29-bajas-creditos-motor.js').includes('id="tr-cheque"'),'la interfaz explica la ruta controlada');
 }
 // ---------- 15: faltantes de la auditoría abren el asistente controlado con trabajador_id ----------
 {const t=funciones('frontend/modulos/15-banca-conciliacion.js',['auHacerCheque']);const abiertos=[],notas=[];let cambios=[];
  const caja={window:{PLATINUM_CHEQUES_PRERREGISTRO:{crear:o=>abiertos.push(o)}},OBRA:{id:'o1'},normSem:x=>String(x).replace(/\D/g,''),toast:(...a)=>notas.push(a),
   selectObra:async id=>{cambios.push(id);caja.OBRA={id};},WORKERS:[{id:'w1',nombre:'OTRA PERSONA CON EL MISMO NOMBRE'}]};
  vm.createContext(caja);vm.runInContext(t,caja);
  await vm.runInContext("auHacerCheque('w7','S12','FINIQUITO','o2')",caja);
  eq(JSON.parse(JSON.stringify(abiertos.at(-1))),{obra_id:'o2',semana:12,trabajador_id:'w7',concepto:'FINIQUITO'},'finiquito: asistente prellenado con centro, semana y trabajador_id');
  eq(cambios,['o2'],'cambia al centro del faltante antes de abrir');
  await vm.runInContext("auHacerCheque('w7','S12','CHEQUE','')",caja);
  eq(abiertos.at(-1).concepto,'NOMINA','nómina: mismo asistente con concepto nómina (sus reglas del sábado las valida el servidor)');
  ok(!t.includes('fullName')&&!t.includes('c-nombre')&&!t.includes('monto_finiquito'),'no busca por nombre ni propone importes de la ficha');
  delete caja.window.PLATINUM_CHEQUES_PRERREGISTRO;await vm.runInContext("auHacerCheque('w7','S12','FINIQUITO','')",caja);ok(notas.at(-1)[0].includes('Actualiza la plataforma'),'sin asistente avisa');
 }
 console.log(`PASS obligaciones y prerregistro (interfaz): ${n} contratos sin navegador.`);
})().catch(e=>{console.error(e.stack||e.message);process.exitCode=1;});
