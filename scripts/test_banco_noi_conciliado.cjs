// 23/12/2026. El orden real es: conciliar NOI → dispersar → subir comprobantes → timbrar. Datos ficticios; sin red.
// 1) Servicio: un depósito que es el aguinaldo de la persona no entra al lote ni al pie como parcial de nómina: categoría
//    propia con el folio donde se concilia; las operaciones con obligación nacida de la conciliación NOI se registran.
// 2) Interfaz: etiqueta y motivo visibles, ayuda del orden correcto, y en «Resolver operación» al elegir a la persona se
//    ofrecen sus obligaciones consultadas (propone la única que coincide al centavo) y se conserva la elegida antes
//    aunque su clave haya evolucionado (NOI conciliada → obligación → recibo timbrado).
'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert/strict'),{parseHTML}=require('linkedom');
const root=path.resolve(__dirname,'..'),core=require('../frontend/modulos/58-conciliador-core.js'),api=require('../frontend/modulos/78-banco-historico-servicio.js');
const {window,document}=parseHTML('<html><body><div id="modals"></div><div id="modal2"></div></body></html>');
Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._valor??this.querySelector('option[selected]')?.getAttribute('value')??this.querySelector('option')?.getAttribute('value')??'';},set(v){this._valor=String(v);}});
let n=0;const plano=x=>x===undefined?x:JSON.parse(JSON.stringify(x)),eq=(a,b,m)=>{assert.deepEqual(plano(a),plano(b),m);n++;},ok=(v,m)=>{assert(v,m);n++;};
const tick=async()=>{for(let i=0;i<30;i++)await new Promise(r=>setImmediate(r));},clone=x=>JSON.parse(JSON.stringify(x));
const fuente=(w,imp,clave,sem=39,concepto='NOMINA')=>({clave,trabajador_id:w,nombre:'PERSONA '+w,importe:imp,concepto,semana:sem,desde:'2026-12-21',hasta:'2026-12-27',periodicidad:'SEMANAL',fuente:{clase:'NOI_CONCILIADO'}});
const personas=['W1','W2','W3','W4','W5','W6'].map((id,i)=>({id,nombre:'PERSONA '+id,numero:i+1,cuenta:'150000000'+i}));
const F=[fuente('W1',1000,'NOI:2026:39:W1:NOMINA'),fuente('W2',2000,'NOI:2026:39:W2:NOMINA'),fuente('W3',3000,'NOI:2026:39:W3:NOMINA'),fuente('W3',500,'NOI:2026:39:W3:FINIQUITO',39,'FINIQUITO'),fuente('W4',4000,'OBLIGACION:O4'),fuente('W5',5000,'NOI:2026:39:W5:NOMINA'),fuente('W6',6000,'NOI:2026:39:W6:NOMINA')],F38=[{...fuente('W3',3000,'NOI:2026:38:W3:NOMINA',38),desde:'2026-12-14',hasta:'2026-12-20'}];
const rec=(w,imp,x={})=>({titular:w?'PERSONA '+w:'NOMBRE DISTINTO DEL BANCO',mask:'0000',cuenta:'',importe:imp,fecha:'2026-12-23',folio:'R'+(w||'X')+imp,estado:'EXITOSO',pagina:1,seleccionado:!!w,trabajador_id:w,asociacion:w?{estado:'COINCIDE',metodo:'NOMBRE_Y_CUENTA'}:{estado:'AMBIGUO',metodo:null},concepto:'TODOS',...x});
const archivo={id:'F',obra_id:'O',nombre:'GLOBAL S39.pdf',sha256:'a'.repeat(64),estado:'LEIDO',revision:1,resoluciones:[],contexto:{empresa_codigo:'PLATINUM',anio:2026,periodicidad:'SEMANAL',semana:39,concepto:'TODOS'},
 propuesta:{paginas:[{numero:1,estado:'COMPLETA',records:[]}],records:[rec('W1',1000),rec('W2',265.4),rec(null,3000),rec('W4',4000,{fuente_clave:'NOI:2026:39:W4:NOMINA'}),rec('W5',5100),rec(null,6000)]}};
let fuentesCtx=F,resConf=null;const llamadas=[],previa=i=>{const r=archivo.propuesta.records[i],base={fila:i+1,trabajador_id:r.trabajador_id,huella:'H'+i,accion_cheque:'NINGUNA',cheques:[],pagos_similares:[],periodo:{semana:39},opciones:F.filter(f=>r.trabajador_id&&f.trabajador_id===r.trabajador_id)};
 if(i===0)return{...base,fuente:F[0],estado:'LISTO',saldo_antes:1000};
 if(i===1)return{...base,fuente:F[1],estado:'AGUINALDO_POR_CONCILIAR',saldo_antes:2000,aguinaldo:{expediente_id:'E',folio:2,ejercicio:2026}};
 if(i===3)return{...base,fuente:F[4],estado:'LISTO',saldo_antes:4000};
 if(i===4)return{...base,fuente:F[5],estado:'PREVISION_POR_AUTORIZAR',saldo_antes:5000};
 if(i===5)return{...base,trabajador_id:'W6',fuente:F[6],estado:'LISTO',saldo_antes:6000};
 const f=F.find(x=>x.clave===r.fuente_clave);return{...base,fuente:f||null,estado:f&&r.confirmar_identidad?'LISTO':'VINCULACION_PENDIENTE'};};
const rpc=async(fn,{p_accion:a,p_datos:d})=>{if(fn==='control_importacion_contexto')return{error:{code:'PGRST202',message:'Could not find the function'}};llamadas.push({a,d:clone(d||{})});
 if(a==='CONTEXTO')return{data:{obra_id:d.obra_id,personas,fuentes:fuentesCtx,archivos:[{id:'F',nombre:archivo.nombre,estado:'LEIDO'}],puede_importar:true,puede_conciliar:true}};
 if(a==='ABRIR')return{data:clone(archivo)};
 if(a==='PROPUESTA'){archivo.propuesta=clone(d.propuesta);archivo.revision++;return{data:clone(archivo)};}
 if(a==='PREVISUALIZAR')return{data:{archivo_id:'F',revision:archivo.revision,filas:archivo.propuesta.records.map((_,i)=>previa(i))}};
 if(a==='CONFIRMAR'){archivo.revision++;const out=d.confirmaciones.map(c=>({fila:c.fila,estado:resConf||(c.fila===5?'PREVISION_POR_AUTORIZAR':'CONCILIADO'),pago_id:'P'+c.fila}));for(const x of out)archivo.resoluciones.push({fila:x.fila,estado:x.estado,pago_id:x.pago_id,resultado:x});return{data:{archivo_id:'F',revision:archivo.revision,estado:'PARCIAL',resultados:out,errores:0}};}
 throw Error('acción '+a);};
const preguntas=[],box={document,console,Date,Number,String,Array,Object,Map,Set,Promise,Error,Math,JSON,File:globalThis.File,Uint8Array,USER:{id:'U'},OBRA:{id:'O',empresa_codigo:'PLATINUM'},OBRAS:[{id:'O',nombre:'CENTRO FICTICIO',empresa_codigo:'PLATINUM'}],EMPRESAS:{PLATINUM:{corto:'PLATINUM'}},
 empresaDeObra:o=>o.empresa_codigo,semObra:()=>39,$:id=>document.getElementById(id),esc:s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),money:x=>Number(x).toFixed(2),
 modal:h=>{document.getElementById('modals').innerHTML=h;},modal2:h=>{document.getElementById('modal2').innerHTML=h;},closeModal:()=>{document.getElementById('modals').innerHTML='';},closeModal2:()=>{document.getElementById('modal2').innerHTML='';},
 ctrlTabla:(h,r)=>'<table><tbody>'+r.join('')+'</tbody></table>',toast:()=>{},markWrite:()=>{},confirm:t=>{preguntas.push(t);return true;},PLATINUM_CONCILIADOR_CORE:core,PLATINUM_BANCO_HISTORICO:api,parsePagoGlobal:()=>[],parsePagoIndividual:()=>[],IA_FN:{extract:'IA'},iaLlamar:async()=>{throw Error('sin IA');},sha256Hex:async()=>'',sb:{rpc,storage:{from:()=>({})}},pdfjsLib:{}};
box.window=box;vm.createContext(Object.assign(box,require('./soporte_semana_operativa.cjs')));vm.runInContext(fs.readFileSync(path.join(root,'frontend/modulos/79-importacion-bancaria-interfaz.js'),'utf8'),box);
const q=s=>document.querySelector(s),cambia=(s,v)=>{q(s).value=v;q(s).dispatchEvent(new window.Event('change',{bubbles:true}));};
(async()=>{
 // ---------- 1) Servicio ----------
 const svc=api.crear({context:()=>({obra_id:'O',usuario_id:'U',firma:'A'}),core,rpc,hash:async()=>'',file:()=>({}),legacy:{},storage:{},paginas:async()=>[],fragmento:async()=>null,ia:async()=>({})});
 await svc.abrir(clone(archivo.contexto));await tick();await svc.seleccionar('F');if(!svc.estado().previa)await svc.revisar();
 const rl=svc.resumenListas();
 eq(rl.listas.map(x=>x.fila),[1,4,5],'con la conciliación NOI guardada, las nóminas exactas quedan listas sin cierre ni timbrado');
 eq(rl.excluidas.AGUINALDO.map(x=>x.fila),[2],'el depósito de aguinaldo tiene su propia causa');
 ok(/aguinaldo de la persona \(folio 2 de 2026\)/.test(rl.excluidas.AGUINALDO[0].motivo)&&/Conciliador de aguinaldo/.test(rl.excluidas.AGUINALDO[0].motivo),'el motivo dice el folio y dónde se concilia');
 eq([rl.excluidas.IMPORTE.length,rl.excluidas.REVISION.map(x=>x.fila)],[0,[3,6]],'no se confunde con un importe parcial; la persona sin asociar sigue por revisar');
 ok(/marca su casilla/.test(rl.excluidas.REVISION[1].motivo)&&rl.desmarcadas===0,'la persona reconocida después de la lectura no se cuenta como desmarcada: dice qué hacer');
 eq([rl.listas[2].prevision,rl.listas[2].vinculo_pendiente,svc.bloqueoVinculo(svc.estado().previa.filas[4])],[true,true,null],'el depósito con previsión social se registra y se aplica al autorizar; no es excedente');
 {const pg=clone(svc.estado().previa.filas[1]);pg.aguinaldo.pagado=true;ok(/ya está conciliado en su folio/.test(svc.bloqueoVinculo(pg).motivo),'un aguinaldo ya conciliado en su folio no se vuelve a pedir');}
 eq(svc.bloqueoVinculo(svc.estado().previa.filas[1]).categoria,'AGUINALDO','el pie «Confirmar» aplica la misma regla');
 eq(svc.periodoSinNomina(),null,'con conciliación NOI guardada no hay aviso de periodo sin nómina');
 // Depósito único por nómina + finiquito, previsión social como concepto y fuente que cambió: causa clara y sin bloquear lo que antes se registraba.
 {const otro=async(rs,ctx,pv)=>{const a2={...clone(archivo),contexto:{...archivo.contexto,...ctx},propuesta:{...clone(archivo.propuesta),records:rs}},s2=api.crear({context:()=>({obra_id:'O',usuario_id:'U',firma:'A'}),core,hash:async()=>'',file:()=>({}),legacy:{},storage:{},paginas:async()=>[],fragmento:async()=>null,ia:async()=>({}),
   rpc:async(fn,{p_accion:x})=>fn==='control_importacion_contexto'?{error:{code:'PGRST202',message:'Could not find the function'}}:{data:x==='CONTEXTO'?{obra_id:'O',personas,fuentes:F,archivos:[{id:'F',nombre:'G',estado:'LEIDO'}],puede_importar:true,puede_conciliar:true}:x==='PREVISUALIZAR'?{archivo_id:'F',revision:1,filas:rs.map(pv)}:clone(a2)}});
   await s2.abrir(clone(a2.contexto));await tick();await s2.seleccionar('F');if(!s2.estado().previa)await s2.revisar();return s2;};
  const base=(r,i)=>({fila:i+1,trabajador_id:r.trabajador_id,huella:'H'+i,accion_cheque:'NINGUNA',cheques:[],pagos_similares:[],periodo:{semana:39},opciones:F.filter(f=>f.trabajador_id===r.trabajador_id).map(f=>({...f,nombre_coincide:true,cuenta_coincide:true})),fuente:null,estado:'VINCULACION_PENDIENTE'});
  const s3=await otro([rec('W3',3500,{fecha:'2026-12-24'}),rec('W3',3400,{fecha:'2026-12-24'})],{},base);
  eq(s3.resumenListas().listas.map(x=>[x.fila,!!x.vinculo_pendiente]),[[1,true]],'el depósito por la suma exacta se registra con vínculo pendiente; otro importe se decide a mano');
  const s4=await otro([rec('W1',100)],{concepto:'PREVISION_SOCIAL'},(r,i)=>({...base(r,i),opciones:[]}));
  ok(/no está en NOI/.test(s4.periodoSinNomina().texto)&&/autorice el cierre de S39/.test(s4.periodoSinNomina().texto)&&!/Guarda la conciliación/.test(s4.periodoSinNomina().texto),'en previsión social pide autorizar, no guardar la NOI');
  const s5=await otro([rec('W1',1000)],{},(r,i)=>({...base(r,i),fuente:F[0],estado:'FUENTE_DOCUMENTAL_CAMBIADA'}));
  ok(/cambió después de su primer pago/.test(s5.bloqueoVinculo(s5.estado().previa.filas[0]).motivo),'explica que cambió el renglón NOI o el recibo');}
 // ---------- 2) Interfaz ----------
 await box.PLATINUM_IMPORTACION_BANCARIA.abrir({semana:39,archivo_id:'F'});await tick();
 ok(/no hace falta autorizar el cierre ni timbrar antes/.test(q('#modals').textContent),'la ayuda explica el orden correcto');
 const lectura=q('[data-bh-lectura]').textContent;
 ok(/Es aguinaldo · súbelo en su folio/.test(lectura),'la fila del aguinaldo se etiqueta');
 ok(q('[data-bh-cat="AGUINALDO"]')&&/folio 2 de 2026/.test(q('[data-bh-cat="AGUINALDO"]').textContent),'la causa del aguinaldo aparece en las excluidas');
 ok(!/nómina autorizada ni recibo/.test(lectura),'ya no pide cierre autorizado');
 q('[data-bh="resolver"][data-i="2"]').click();await tick();
 ok(q('[data-br-fuente]')&&q('[data-br-fuente]').querySelectorAll('option').length===1&&!q('[data-br-sin-obligacion]').hidden,'sin persona asociada no hay obligaciones ofrecidas');
 cambia('[data-br-trabajador]','W3');
 eq([...q('[data-br-fuente]').querySelectorAll('option')].map(o=>o.getAttribute('value')),['','NOI:2026:39:W3:NOMINA','NOI:2026:39:W3:FINIQUITO'],'al elegir a la persona aparecen sólo sus obligaciones');
 eq([q('[data-br-fuente]').value,q('[data-br-sin-obligacion]').hidden],['NOI:2026:39:W3:NOMINA',true],'queda propuesta la única que coincide al centavo');
 ok([...q('[data-br-fuente]').querySelectorAll('option')].every(o=>!/:38:/.test(o.getAttribute('value'))),'sólo obligaciones del periodo del original');
 cambia('[data-br-trabajador]','W1');eq(q('[data-br-fuente]').value,'','otra persona sin importe igual: nada propuesto');
 cambia('[data-br-trabajador]','W3');q('[data-br-identidad]').checked=true;q('[data-br-ref]').value='Cotejado con el original';
 q('[data-br-guardar]').click();await tick();
 const g=archivo.propuesta.records[2];
 eq([g.trabajador_id,g.fuente_clave,g.concepto,g.confirmar_identidad],['W3','NOI:2026:39:W3:NOMINA','NOMINA',true],'se guarda persona, obligación y cotejo en un solo paso');
 ok(/Listo para conciliar/.test(q('[data-bh-mensaje]').textContent),'la operación queda lista: '+q('[data-bh-mensaje]').textContent);
 q('[data-bh="resolver"][data-i="3"]').click();await tick();
 eq(q('[data-br-fuente]').value,'OBLIGACION:O4','la obligación elegida como NOI se reconoce con su clave vigente');
 await box.closeModal2();
 // Un aguinaldo (o un depósito con previsión) abre sin obligación elegida: corregir la referencia no lo vuelve parcial de nómina.
 for(const i of [1,4]){q('[data-bh="resolver"][data-i="'+i+'"]').click();await tick();eq(q('[data-br-fuente]').value,'','fila '+(i+1)+': sin obligación preseleccionada');
  q('[data-br-folio]').value='REF-NUEVA-'+i;q('[data-br-guardar]').click();await tick();eq([archivo.propuesta.records[i].fuente_clave,archivo.propuesta.records[i].folio],[null,'REF-NUEVA-'+i],'fila '+(i+1)+': se guarda la corrección sin elegir la nómina');}
 q('[data-bh="confirmar"]').click();await tick();
 const conf=llamadas.filter(x=>x.a==='CONFIRMAR').flatMap(x=>x.d.confirmaciones.map(c=>c.fila));
 eq(conf.sort(),[1,3,4,5],'«Confirmar» no envía el aguinaldo como pago de nómina');
 ok(preguntas.some(t=>/Fila 2/.test(t)&&/aguinaldo/.test(t)),'y lo nombra antes de confirmar');
 ok(/1 registrada\(s\) con vinculación pendiente/.test(q('[data-bh-mensaje]').textContent),'el pago con previsión cuenta como registrado: '+q('[data-bh-mensaje]').textContent);
 // Contexto abierto en S38 con un original de S39: no se propone la obligación de S38 aunque el importe sea igual.
 fuentesCtx=F38;archivo.propuesta.records[2]=rec(null,3000);archivo.revision++;archivo.resoluciones=[];
 await box.PLATINUM_IMPORTACION_BANCARIA.abrir({semana:38,archivo_id:'F'});await tick();
 q('[data-bh="resolver"][data-i="2"]').click();await tick();cambia('[data-br-trabajador]','W3');
 eq([q('[data-br-fuente]').value,q('[data-br-fuente]').querySelectorAll('option').length],['',1],'con otro periodo abierto no se propone una obligación de otra semana');
 // «Varios periodos»: el contexto abierto no decide la semana; se ofrece pero no se preselecciona. Quincenal: la quincena del original, no la de la fecha.
 fuentesCtx=[fuente('W3',3000,'NOI:2026:39:W3:NOMINA')];archivo.contexto={...archivo.contexto,semana:null};archivo.revision++;
 await box.PLATINUM_IMPORTACION_BANCARIA.abrir({semana:39,archivo_id:'F'});await tick();q('[data-bh="resolver"][data-i="2"]').click();await tick();cambia('[data-br-trabajador]','W3');
 eq([q('[data-br-fuente]').value,q('[data-br-fuente]').querySelectorAll('option').length],['',2],'en «Varios periodos» la persona elige la obligación');
 fuentesCtx=[{...fuente('W3',3000,'NOI:2026:37:W3:NOMINA',37),desde:'2026-12-01',hasta:'2026-12-15',periodicidad:'QUINCENAL'},{...fuente('W3',3000,'NOI:2026:38:W3:NOMINA',38),desde:'2026-12-16',hasta:'2026-12-31',periodicidad:'QUINCENAL'}];
 archivo.contexto={...archivo.contexto,periodicidad:'QUINCENAL',mes:12,quincena:1};archivo.revision++;
 await box.PLATINUM_IMPORTACION_BANCARIA.abrir({semana:39,archivo_id:'F'});await tick();q('[data-bh="resolver"][data-i="2"]').click();await tick();cambia('[data-br-trabajador]','W3');
 eq(q('[data-br-fuente]').value,'NOI:2026:37:W3:NOMINA','quincenal: transferida el 23, se propone la primera quincena del original');
 // Un pago registrado como parcial o excedente no se anuncia como «No se registró ningún pago».
 fuentesCtx=F;archivo.contexto={...archivo.contexto,periodicidad:'SEMANAL',mes:null,quincena:null,semana:39};archivo.resoluciones=[];archivo.propuesta.records=[rec('W1',1000)];archivo.revision++;resConf='PAGO_PARCIAL';
 await box.PLATINUM_IMPORTACION_BANCARIA.abrir({semana:39,archivo_id:'F'});await tick();q('[data-bh="confirmar"]').click();await tick();
 ok(/^Resultado guardado/.test(q('[data-bh-mensaje]').textContent)&&/1 registrada\(s\) por revisar/.test(q('[data-bh-mensaje]').textContent),'el pago parcial guardado se informa como registrado: '+q('[data-bh-mensaje]').textContent);
 console.log('PASS comprobantes con conciliación NOI guardada: '+n+' comprobaciones (lista sin cierre ni timbrado, aguinaldo separado, resolver en un paso, clave que evoluciona).');
})().catch(e=>{console.error(e);process.exitCode=1;});
