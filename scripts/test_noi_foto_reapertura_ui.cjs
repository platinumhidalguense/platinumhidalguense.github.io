// Botón «Preparar fotografía y volver a comparar» con la reapertura real del cierre: módulos 35, 58–62 y 97 más
// platinum-workflows.js, con servidor sintético y un Excel ficticio. Sin navegador ni red.
'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{File}=require('node:buffer'),{parseHTML}=require('linkedom'),XLSX=require('xlsx-js-style');
const M='../frontend/modulos/',clone=x=>JSON.parse(JSON.stringify(x)),sha=b=>crypto.createHash('sha256').update(Buffer.from(b)).digest('hex');
let n=0;const ok=(x,m)=>{assert.ok(x,m);n++;},igual=(a,b,m)=>{assert.equal(a,b,m);n++;};
const dia=d=>new Date(Date.now()+d*864e5).toISOString().slice(0,10);
const excel=(nombre,extra=[])=>{const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['Clave','Nombre del trabajador','Neto pagado'],[1,'PRUEBA UNO',100],[2,'PRUEBA DOS',0],...extra]),'FICTICIO');return new File([XLSX.write(wb,{type:'buffer',bookType:'xlsx'})],nombre);};
const FIN={trabajador_id:'w2',numero:2,nombre:'PRUEBA DOS',tipo:'FINIQUITO',monto:0,retenciones:0},NOM={trabajador_id:'w1',numero:1,nombre:'PRUEBA UNO',tipo:'NOMINA',monto:100};
function escenario(op={}){
 const {window,document}=parseHTML('<html><body><main id="scr-app"><section id="conciliador-root"></section></main><div id="modal"></div></body></html>');
 Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._v??this.querySelector('option[selected]')?.getAttribute('value')??'';},set(v){this._v=v;}});
 // La ventana sintética comparte globales entre escenarios: cada uno empieza sin módulos ni lectura anteriores.
 for(const k of ['PLATINUM_CONCILIADOR','PLATINUM_CONCILIADOR_SEMANAL','PLATINUM_FLOWS','_CTRL_CIERRE','_CTRLNOI','_CTRLNOI_FOTO'])window[k]=undefined;
 for(const [g,m] of [['CONCILIADOR_CORE','58-conciliador-core'],['CONCILIADOR_PERSISTENCIA','59-conciliador-persistencia'],['CONCILIACION_SEMANAL','61-conciliacion-semanal'],['CONCILIADOR_NOI','97-conciliador-noi-guardado']]){delete require.cache[require.resolve(M+m+'.js')];window['PLATINUM_'+g]=require(M+m+'.js');}
 // Servidor: dos cierres del mismo centro (SEMANAL y QUINCENAL) y su expediente. PREPARAR sustituye la fotografía y su huella.
 const s={},nuevo=(id,periodo)=>({cierre:{id,obra_id:'o',semana:39,periodo,estado:'BORRADOR',snapshot_sha256:'foto-1',archivo_noi_sha256:null,snapshot:{modelo:'FICTICIO',empresa_codigo:'PLATINUM',desde:dia(-3),hasta:dia(3),items:[clone(NOM)]}},estado:{id:'e-'+id,paso_actual:1,revision:1},archivos:[],filas:0,foto:null});
 const srv={bd:{c:nuevo('c','SEMANAL'),q:nuevo('q','QUINCENAL')},llamadas:[],pausa:{},falla:{},preparados:0,importado:null},almacen=new Map(),pasado=!!op.pasado;
 const noi=e=>{const g=!!e.cierre.archivo_noi_sha256&&e.foto===e.cierre.snapshot_sha256;return{guardado:g,cero:g,filas_guardadas:g?e.filas:0,diferencias:0,reporte_sha256:e.cierre.archivo_noi_sha256,fotografia_sha256:e.cierre.snapshot_sha256,fuente_pendiente:false};};
 const resumen=e=>({noi:noi(e),personas:[]}),detalle=e=>({cierre:clone(e.cierre),diagnostico:{filas:[]},versiones:[],pagos:[],cheques:[],saldos:[],solicitudes:[],flujo:{version_id:'v'}});
 const expediente=(e,lectura)=>({obra_id:'o',cierre_id:e.cierre.id,estado:clone(e.estado),archivos:clone(e.archivos),solo_lectura:lectura,resumen:resumen(e)});
 const permisos={admin:true,escritura:true,aprobar_cierre:true,transferencia:false};
 const semanal=id=>({obra_id:'o',semana:39,semana_actual:pasado?41:39,desde:dia(-3),hasta:dia(3),modo:pasado?'HISTORICO':'ACTUAL',solo_lectura:pasado,permisos:pasado?{admin:false,escritura:false,aprobar_cierre:false}:permisos,semanas:[{semana:39}],cierres:Object.values(srv.bd).map(e=>({...clone(e.cierre),neto:100})),detalle:detalle(srv.bd[id]),expediente:expediente(srv.bd[id],pasado),personas:[],transferencias:[],cheques:[],alertas:[]});
 const responder=(nombre,p)=>{
  if(nombre==='control_conciliacion_semanal')return semanal(p.p_cierre||'c');
  if(nombre==='control_noi_sin_servicio'||nombre==='control_identidades_noi_resueltas'||nombre==='control_excepciones_noi')return[];
  const a=p.p_accion,j=p.p_datos,e=srv.bd[j.cierre_id];
  if(nombre==='control_flujo_operar'){
   if(a==='PERMISOS')return permisos;if(a==='APLICAR_CENTAVOS_APROBADOS')return{aplicado:false};if(a==='DETALLE')return detalle(e);
   if(a==='PREPARAR'){srv.preparados++;assert.ok(['BORRADOR','REVISADO'].includes(e.cierre.estado),'nunca se prepara un cierre protegido');e.cierre.snapshot=clone(j.snapshot);e.cierre.snapshot_sha256='foto-'+(srv.preparados+1);return{ok:true};}
   if(a==='IMPORTAR_NOI'){assert.equal(j.revision,e.cierre.snapshot_sha256);srv.importado=clone(j);e.cierre.archivo_noi_sha256=j.sha256;e.foto=j.revision;e.filas=j.filas.length;return{filas:j.filas.length,diagnostico:{pendientes:0}};}
  }
  if(nombre==='control_conciliador_general'){
   if(a==='ABRIR'||a==='ESTADO')return expediente(e,false);
   if(a==='PASO')return Object.assign(e.estado,{paso_actual:j.paso,revision:e.estado.revision+1});
   if(a==='ARCHIVO_INICIAR'){const ya=e.archivos.find(x=>x.sha256===j.sha256);if(ya)return ya;const f={id:'orig-'+(e.archivos.length+1),etapa:j.etapa,nombre:j.nombre,mime:j.mime,sha256:j.sha256,ruta:'r'+almacen.size,estado:'SUBIENDO',revision:1,created_at:new Date().toISOString()};e.archivos.push(f);return f;}
   const f=e.archivos.find(x=>x.id===j.archivo_id);
   if(a==='PROPUESTA')assert.equal(j.revision,f.revision,'revisión vigente del original');
   return Object.assign(f,{estado:{ARCHIVO_FINALIZAR:'ARCHIVADO',PROPUESTA:'LEIDO',ERROR_ARCHIVO:'ERROR'}[a],revision:f.revision+1,...(j.propuesta?{propuesta:clone(j.propuesta)}:{})});
  }
  throw Error('Acción no prevista '+nombre+' '+a);
 };
 const rpc=async(nombre,p)=>{const k=nombre==='control_conciliacion_semanal'?'SEMANA':p.p_accion||nombre;srv.llamadas.push(k);if(srv.pausa[k])await srv.pausa[k];if(srv.falla[k]){const m=srv.falla[k];delete srv.falla[k];return{error:{message:m}};}return{data:clone(responder(nombre,p))};};
 const avisos=[],confirmaciones=[],$=id=>document.getElementById(id);
 const confirm=m=>{confirmaciones.push(m);return op.confirma!==false;};window.confirm=confirm;
 const WORKERS=[{id:'w1',obra_id:'o',no_trab:1,primer_apellido:'PRUEBA',nombres:'UNO'},{id:'w2',obra_id:'o',no_trab:2,primer_apellido:'PRUEBA',nombres:'DOS',estatus:'BAJA',fecha_baja:dia(0),monto_finiquito:0}];
 const box={window,document,File,AbortController,setTimeout,clearTimeout,structuredClone,crypto:{subtle:{digest:async(_,b)=>Uint8Array.from(Buffer.from(sha(b),'hex')).buffer}},ArrayBuffer,Uint8Array,TextEncoder,XLSX,console,USER:{id:'u',email:'ficticio@test.invalid'},OBRA:{id:'o',nombre:'CENTRO FICTICIO'},OBRAS:[{id:'o',nombre:'CENTRO FICTICIO'}],VIEW:'conciliador',WORKERS,CHEQUES:[],CIERRES:[],$,
  sb:{rpc,storage:{from:()=>({upload:async(r,f)=>{almacen.set(r,f);return{};},download:async r=>({data:almacen.get(r)})})}},
  sha256Hex:async b=>sha(b),esc:v=>String(v??'').replaceAll('<','&lt;'),money:v=>Number(v||0).toFixed(2),redondearCentavos:x=>Math.round(Number(x)*100)/100,finTransDe:()=>false,IA_BANNER:'',
  proyCargarHistoricos:async()=>[],proyFiniquitosSemana:p=>p.filter(w=>w.fecha_baja),
  modal:h=>$('modal').innerHTML=h,closeModal(){},toast:(m,t)=>avisos.push(t+':'+m),confirm,semObra:()=>39,razonSocialEmpresa:()=>'PLATINUM',empresaDeObra:()=>'PLATINUM',puedeEditarTrabajador:()=>true,esAdmin:()=>true,openImportPago(){},openCfdiImport(){},setView(){}};
 box.today=()=>dia(0);vm.createContext(box);
 // Mismo orden que la plataforma: 35 y stepper; el conciliador semanal es opcional; el flujo integrado al final.
 for(const p of ['35-centro-control','115-contexto-archivo-noi','60-conciliador-general-stepper',...(op.semanal===false?[]:['62-conciliador-semanal-interfaz'])])vm.runInContext(fs.readFileSync('frontend/modulos/'+p+'.js','utf8'),box,{filename:p});
 vm.runInContext(fs.readFileSync('platinum-workflows.js','utf8'),Object.assign(box,{Intl,Date}),{filename:'platinum-workflows'});
 const flow=window.PLATINUM_FLOWS||box.PLATINUM_FLOWS;window.PLATINUM_FLOWS=box.PLATINUM_FLOWS=flow;
 let capturas=0;
 flow.configure({context:()=>({sb:box.sb,obra:box.OBRA,workers:WORKERS,empresaNombre:'PLATINUM'}),$,esc:box.esc,money:box.money,table:box.ctrlTabla,modal:box.modal,toast:box.toast,fullName:w=>w.nombres,reload:async()=>{},
  // Captura sintética: como la real, se detiene si cambió el centro. op.sinFiniquito: la fuente no lo incorpora.
  capture:async(semana,periodo)=>{capturas++;const o=box.OBRA;if(srv.pausa.CAPTURA)await srv.pausa.CAPTURA;if(box.OBRA?.id!==o.id)throw Error('Selecciona un centro.');return{semana,periodo,snapshot:{modelo:'FICTICIO',empresa_codigo:'PLATINUM',desde:dia(-3),hasta:dia(3),items:[clone(NOM),...(op.sinFiniquito?[]:[clone(FIN)])]}};}});
 const espera=async()=>{for(let i=0;i<40;i++)await new Promise(r=>setImmediate(r));};
 Object.assign(s,{srv,window,box,$,avisos,confirmaciones,espera,capturas:()=>capturas,hay:q=>!!document.querySelector(q),texto:id=>$(id)?.textContent||'',veces:a=>srv.llamadas.filter(x=>x===a).length,
  pausar:k=>{let sigue;srv.pausa[k]=new Promise(r=>sigue=r);return()=>{delete srv.pausa[k];sigue();};},
  clic:async q=>{const b=document.querySelector(q);assert.ok(b,'Falta '+q);b.click();await espera();},
  subir:async f=>{const i=$('noi-file');assert.ok(i,'Falta el selector del reporte');Object.defineProperty(i,'files',{configurable:true,value:[f]});i.onchange();await espera();},
  // Ejecuta el onclick del botón tal como está en la pantalla.
  foto:()=>{const b=$('noi-foto');assert.ok(b,'Falta el botón de preparar');return vm.runInContext(b.getAttribute('onclick'),box);},
  guardar:async()=>{const r=await window.PLATINUM_CONCILIADOR.guardarNOI();await espera();return r;},
  abrir:async(id='c')=>{await(op.semanal===false?flow.abrirCierre(id):window.PLATINUM_CONCILIADOR_SEMANAL.cierre(id));await espera();}});
 return s;
}
const leida=async(op,archivo=excel('REPORTE FICTICIO.xlsx'))=>{const s=escenario(op);await s.abrir();await s.subir(archivo);return s;};
(async()=>{
 for(const semanal of [true,false]){
  const m=semanal?'con conciliador semanal':'sin conciliador semanal';
  // 1. Recorrido completo: leer, preparar, releer el mismo archivo y guardar.
  let s=await leida({semanal});
  ok(s.hay('#noi-foto')&&/SIN[_ ]PLATINUM/.test(s.texto('noi-preview')),m+': el finiquito cero falta en la fotografía');
  await s.foto();await s.espera();
  igual(s.srv.preparados,1,m+': prepara la fotografía · '+s.avisos.join(' | '));
  ok(!s.avisos.some(a=>a.includes('Cambió')),m+': sin aviso de cambio de contexto');
  ok(s.hay('#noi-save')&&s.texto('noi-preview').includes('REPORTE FICTICIO.xlsx'),m+': la lectura del mismo archivo sigue en pantalla');
  ok(!s.hay('#noi-foto')&&!/SIN[_ ]PLATINUM/.test(s.texto('noi-preview'))&&s.texto('noi-preview').includes('FINIQUITO NETO $0'),m+': comparada con la fotografía nueva');
  const e=s.srv.bd.c;igual(e.archivos.length,1,m+': no duplica el original');igual(e.archivos[0].propuesta.snapshot_sha256,'foto-2',m+': la comparación queda ligada a la fotografía nueva');
  igual(s.window._CTRL_CIERRE.snapshot_sha256,'foto-2',m+': el cierre abierto es el actualizado');igual(s.confirmaciones.length,1,m+': una sola confirmación');
  const r=await s.guardar();ok(r?.guardado&&!r.vinculo_pendiente,m+': la lectura renovada se puede guardar · '+s.avisos.at(-1));
  igual(s.srv.importado.revision,'foto-2',m+': guarda contra la fotografía nueva');ok(s.srv.importado.filas.some(f=>f.trabajador_id==='w2'&&f.tipo_calculo==='FINIQUITO'&&f.monto_platinum===0),m+': con el desglose del finiquito');
  // 2. Doble clic: una sola preparación y una sola confirmación.
  s=await leida({semanal});await Promise.all([s.foto(),s.foto()]);await s.espera();igual(s.srv.preparados,1,m+': doble clic, una preparación');igual(s.confirmaciones.length,1,m+': doble clic, una confirmación');ok(s.hay('#noi-save'),m+': y termina la comparación');
  // 3. Cancelar no consulta ni cambia nada.
  s=await leida({semanal,confirma:false});const antes=s.srv.llamadas.length;await s.foto();igual(s.srv.llamadas.length,antes,m+': cancelar no llama al servidor');ok(s.hay('#noi-foto'),m+': cancelar conserva la lectura');
  // 4. Otra persona cerró el periodo después de abrirlo: no se prepara y la lectura no se pierde.
  for(const estado of ['AUTORIZADO','TIMBRADO','PAGADO']){s=await leida({semanal});s.srv.bd.c.cierre.estado=estado;await s.foto();await s.espera();igual(s.srv.preparados,0,m+': no toca un cierre '+estado);ok(s.avisos.at(-1).includes('reapertura')&&s.hay('#noi-foto'),m+': explica '+estado+' y conserva la lectura');}
  // 5. Cambio de centro durante la preparación.
  s=await leida({semanal});let sigue=s.pausar('CAPTURA'),f=s.foto();await s.espera();s.box.OBRA={id:'otra',nombre:'OTRO CENTRO'};sigue();await f;await s.espera();
  igual(s.srv.preparados,0,m+': cambió el centro, no prepara');ok(s.avisos.some(a=>a.includes('Cambió el centro o el cierre')),m+': cambió el centro, lo explica');igual(s.veces('PROPUESTA'),1,m+': cambió el centro, no relee');
  // 6. La preparación falla en el servidor: se informa, la lectura sigue y se puede reintentar.
  s=await leida({semanal});s.srv.falla.PREPARAR='FALLA DE PRUEBA';await s.foto();await s.espera();ok(s.avisos.some(a=>a.includes('FALLA DE PRUEBA'))&&s.avisos.at(-1).includes('no se ha aplicado'),m+': informa la falla');ok(s.hay('#noi-foto')&&!s.$('noi-foto').disabled,m+': se puede reintentar');
  await s.foto();await s.espera();ok(s.srv.preparados===1&&!s.hay('#noi-foto')&&s.hay('#noi-save'),m+': el reintento termina');
  // 7. La fuente no incorpora el finiquito: no anuncia éxito.
  s=await leida({semanal,sinFiniquito:true});await s.foto();await s.espera();ok(s.avisos.at(-1).includes('no se ha aplicado'),m+': no anuncia éxito si sigue faltando');
  // 8. Otra persona ya había preparado la fotografía: sólo se vuelve a comparar.
  s=await leida({semanal});Object.assign(s.srv.bd.c.cierre,{snapshot_sha256:'foto-ajena',snapshot:{...s.srv.bd.c.cierre.snapshot,items:[NOM,FIN]}});await s.foto();await s.espera();igual(s.srv.preparados,0,m+': no repite una preparación ya hecha');ok(!s.hay('#noi-foto')&&s.hay('#noi-save')&&s.srv.bd.c.archivos[0].propuesta.snapshot_sha256==='foto-ajena',m+': compara con la fotografía vigente');
  // 9. Elegir otro reporte mientras se prepara: queda archivado, sin mezclar lecturas.
  s=await leida({semanal});sigue=s.pausar('CAPTURA');f=s.foto();await s.espera();await s.subir(excel('OTRO FICTICIO.xlsx',[[3,'PRUEBA TRES',5]]));ok(s.avisos.at(-1)?.includes('Espera a que termine de prepararse la fotografía'),m+': pide esperar');sigue();await f;await s.espera();
  const [a,b]=s.srv.bd.c.archivos;ok(a.propuesta.snapshot_sha256==='foto-2'&&a.propuesta.rows.length===2&&b.estado==='ARCHIVADO'&&!b.propuesta,m+': cada original conserva su lectura');
 }
 // 10. Pasar a otro cierre del centro antes de preparar: no se prepara ninguno.
 let s=await leida();let sigue=s.pausar('DETALLE'),f=s.foto();await s.espera();await s.abrir('q');igual(s.window._CTRL_CIERRE.id,'q');sigue();await f;await s.espera();
 igual(s.srv.preparados,0,'cambió el cierre: no prepara');ok(s.avisos.at(-1).includes('Cambió el centro o el cierre')&&s.window._CTRL_CIERRE.id==='q'&&!s.hay('#noi-save'),'cambió el cierre: no lleva el archivo a otro periodo');
 // 11. La recarga posterior falla: la fotografía ya quedó preparada y se reabre una vez más para comparar.
 s=await leida();s.srv.falla.SEMANA='RED DE PRUEBA';await s.foto();await s.espera();ok(s.srv.preparados===1&&s.hay('#noi-save')&&!s.hay('#noi-foto'),'recupera la recarga fallida');
 // 12. Los avisos en vivo de la propia preparación no borran la lectura renovada.
 s=await leida();await s.foto();s.window.PLATINUM_CONCILIADOR_SEMANAL.invalidarDerivados();await new Promise(r=>setTimeout(r,1300));await s.espera();ok(s.hay('#noi-save'),'la lectura renovada detiene la recarga automática');s.window.PLATINUM_CONCILIADOR_SEMANAL.salir();
 // 13. Periodo pasado: no se ofrece el botón.
 s=await leida({pasado:true});ok(s.hay('#noi-save')&&!s.hay('#noi-foto')&&s.texto('noi-preview').includes('no se actualiza desde aquí'),'periodo pasado sin botón');
 console.log('PASS preparar fotografía desde NOI con reapertura real: '+n+' comprobaciones (con y sin conciliador semanal, guardar después, doble clic, cierres protegidos, cambio de centro o cierre, fallas y periodo pasado). Sin navegador ni red.');
})().catch(e=>{console.error(String(e.stack||e).slice(0,2500));process.exitCode=1;});
