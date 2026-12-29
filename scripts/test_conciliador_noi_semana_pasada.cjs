// Semana pasada con cierre abierto y sin conciliación NOI: subir, leer y guardar su reporte; lo demás sigue en consulta.
// Módulos reales (58–62 y 97) con servidor y lector sintéticos. Datos ficticios; sin navegador ni red.
'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{File}=require('node:buffer'),{parseHTML}=require('linkedom');
const M='../frontend/modulos/',clone=x=>JSON.parse(JSON.stringify(x)),sha=b=>crypto.createHash('sha256').update(Buffer.from(b)).digest('hex');
let n=0;const ok=(x,m)=>{assert.ok(x,m);n++;},igual=(a,b,m)=>{assert.equal(a,b,m);n++;};
const w={id:'w',no_trab:1,nombres:'PERSONA',primer_apellido:'PRUEBA'};
// Respuestas del servidor: la semana distinta de la actual llega en consulta; ESTADO/ABRIR sólo miran el permiso del usuario.
function escenario(op={}){
 const {window,document}=parseHTML('<html><body><main id="scr-app"><section id="conciliador-root"></section></main><div id="modal"></div></body></html>');
 Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._v??this.querySelector('option[selected]')?.getAttribute('value')??'';},set(v){this._v=v;}});
 for(const m of ['58-conciliador-core','59-conciliador-persistencia','61-conciliacion-semanal','97-conciliador-noi-guardado'])delete require.cache[require.resolve(M+m+'.js')];
 window.PLATINUM_CONCILIADOR_CORE=require(M+'58-conciliador-core.js');window.PLATINUM_CONCILIADOR_PERSISTENCIA=require(M+'59-conciliador-persistencia.js');window.PLATINUM_CONCILIACION_SEMANAL=require(M+'61-conciliacion-semanal.js');window.PLATINUM_CONCILIADOR_NOI=require(M+'97-conciliador-noi-guardado.js');
 const s={},escribe=op.escribe!==false,cierre={id:'c37',obra_id:'o',semana:37,periodo:op.periodo||'SEMANAL',estado:op.estado||'BORRADOR',snapshot_sha256:'foto',archivo_noi_sha256:null,snapshot:{empresa_codigo:'PLATINUM',items:[{trabajador_id:'w',numero:1,nombre:'PERSONA PRUEBA',monto:100}]}};
 const almacen=new Map(),archivos=[],srv={cierre,estado:op.sinEstado?null:{id:'e',paso_actual:op.paso||1,revision:1},archivos,imports:0,llamadas:[],falla:{}};
 const filas=(m=100)=>[{trabajador_id:'w',trabajador_numero:1,trabajador_nombre:'PERSONA PRUEBA',tipo_calculo:'NOMINA',monto_platinum:100,monto_noi:m}];
 function original(nombre,contenido,creado){const f=new File([contenido],nombre),ruta='r'+archivos.length;almacen.set(ruta,f);const h=sha(Buffer.from(contenido)),a={id:'orig-'+(archivos.length+1),etapa:1,nombre,mime:f.type,sha256:h,ruta,estado:'LEIDO',revision:1,created_at:creado,propuesta:{tipo:'NOI',hash:h,snapshot_sha256:'foto',rows:filas(),registros:1}};archivos.push(a);return a;}
 for(let i=1;i<=(op.originales??2);i++)original('REPORTE FICTICIO.xlsx','contenido '+i,'2026-12-1'+i+'T15:00:00Z');
 if(op.guardado)cierre.archivo_noi_sha256=archivos[0]?.sha256||'f'.repeat(64);
 const noi=()=>({cero:!!op.cero,guardado:!!cierre.archivo_noi_sha256,filas_guardadas:cierre.archivo_noi_sha256?1:0,reporte_sha256:cierre.archivo_noi_sha256,fotografia_sha256:'foto',diferencias:cierre.archivo_noi_sha256&&!op.cero&&!op.sinDiferencias?1:0,fuente_pendiente:!!op.fuente});
 const resumen=()=>({noi:noi(),personas:[]}),estado=()=>srv.estado||{paso_actual:1,revision:0};
 const detalle=()=>({cierre:clone(cierre),diagnostico:{filas:cierre.archivo_noi_sha256?[{numero:1,nombre:'PERSONA PRUEBA',tipo:'NOMINA',motor:100,noi:99.5}]:[]},versiones:[],pagos:[],cheques:[],flujo:{version_id:'v'}});
 const podados=()=>{const p=[...archivos].reverse().find(a=>a.etapa===1&&a.propuesta?.rows&&!a.propuesta.guardado)?.id;return clone(archivos).map(a=>{if(a.id!==p&&a.propuesta){delete a.propuesta.rows;a.propuesta.resumida=true;}return a;});};
 const semanal=()=>{const actual=op.actual||39,lectura=37!==actual||!escribe;return{obra_id:'o',semana:37,semana_actual:actual,desde:'2026-12-07',hasta:'2026-12-13',modo:37===actual?'ACTUAL':37<actual?'HISTORICO':'FUTURO',solo_lectura:lectura,permisos:{admin:!lectura,escritura:!lectura,aprobar_cierre:!lectura},semanas:[{semana:37,...(op.numeroNOI?{numero_noi:op.numeroNOI}:{})}],cierres:[{...clone(cierre),neto:100}],detalle:detalle(),expediente:{obra_id:'o',cierre_id:'c37',estado:clone(estado()),archivos:podados(),solo_lectura:lectura,resumen:resumen()},personas:[],transferencias:[],cheques:[],alertas:[],...(op.correccion&&lectura&&37<actual&&escribe?{correccion:{escritura:true,admin:!!op.correccion.autorizar,abierta:['BORRADOR','REVISADO'].includes(cierre.estado),autorizar:!!op.correccion.autorizar&&['BORRADOR','REVISADO'].includes(cierre.estado),reabrir:['AUTORIZADO','TIMBRADO','PAGADO'].includes(cierre.estado)}}:{})};};
 const rpc=async(nombre,p)=>{
  if(nombre==='control_conciliacion_semanal'){srv.llamadas.push('SEMANA');if(p.p_semana===39)return{data:{...semanal(),semana:39,modo:'ACTUAL',solo_lectura:false,cierres:[],detalle:null,expediente:null}};if(srv.pausa)await srv.pausa;return{data:semanal()};}
  const a=p.p_accion,j=p.p_datos;srv.llamadas.push(a);if(srv.falla[a]){const m=srv.falla[a];delete srv.falla[a];return{error:{message:m}};}
  if(!escribe&&!['ABRIR','ESTADO','LISTAR'].includes(a))return{error:{message:'Tu usuario sólo puede consultar'}};
  if(a==='ABRIR'||a==='ESTADO'){if(srv.pausaEstado&&srv.imports)await srv.pausaEstado;if(!srv.estado&&escribe)srv.estado={id:'e',paso_actual:1,revision:1};return{data:{obra_id:'o',cierre_id:'c37',estado:clone(estado()),archivos:clone(archivos),resumen:resumen(),solo_lectura:!escribe}};}
  if(a==='ARCHIVO_INICIAR'){const ya=archivos.find(x=>x.etapa===j.etapa&&x.sha256===j.sha256);if(ya)return{data:clone(ya)};const f={id:'orig-'+(archivos.length+1),etapa:j.etapa,nombre:j.nombre,mime:j.mime,sha256:j.sha256,ruta:'n'+archivos.length,estado:'SUBIENDO',revision:1,created_at:'2026-12-22T15:00:00Z'};archivos.push(f);return{data:clone(f)};}
  if(a==='ARCHIVO_FINALIZAR'||a==='PROPUESTA'||a==='ERROR_ARCHIVO'){const f=archivos.find(x=>x.id===j.archivo_id);if(a==='PROPUESTA')assert.equal(j.revision,f.revision);Object.assign(f,{estado:a==='ARCHIVO_FINALIZAR'?'ARCHIVADO':a==='PROPUESTA'?'LEIDO':'ERROR',revision:f.revision+1,...(j.propuesta?{propuesta:clone(j.propuesta)}:{})});return{data:clone(f)};}
  return{error:{message:'Acción no prevista '+a}};
 };
 const avisos=[],confirmaciones=[],acciones=[],$=id=>document.getElementById(id);
 const flow={cargarContexto:()=>{},tablaSaldos:()=>'',tablaSolicitudes:()=>'',call:async a=>{assert.equal(a,'DETALLE');return detalle();},importarNOI:async(st,c)=>{srv.imports++;if(srv.pausaImportar)await srv.pausaImportar;if(srv.falla.IMPORTAR){const m=srv.falla.IMPORTAR;delete srv.falla.IMPORTAR;throw Error(m);}srv.importado={filas:clone(st.rows),sha:st.hash,archivo:st.file.name,cierre:c.id};cierre.archivo_noi_sha256=st.hash;return{filas:st.rows.length,diagnostico:{pendientes:1}};}};
 for(const k of ['preparar','transicion','solicitar','leerRecibos','revisarComprobantes','adoptar'])flow[k]=()=>acciones.push(k);
 window.PLATINUM_FLOWS=flow;
 const box={window,document,File,AbortController,setTimeout,clearTimeout,structuredClone,USER:{id:'u'},OBRA:{id:'o',nombre:'CENTRO FICTICIO'},VIEW:'conciliador',WORKERS:[w],CHEQUES:[],PLATINUM_FLOWS:flow,$,
  sb:{rpc,storage:{from:()=>({upload:async(r,f)=>{almacen.set(r,f);return{};},download:async r=>{if(srv.pausaDescarga)await srv.pausaDescarga;return{data:almacen.get(r)};},createSignedUrl:async()=>({data:{signedUrl:'https://example.test/x'}})})}},
  sha256Hex:async b=>sha(b),esc:v=>String(v??'').replaceAll('<','&lt;'),money:v=>Number(v||0).toFixed(2),ctrlTabla:(h,r)=>'<table>'+r.join('')+'</table>',modal:h=>$('modal').innerHTML=h,closeModal(){},toast:(m,t)=>avisos.push(t+':'+m),confirm:m=>{confirmaciones.push(m);s.alConfirmar?.();return op.confirma!==false;},
  semObra:()=>39,razonSocialEmpresa:()=>'PLATINUM',empresaDeObra:()=>'PLATINUM',puedeEditarTrabajador:()=>escribe,esAdmin:()=>true,fullName:x=>x.nombres,openImportPago(){},openCfdiImport(){},setView(){}};
 // Lector sintético con la misma salida que ctrlLeerArchivoNOI (35): lectura en _CTRLNOI y botones Guardar / Preparar fotografía.
 box.ctrlLeerArchivoNOI=async({files:[f],pasado})=>{s.pasado=pasado;const h=sha(await f.arrayBuffer());window._CTRLNOI={rows:filas(99.5),file:f,hash:h,lector:'AUTOMATICO',registrosNOI:1,finiquitosFuera:['x'],porRevisar:1};$('noi-preview').innerHTML='<button id="noi-save">Guardar conciliación</button>';};
 Object.assign(globalThis,require('./soporte_semana_operativa.cjs'));vm.createContext(Object.assign(box,require('./soporte_semana_operativa.cjs')));for(const p of ['121-guardado-confirmado','60-conciliador-general-stepper','62-conciliador-semanal-interfaz'])vm.runInContext(fs.readFileSync('frontend/modulos/'+p+'.js','utf8'),box);
 const espera=async()=>{for(let i=0;i<25;i++)await new Promise(r=>setImmediate(r));};
 Object.assign(s,{srv,window,$,avisos,confirmaciones,acciones,box,espera,hay:q=>!!document.querySelector(q),texto:id=>$(id)?.textContent||'',
  clic:async q=>{const b=document.querySelector(q);assert.ok(b,'Falta '+q);b.click();await espera();},
  guardar:async()=>{const r=await window.PLATINUM_CONCILIADOR.guardarNOI();await espera();return r;},
  subir:async f=>{const i=$('noi-file');Object.defineProperty(i,'files',{configurable:true,value:[f]});i.onchange();await espera();},
  original,abrir:async()=>{await window.PLATINUM_CONCILIADOR_SEMANAL.abrir(null,37);await espera();}});
 return s;
}
const escrituras=s=>s.srv.llamadas.filter(x=>!['SEMANA','ESTADO','ABRIR','LISTAR'].includes(x));
const soloNOI=(s,m)=>{for(const a of ['preparar','autorizar','reabrir','eliminar-cierre','adoptar','verificar-recibos','timbrado','vincular','confirmar-cheques'])ok(!s.hay('[data-cg="'+a+'"]'),m+': sin botón '+a);};
(async()=>{
 // 1. Recorrido completo: retomar el último de los originales, confirmar y guardar.
 let s=escenario({originales:7});await s.abrir();
 ok(s.texto('conciliador-root').includes('Sólo lectura'),'la semana pasada sigue en consulta');
 ok(s.texto('cs-noi-pendiente').includes('Falta guardar la conciliación NOI de S37')&&s.hay('[data-cs="noi-pasado"]'),'aviso visible con acceso directo');
 ok(s.hay('#noi-file')&&s.texto('cg-panel').includes('Falta guardar la conciliación NOI de S37'),'se puede subir el reporte');soloNOI(s,'antes de guardar');
 igual(escrituras(s).length,0,'abrir la semana no escribe nada');
 const retomar=s.$('noi-preview').querySelector('[data-cg="leer"]');igual(retomar.dataset.id,'orig-7','«Retomar lectura» usa el último original leído');
 await s.clic('#noi-preview [data-cg="leer"]');ok(s.hay('#noi-save'),'la lectura muestra Guardar');igual(s.pasado,true,'el lector sabe que es un periodo pasado');
 await s.clic('[data-cs="noi-pasado"]');ok(s.hay('#noi-save'),'el acceso directo no borra una lectura abierta');
 ok(s.window.PLATINUM_CONCILIADOR.estaCapturando(),'la lectura abierta detiene las recargas automáticas');
 let r=await s.guardar();igual(s.confirmaciones.length,1,'una sola confirmación');
 const c=s.confirmaciones[0];for(const t of ['S37','SEMANAL · 2026-12-07 al 2026-12-13','REPORTE FICTICIO.xlsx','último de 7 reportes','1 registros','99.50','1 diferencia(s)','PENDIENTE'])ok(c.includes(t),'la confirmación explica: '+t);
 ok(r.guardado&&!r.vinculo_pendiente,'guardado y vinculado');igual(s.srv.imports,1,'un solo guardado');igual(s.srv.importado.sha,s.srv.archivos[6].sha256,'se guarda el original elegido');
 ok(s.srv.archivos[6].propuesta.guardado&&!s.srv.archivos[5].propuesta.guardado,'sólo ese original queda como guardado');
 ok(s.avisos.at(-1).includes('Conciliación NOI de S37 guardada')&&s.avisos.at(-1).includes('1 diferencia(s)')&&!s.avisos.at(-1).includes('autorizar'),'el aviso final dice qué quedó');
 ok(!s.hay('#noi-file')&&!s.hay('[data-cg="leer"]')&&!s.hay('#noi-save'),'después de guardar vuelve a consulta');ok(s.$('cs-noi-pendiente').hidden,'se retira el aviso pendiente');
 const guardada=m=>{const t=s.texto('noi-preview');ok(!t.includes('pendiente de guardar')&&t.includes('$99.50')&&t.includes('$0.50'),m+': muestra la comparación guardada, no otro original');};guardada('al guardar');soloNOI(s,'después de guardar');
 await assert.rejects(async()=>{const x=await s.guardar();if(!x)throw Error('sin lectura');},/sin lectura/);n++;igual(s.srv.imports,1,'no se guarda dos veces');
 await s.abrir();ok(!s.hay('#cs-noi-pendiente')&&!s.hay('#noi-file'),'al reabrir ya no se ofrece');guardada('al reabrir');
 // 2. Cancelar la confirmación no guarda y conserva la lectura.
 s=escenario({confirma:false});await s.abrir();await s.clic('#noi-preview [data-cg="leer"]');igual(await s.guardar(),undefined);igual(s.srv.imports,0,'cancelar no guarda');ok(s.hay('#noi-save')&&!s.$('noi-save').disabled,'se puede reintentar');
 // 3. Elegir un original que no es el último se advierte.
 s=escenario({originales:3,confirma:false});await s.abrir();await s.clic('details [data-cg="leer"][data-id="orig-1"]');await s.guardar();ok(s.confirmaciones[0].includes('ATENCIÓN'),'advierte que hay un reporte posterior');
 // 4. Semana pasada sin expediente: subir un archivo nuevo crea el expediente y archiva sólo la etapa 1.
 s=escenario({originales:0,sinEstado:true});await s.abrir();ok(s.texto('cg-panel').includes('Selecciona el reporte final de NOI'),'instrucción sin originales');
 await s.subir(new File(['nuevo reporte'],'NUEVO FICTICIO.xlsx'));igual(s.srv.archivos.length,1,'original archivado');ok(s.hay('#noi-save'),'lectura lista');soloNOI(s,'tras subir');
 r=await s.guardar();ok(r?.guardado&&s.confirmaciones[0].includes('único reporte'),'guarda el archivo nuevo');ok(!s.hay('#noi-file'),'vuelve a consulta');
 // 5. Fallo de vínculo posterior al guardado: repetir completa el vínculo sin volver a confirmar ni importar.
 s=escenario();await s.abrir();await s.clic('#noi-preview [data-cg="leer"]');const rpc0=s.box.sb.rpc;let fallo=true;s.box.sb.rpc=async(a,p)=>{if(p.p_accion==='PROPUESTA'&&p.p_datos.propuesta.guardado&&fallo){fallo=false;return{error:{message:'RED'}};}return rpc0(a,p);};
 r=await s.guardar();ok(r.guardado&&r.vinculo_pendiente,'vínculo pendiente');ok(s.hay('#noi-save'),'conserva Guardar para completar el vínculo');ok(s.avisos.at(-1).includes('antes de salir de esta pantalla'),'pide completarlo antes de salir');ok(s.texto('cg-noi-estado').includes('Conciliación guardada')&&s.$('cg-noi-falta').hidden,'los avisos ya no dicen que falta guardar');
 r=await s.guardar();ok(r.guardado&&!r.vinculo_pendiente,'segundo intento completa el vínculo');igual(s.srv.imports,1,'sin duplicar');igual(s.confirmaciones.length,1,'sin volver a preguntar');
 // 6. Otra persona guardó otro reporte mientras tanto: no se sustituye.
 s=escenario();await s.abrir();await s.clic('#noi-preview [data-cg="leer"]');s.srv.cierre.archivo_noi_sha256='b'.repeat(64);await s.guardar();igual(s.srv.imports,0,'no sustituye el reporte de otra persona');ok(s.avisos.at(-1).includes('ya tiene una conciliación NOI guardada'),'lo explica');
 await s.guardar();igual(s.srv.imports,0,'tampoco al insistir');
 // 7. Sin permiso para cambiar el importe de cheques: el error del servidor se muestra tal cual y nada queda guardado.
 s=escenario();await s.abrir();await s.clic('#noi-preview [data-cg="leer"]');s.srv.falla.IMPORTAR='Sólo personal autorizado cambia el importe de un cheque';await s.guardar();ok(s.avisos.at(-1).includes('Sólo personal autorizado cambia el importe'),'muestra la causa');ok(!s.srv.cierre.archivo_noi_sha256&&s.hay('#noi-save')&&!s.$('noi-save').disabled,'queda sin guardar y reintentable');
 // 8. Sin la opción: ya guardada, cerrada, cuenta de consulta o semana futura.
 for(const [op,m] of [[{guardado:true},'ya guardada'],[{estado:'AUTORIZADO'},'autorizada'],[{estado:'TIMBRADO'},'timbrada'],[{estado:'PAGADO'},'pagada'],[{escribe:false},'cuenta de consulta'],[{actual:36},'semana futura']]){
  s=escenario(op);await s.abrir();ok(!s.hay('#noi-file')&&!s.hay('[data-cg="leer"]')&&!s.hay('#cs-noi-pendiente'),m+': sin opción NOI');soloNOI(s,m);igual(escrituras(s).length,0,m+': sin escrituras');}
 // 9. La semana actual conserva su comportamiento (sin confirmación adicional).
 s=escenario({actual:37});await s.abrir();ok(s.hay('#noi-file')&&s.hay('[data-cg="preparar"]')&&!s.hay('#cs-noi-pendiente'),'semana actual completa');await s.clic('#noi-preview [data-cg="leer"]');igual(s.pasado,false,'el lector usa los textos de la semana en curso');r=await s.guardar();ok(r.guardado,'guarda');igual(s.confirmaciones.length,0,'sin confirmación nueva');
 // 9b. Fuentes con cambios posteriores (como la semana que motivó el cambio): el mensaje no pide acciones imposibles.
 s=escenario({fuente:true});await s.abrir();await s.clic('#noi-preview [data-cg="leer"]');await s.guardar();let m=s.avisos.at(-1);ok(m.includes('guardada y comprobada')&&m.includes('1 diferencia(s)')&&m.includes('no se actualiza desde aquí')&&!m.includes('prepara la fotografía')&&!m.includes('autorizar'),'mensaje posible en un periodo pasado');ok(m.includes('Importar recibos PDF y XML'),'recuerda los recibos pendientes');
 // 9c. Quincena con número de periodo NOI: mismo nombre que el selector y sin prometer recibos que sólo aplican a semanas.
 s=escenario({periodo:'QUINCENAL',numeroNOI:23});await s.abrir();ok(s.texto('cs-noi-pendiente').includes('Periodo NOI 23')&&!s.texto('cs-noi-pendiente').includes('S37'),'aviso con el nombre del selector');await s.clic('#noi-preview [data-cg="leer"]');await s.guardar();ok(s.confirmaciones[0].includes('Periodo NOI 23')&&s.confirmaciones[0].includes('QUINCENAL'),'la confirmación identifica la quincena');ok(!s.avisos.at(-1).includes('recibos'),'sin promesa de recibos en quincena');
 // 9d. Cambiar de paso suelta la lectura: no queda una captura invisible que bloquee otras pantallas.
 s=escenario({confirma:false});await s.abrir();await s.clic('#noi-preview [data-cg="leer"]');await s.guardar();ok(s.window.PLATINUM_CONCILIADOR.estaCapturando(),'cancelar conserva la lectura');await s.clic('[data-paso="3"]');ok(!s.window.PLATINUM_CONCILIADOR.estaCapturando(),'al salir del paso 1 ya no hay captura');await s.clic('[data-paso="1"]');ok(s.$('noi-preview').querySelector('[data-cg="leer"]'),'se puede retomar otra vez');
 // 9e. Otra persona importó un reporte después: la confirmación lo advierte; si llega durante la confirmación, no se guarda.
 s=escenario({confirma:false});await s.abrir();await s.clic('#noi-preview [data-cg="leer"]');s.original('CORREGIDO.xlsx','corregido','2026-12-20T15:00:00Z');await s.guardar();ok(s.confirmaciones[0].includes('ATENCIÓN'),'lista vigente al confirmar');
 s=escenario();await s.abrir();await s.clic('#noi-preview [data-cg="leer"]');s.alConfirmar=()=>{s.alConfirmar=null;s.original('CORREGIDO.xlsx','corregido','2026-12-20T15:00:00Z');};await s.guardar();igual(s.srv.imports,0,'no guarda si llegó otro reporte');ok(s.avisos.at(-1).includes('Se importó otro reporte NOI'),'lo explica');await s.guardar();ok(s.confirmaciones[1].includes('ATENCIÓN')&&s.srv.imports===1,'puede decidir y guardar');
 // 9f. Salir durante el guardado: se avisa que sí quedó guardado.
 s=escenario();await s.abrir();await s.clic('#noi-preview [data-cg="leer"]');let sigue;s.srv.pausaImportar=new Promise(r=>sigue=r);const g=s.window.PLATINUM_CONCILIADOR.guardarNOI();await s.espera();igual(s.srv.imports,1);await s.abrir();sigue();await g;await s.espera();ok(s.avisos.at(-1)?.includes('sí se guardó aunque cambiaste de pantalla'),'no calla un guardado confirmado');
 await s.abrir();ok(!s.hay('#noi-file')&&!s.texto('noi-preview').includes('pendiente de guardar'),'al volver se ve guardada');
 // 9g. Avisos en vivo durante la recarga posterior: no reaparece la opción con datos anteriores.
 s=escenario();await s.abrir();await s.clic('#noi-preview [data-cg="leer"]');await s.guardar();let suelta;s.srv.pausa=new Promise(r=>suelta=r);s.window.PLATINUM_CONCILIADOR_SEMANAL.invalidarDerivados();await new Promise(r=>setTimeout(r,1300));await s.espera();s.window.PLATINUM_CONCILIADOR_SEMANAL.montar();await s.espera();ok(!s.hay('#noi-file'),'durante la recarga no se reabre');suelta();s.srv.pausa=null;await s.espera();ok(!s.hay('#noi-file')&&s.texto('cg-noi-estado').includes('Conciliación guardada'),'al terminar muestra lo guardado');s.window.PLATINUM_CONCILIADOR_SEMANAL.salir();
 // 9h. Salir durante la relectura posterior al guardado: también se avisa que sí se guardó, sin el error contrario.
 s=escenario();await s.abrir();await s.clic('#noi-preview [data-cg="leer"]');let sigueE;s.srv.pausaEstado=new Promise(r=>sigueE=r);const g2=s.window.PLATINUM_CONCILIADOR.guardarNOI();await s.espera();igual(s.srv.imports,1);const antes=s.avisos.length;await s.abrir();sigueE();s.srv.pausaEstado=null;await g2;await s.espera();
 ok(s.avisos.slice(antes).length===1&&s.avisos.at(-1).includes('sí se guardó'),'un solo aviso y es el correcto');
 // 9i. No se cambia de paso con el guardado en curso (ni se pierde la lectura si falla).
 s=escenario();await s.abrir();await s.clic('#noi-preview [data-cg="leer"]');let sigueI;s.srv.pausaImportar=new Promise(r=>sigueI=r);s.srv.falla.IMPORTAR='FALLA DE PRUEBA';const g3=s.window.PLATINUM_CONCILIADOR.guardarNOI();await s.espera();
 for(const p of [3,1]){await s.clic('[data-paso="'+p+'"]');ok(s.avisos.at(-1).includes('Espera a que termine el guardado')&&s.hay('#noi-save'),'paso '+p+' espera al guardado');}sigueI();await g3;await s.espera();ok(s.avisos.at(-1).includes('FALLA DE PRUEBA')&&s.hay('#noi-save')&&!s.$('noi-save').disabled,'tras el fallo se puede reintentar');
 // 9j. Cambiar de paso mientras se descarga el original: sin error técnico ni captura invisible.
 s=escenario();await s.abrir();let sigueD;s.srv.pausaDescarga=new Promise(r=>sigueD=r);await s.clic('#noi-preview [data-cg="leer"]');await s.clic('[data-paso="3"]');sigueD();await s.espera();ok(!s.window.PLATINUM_CONCILIADOR.estaCapturando()&&!s.avisos.length&&s.texto('cg-mensaje').includes('Vuelve al paso 1'),'explica cómo continuar');
 // 9k. Expediente que quedó en otro paso: abrir, cancelar, subir y guardar siempre en el paso 1.
 s=escenario({paso:3});await s.abrir();ok(s.hay('#noi-file'),'abre en el paso 1');await s.clic('#noi-preview [data-cg="leer"]');await s.guardar();ok(s.texto('cg-panel').includes('1. Fotografía y conciliación NOI')&&s.texto('noi-preview').includes('$99.50'),'tras guardar se ve la comparación');
 // 9l. Dejar una lectura abierta y pasar a una semana sin fotografía no bloquea el menú.
 s=escenario();await s.abrir();await s.clic('#noi-preview [data-cg="leer"]');ok(s.window.PLATINUM_CONCILIADOR.estaCapturando());await s.window.PLATINUM_CONCILIADOR_SEMANAL.abrir(null,39);await s.espera();ok(!s.hay('#cg-panel')&&!s.window.PLATINUM_CONCILIADOR.estaCapturando(),'sin captura invisible');
 // 11. Semana terminada que se puede corregir (el servidor lo indica): preparar, sustituir NOI y autorizar en el paso 1; lo demás sigue en consulta.
 const COR={autorizar:true},demas=(s,m)=>{for(const a of ['reabrir','eliminar-cierre','adoptar','verificar-recibos','timbrado','vincular','confirmar-cheques'])ok(!s.hay('[data-cg="'+a+'"]'),m+': sin botón '+a);};
 s=escenario({correccion:COR});await s.abrir();ok(s.texto('cs-seguimiento').includes('todavía se puede corregir')&&s.texto('cs-seguimiento').includes('Falta guardar su reporte NOI')&&!s.hay('#cs-noi-pendiente'),'un solo aviso arriba');ok(s.hay('[data-cg="preparar"]')&&s.hay('#noi-file')&&s.$('cg-panel').querySelector('[data-cg="autorizar"]').hasAttribute('disabled'),'prepara y sube NOI; autorizar espera a que no haya diferencias');demas(s,'por corregir');
 await s.clic('[data-cg="preparar"]');igual(s.acciones.join(),'preparar','prepara');await s.clic('#noi-preview [data-cg="leer"]');await s.guardar();igual(s.srv.imports,1);ok(s.confirmaciones[0].includes('podrás volver a corregirla')&&!s.confirmaciones[0].includes('ya no se sustituye'),'la confirmación dice que se puede corregir');ok(s.avisos.at(-1).includes('1 diferencia(s) por corregir')&&!s.avisos.at(-1).includes('vuelve a consulta'),'el mensaje dice qué sigue');ok(s.hay('#noi-file')&&s.hay('[data-cg="preparar"]'),'sigue abierta para corregir');
 s=escenario({correccion:COR,guardado:true});s.srv.cierre.archivo_noi='ANTERIOR.xlsx';await s.abrir();ok(s.texto('cg-corregir').includes('1 diferencia(s) con NOI'),'explica las dos salidas');await s.subir(new File(['otro reporte'],'CORREGIDO.xlsx'));await s.guardar();igual(s.srv.imports,1,'sustituye el reporte');ok(s.confirmaciones[0].includes('Sustituye el reporte guardado (ANTERIOR.xlsx)'),'avisa que sustituye');
 s=escenario({correccion:COR,guardado:true});await s.abrir();await s.subir(new File(['otro reporte'],'CORREGIDO.xlsx'));s.srv.cierre.archivo_noi_sha256='b'.repeat(64);await s.guardar();igual(s.srv.imports,0,'no pisa el reporte que otra persona acaba de guardar');ok(s.avisos.at(-1).includes('Otra persona guardó otro reporte NOI'),'lo explica');
 s=escenario({correccion:COR,guardado:true,fuente:true,sinDiferencias:true});await s.abrir();ok(s.texto('cs-seguimiento').includes('Algo cambió después')&&s.texto('cg-corregir').includes('Pulsa «Preparar fotografía actual»'),'fotografía por actualizar');
 s=escenario({correccion:COR,guardado:true,cero:true});await s.abrir();ok(!s.$('cg-panel').querySelector('[data-cg="autorizar"]').hasAttribute('disabled')&&s.texto('cg-corregir').includes('ya puedes autorizarla'),'sin diferencias se autoriza');await s.clic('[data-cg="autorizar"]');igual(s.acciones.join(),'transicion');
 s=escenario({correccion:{autorizar:false},guardado:true,cero:true});await s.abrir();ok(!s.hay('[data-cg="autorizar"]')&&s.texto('cg-corregir').includes('falta que la autorice una persona con acceso total'),'captura no autoriza');
 for(const estado of ['AUTORIZADO','TIMBRADO','PAGADO']){s=escenario({correccion:COR,guardado:true,estado});await s.abrir();if(!s.hay('[data-cg="reabrir"]'))await s.clic('[data-paso="1"]');ok(!s.hay('#noi-file')&&!s.hay('[data-cg="preparar"]')&&!s.hay('[data-cg="autorizar"]')&&s.hay('[data-cg="reabrir"]'),estado+': sólo con reapertura');await s.clic('[data-cg="reabrir"]');igual(s.acciones.join(),'solicitar');}
 s=escenario({correccion:COR,escribe:false});await s.abrir();ok(!s.hay('#noi-file')&&!s.hay('[data-cg="preparar"]')&&!s.hay('#cs-seguimiento'),'cuenta de consulta sin cambios');soloNOI(s,'consulta');
 // 10. Servicio de persistencia: la semana pasada nunca queda escribible y sólo admite la etapa 1.
 const {useEstadoConciliacion}=require(M+'59-conciliador-persistencia.js');const base={obra_id:'o',cierre_id:'c',estado:{id:'e',paso_actual:1,revision:1},archivos:[],resumen:{noi:{guardado:false}},solo_lectura:true};let llamadas=[];
 const nuevo=()=>useEstadoConciliacion({context:()=>({obra_id:'o',usuario_id:'u'}),hash:async()=>'h',file:b=>b,storage:{from:()=>({upload:async()=>({})})},rpc:async(_,p)=>{llamadas.push(p.p_accion);return{data:p.p_accion==='ESTADO'||p.p_accion==='ABRIR'?{...clone(base),solo_lectura:false}:{id:'f',etapa:1,estado:'SUBIENDO',ruta:'r',revision:1}};}});
 const f=new File(['x'],'a.xlsx');let p=nuevo();p.adoptar(clone(base));igual((await p.refrescar()).solo_lectura,true,'refrescar no habilita la escritura');await assert.rejects(p.subir(f,1),/consulta/);n++;
 p=nuevo();p.adoptar(clone(base),{noiPasado:true});igual((await p.refrescar()).solo_lectura,true,'tampoco con la excepción');await assert.rejects(p.subir(f,2),/consulta/);n++;await assert.rejects(p.subir(f,3),/consulta/);n++;await p.subir(f,1);ok(llamadas.includes('ARCHIVO_FINALIZAR'),'etapa 1 sí se archiva');
 p.estado().resumen={noi:{guardado:true}};await assert.rejects(p.subir(f,1),/consulta/);n++;
 p=nuevo();p.adoptar(clone(base),{corregir:true});p.estado().resumen={noi:{guardado:true}};await p.subir(f,1);n++;await assert.rejects(p.subir(f,2),/consulta/);n++;await assert.rejects(p.subir(f,3),/consulta/);n++;igual(p.estado().solo_lectura,true,'corregir no abre los demás pasos');
 llamadas=[];await p.paso(3);igual(llamadas.length,0,'cambiar de paso en una semana pasada no escribe');
 p=nuevo();p.adoptar({...clone(base),solo_lectura:false},{noiPasado:true});igual(p.estado().noi_pasado,false,'la excepción sólo existe en consulta');
 console.log('PASS NOI en semana pasada: '+n+' comprobaciones (retomar, subir, confirmar, guardar una vez, vínculo, concurrencia, permisos y resto en consulta). Sin navegador ni red.');
})().catch(e=>{console.error(String(e.stack||e).slice(0,2500));process.exitCode=1;});
