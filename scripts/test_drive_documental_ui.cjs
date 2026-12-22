// «Documentos de Drive (sólo lectura)» (106-documentos-drive.js): el módulo real contra las RPC reales en PostgreSQL (PGlite),
// después de sincronizar un Drive simulado con el conector real. DOM sintético (linkedom), datos ficticios, sin red.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {parseHTML}=require('linkedom'),XLSX=require('xlsx-js-style'),JSZip=require('jszip'),{DOMParser}=require('linkedom');
const {W,RAIZ,crearBase,servicio,como,USUARIOS}=require('./soporte_drive_pg.cjs');
const {crearDriveSimulado,CARPETA}=require('./soporte_drive_simulado.cjs');
const F=path.join(__dirname,'../supabase/functions/drive-lectura/');
const fuente=fs.readFileSync(path.join(__dirname,'../frontend/modulos/106-documentos-drive.js'),'utf8');
let n=0;const ok=(c,m)=>{assert(c,m);n++;};
const SIG={drive_panel:{p_conexion:'uuid'},drive_elementos_listar:{p_conexion:'uuid',p_filtros:'jsonb',p_limite:'int',p_despues:'text'},
 drive_elemento_detalle:{p_conexion:'uuid',p_file:'text'},drive_operar:{p_conexion:'uuid',p_accion:'text',p_datos:'jsonb'}};
const SELLO='QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVphYmNkZWZnaGlqa2xtbm9wcXJzdHV2d3h5eg==';
const pdf=(...p)=>'%PDF-SIMULADO\n'+JSON.stringify(p.map(l=>l.map((t,i)=>[60,780-i*15,t])));
const getDocumentProxy=async b=>{const pg=JSON.parse(Buffer.from(b).toString('utf8').slice(14));
 return {numPages:pg.length,destroy:async()=>{},getPage:async i=>({getTextContent:async()=>({items:pg[i-1].map(([x,y,t])=>({str:t,transform:[1,0,0,10,x,y],width:t.length*5}))})})};};
const esperar=async(cond,m)=>{for(let i=0;i<200;i++){if(await cond())return;await new Promise(r=>setTimeout(r,10));}assert.fail('tiempo agotado: '+m);};

(async()=>{
 const {crearClienteDrive}=await import(F+'drive-api.js'),{crearSincronizador}=await import(F+'sincronizador.js');
 const {crearClasificador}=await import(F+'clasificador.js'),{crearLectoresContenido}=await import(F+'lectores-contenido.js'),{lector,contexto}=await import(F+'lectores.generado.js');
 const {db,con}=await crearBase();try{
 const q=async(s,p=[])=>(await db.query(s,p)).rows;

 // ── Sincronización real contra un Drive simulado pequeño (con dos fichas candidatas para un vínculo ambiguo).
 const {privateKey,publicKey}=crypto.generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
 const d=crearDriveSimulado({llavePublica:publicKey});
 d.agregar({id:RAIZ,name:'RAIZ',parents:['MIUNIDAD_0123456789abcde'],mimeType:CARPETA});
 d.agregar({id:'NOMINAS_0123456789abcdef',name:'NOMINAS',parents:[RAIZ],mimeType:CARPETA});
 d.agregar({id:'RECIBO_0123456789abcdefg',name:'recibo <b>w2</b>.pdf',parents:['NOMINAS_0123456789abcdef'],mimeType:'application/pdf',contenido:pdf(['RECIBO DE NOMINA','RFC del emisor: EMP010101AB1',
  'CURP: PUDB810202HDFXXX02','Del 04/05/2026 al 10/05/2026','Total percepciones: 1,050.00','Total deducciones: 100.00','Neto pagado: 950.00',
  'Folio fiscal: bbbbbbbb-1111-2222-3333-444444444444','Sello digital del SAT: '+SELLO,'Cadena Original del complemento'])});
 d.agregar({id:'CONTRATO_0123456789abcde',name:'contrato daniel.pdf',parents:[RAIZ],mimeType:'application/pdf',contenido:pdf(['CONTRATO INDIVIDUAL DE TRABAJO','CURP: PUCD850505HDFXXX05'])});
 d.agregar({id:'ESCANEO_0123456789abcdef',name:'escaneo.pdf',parents:[RAIZ],mimeType:'application/pdf',contenido:pdf([])});
 for(let i=0;i<55;i++)d.agregar({id:('VARIOS'+String(i).padStart(3,'0')+'_0123456789abcdefgh').slice(0,24),name:`zz otro ${String(i).padStart(2,'0')}.pdf`,parents:[RAIZ],mimeType:'application/pdf',
  contenido:pdf(['Documento ficticio sin relacion '+i+' con texto suficiente para tener capa de texto'])});
 d.compartir(RAIZ);
 const lectores=crearLectoresContenido({getDocumentProxy,XLSX,JSZip,contexto});
 const clasificador=crearClasificador({lector,contexto,DOMParser,...lectores});
 const drive=crearClienteDrive({fetch:d.fetch,credenciales:{client_email:'lector@prueba-ficticia.iam.gserviceaccount.com',private_key:privateKey},esperar:async()=>{}});
 const llamadas=[];const drive2=crearClienteDrive({fetch:d.fetch,credenciales:{client_email:'lector@prueba-ficticia.iam.gserviceaccount.com',private_key:privateKey},esperar:async()=>{},registrar:l=>llamadas.push(l)});
 for(let i=0;i<4;i++)await crearSincronizador({drive:i?drive:drive2,servicio:(a,x)=>servicio(db,a,x),clasificador,tamPagina:20,lote:25}).correr(con,{verificarSiempre:i===0});
 await servicio(db,'LLAMADAS',{conexion:con,corrida:'ui',llamadas});
 const antes=d.instantanea();

 // ── Contexto del navegador: sb.rpc va a PostgreSQL como el usuario de la sesión.
 function navegador(uid){
  const {document}=parseHTML('<!doctype html><html><body><div id="modals"></div><div id="toasts"></div></body></html>');
  const ctx={console,Date,Math,Number,String,Array,Object,Set,Map,JSON,Promise,Error,RegExp,isNaN,parseInt,document,avisos:[],invocaciones:[],rpcs:[]};
  ctx.globalThis=ctx;ctx.window=ctx;ctx.confirm=()=>true;
  ctx.esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  ctx.toast=(m,c)=>ctx.avisos.push([m,c]);
  ctx.modal=html=>{document.getElementById('modals').innerHTML=`<div class="overlay"><div class="modal lg">${html}</div></div>`;};
  ctx.modal2=html=>{const dv=document.createElement('div');dv.className='overlay';dv.innerHTML=`<div class="modal lg">${html}</div>`;document.getElementById('modals').appendChild(dv);};
  ctx.closeModal=()=>{document.getElementById('modals').innerHTML='';};
  ctx.closeModal2=()=>{const o=document.querySelectorAll('.overlay');if(o.length>1)o[o.length-1].remove();};
  ctx.sb={async rpc(fn,args){
    ctx.rpcs.push(fn);const sig=SIG[fn];if(!sig)return {data:null,error:{message:'función no permitida'}};
    const nombres=Object.keys(args),sql=`select public.${fn}(${nombres.map((k,i)=>`${k}=>$${i+1}::${sig[k]}`).join(',')}) r`;
    const vals=nombres.map(k=>sig[k]==='jsonb'?JSON.stringify(args[k]??{}):args[k]);
    await como(db,uid);try{return {data:(await db.query(sql,vals)).rows[0].r,error:null};}catch(e){return {data:null,error:{message:e.message,code:e.code}};}finally{await como(db,undefined);}
   },
   functions:{invoke:async(nombre,o)=>{ctx.invocaciones.push([nombre,o.body]);return {data:{aceptado:true},error:null};}}};
  vm.createContext(ctx);vm.runInContext(fuente,ctx,{filename:'106-documentos-drive.js'});
  return ctx;
 }
 const texto=ctx=>ctx.document.getElementById('modals').textContent.replace(/\s+/g,' ');
 const sel=(ctx,s)=>ctx.document.querySelector(s),todos=(ctx,s)=>[...ctx.document.querySelectorAll(s)];
 // linkedom: «value» de input/select se fija por atributo.
 const fijar=(el,v)=>{if(el.tagName==='SELECT'){for(const o of el.querySelectorAll('option'))o.toggleAttribute('selected',o.getAttribute('value')===v);}else el.setAttribute('value',v);};

 // ── Administrador: resumen, cobertura, estados, llamadas y cero escrituras.
 const A=navegador(USUARIOS.vip);
 await A.PLATINUM_DRIVE_DOCUMENTAL.abrir();
 let t=texto(A);
 ok(/Documentos de Drive · sólo lectura/.test(t)&&/Sincronizada/.test(t)&&/Mi unidad/.test(t),'resumen con estado y unidad');
 ok(/Sólo lectura · drive\.readonly/.test(t),'alcance de sólo lectura visible');
 ok(/Operaciones de escritura en Drive \(24 h\)\s*0(?!\d)/.test(t)&&/Llamadas a Drive \(24 h\)/.test(t),'llamadas registradas y cero escrituras');
 ok(/Intentos bloqueados antes de Drive \(24 h\)\s*0(?!\d)/.test(t)&&/Emparejamientos fallidos \(7 días\)\s*0(?!\d)/.test(t),'intentos bloqueados y emparejamientos fallidos a la vista');
 ok(/Elementos\s*59(?!\d)/.test(t)&&/Carpetas\s*1(?!\d)/.test(t),'cobertura del inventario');
 ok(/Requiere lectura visual/.test(t)&&/Vinculado a ficha/.test(t),'estados de lectura y vínculo separados');
 ok(!sel(A,'[data-dd-guia]'),'sin guía de autorización cuando ya hay acceso');
 ok(t.includes('lector@prueba-ficticia'),'identidad de lectura visible sólo para administrador');

 // Matriz de clasificación.
 sel(A,'[data-dd-vista="matriz"]').onclick();
 t=texto(A);ok(/Matriz de clasificación/.test(t)&&/Recibo de nómina/.test(t)&&/Registro patronal/.test(t)&&/Existente/.test(t)&&/Nuevo/.test(t),'matriz con niveles, módulos y estado');

 // Archivos: paginación en el servidor y filtros.
 sel(A,'[data-dd-vista="archivos"]').onclick();
 await esperar(()=>todos(A,'[data-dd-file]').length>0,'lista');
 ok(todos(A,'[data-dd-file]').length===50&&sel(A,'[data-dd-mas]'),'primera página de 50 con «Cargar más»');
 sel(A,'[data-dd-mas]').onclick();
 await esperar(()=>todos(A,'[data-dd-file]').length===59,'segunda página');
 ok(!sel(A,'[data-dd-mas]'),'sin más páginas');
 ok(texto(A).includes('recibo <b>w2</b>.pdf')&&!A.document.querySelector('#dd-lista b b'),'nombres de Drive escapados (sin HTML inyectado)');
 fijar(sel(A,'#dd-texto'),'contrato');sel(A,'[data-dd-buscar]').onclick();
 await esperar(()=>todos(A,'[data-dd-file]').length===1,'filtro por texto');
 ok(sel(A,'[data-dd-file]').getAttribute('data-dd-file')==='CONTRATO_0123456789abcde','filtro por nombre o ruta');
 fijar(sel(A,'#dd-texto'),'');fijar(sel(A,'#dd-lect'),'REQUIERE_VLM');sel(A,'[data-dd-buscar]').onclick();
 await esperar(()=>todos(A,'[data-dd-file]').length===1&&sel(A,'[data-dd-file]').getAttribute('data-dd-file')==='ESCANEO_0123456789abcdef','filtro por lectura');n++;

 // ── Contador: detalle con procedencia, vínculo ambiguo y propuestas.
 const C=navegador(USUARIOS.contador);
 await C.PLATINUM_DRIVE_DOCUMENTAL.abrir();
 ok(!texto(C).includes('lector@prueba-ficticia')&&!sel(C,'[data-dd-op]'),'sin identidad ni botones de administración para no administradores');
 sel(C,'[data-dd-vista="archivos"]').onclick();
 await esperar(()=>todos(C,'[data-dd-file]').length>0,'lista contador');
 const fila=todos(C,'[data-dd-file]').find(x=>x.getAttribute('data-dd-file')==='RECIBO_0123456789abcdefg');fila.onclick();
 await esperar(()=>sel(C,'[data-dd-detalle]'),'detalle');
 t=texto(C);
 ok(/Datos leídos y su procedencia/.test(t)&&/cfdi_uuid/.test(t)&&/pág\. 1/.test(t)&&/PLATINUM_CAMPOS_RECIBO\.leer/.test(t)&&/Folio fiscal/.test(t),'procedencia: página, fragmento y lector');
 ok(/MISMO_CFDI/.test(t)&&/PRUEBA DOS BETO/.test(t),'vínculo con la ficha por UUID');
 ok(/Discrepancia con PLATINUM/.test(t)&&/950/.test(t)&&/900/.test(t),'neto distinto como propuesta con ambos valores');
 const enlace=sel(C,'[data-dd-detalle] a[target="_blank"]');ok(enlace&&/^https:\/\/drive\.google\.com\//.test(enlace.getAttribute('href'))&&enlace.getAttribute('rel')==='noopener noreferrer','enlace a Drive (no público, requiere acceso)');
 const pid=sel(C,'[data-dd-revisar]').getAttribute('data-dd-revisar');sel(C,'[data-dd-revisar]').onclick();
 await esperar(async()=>(await q(`select estado from platinum_internal.drive_propuestas where id=$1`,[pid]))[0].estado==='REVISADA','revisar');n++;
 ok(Number((await q(`select nomina_neto from public.documentos where id='40000000-0000-4000-8000-0000000000d5'`))[0].nomina_neto)===900,'revisar una propuesta no cambia PLATINUM');
 // Vínculo ambiguo (dos fichas con la misma CURP): elegir la ficha.
 C.closeModal();await C.PLATINUM_DRIVE_DOCUMENTAL.abrir();sel(C,'[data-dd-vista="archivos"]').onclick();
 await esperar(()=>todos(C,'[data-dd-file]').length>0,'lista 2');
 todos(C,'[data-dd-file]').find(x=>x.getAttribute('data-dd-file')==='CONTRATO_0123456789abcde').onclick();
 await esperar(()=>sel(C,'[data-dd-elegir]'),'candidatos');
 ok(todos(C,'[data-dd-cand] option').length===2&&/Vínculo ambiguo/.test(texto(C)),'vínculo ambiguo con dos fichas candidatas');
 fijar(sel(C,'[data-dd-cand]'),W.w5b);sel(C,'[data-dd-elegir]').onclick();
 await esperar(async()=>(await q(`select count(*)::int n from platinum_internal.drive_asociaciones where file_id='CONTRATO_0123456789abcde' and estado='VIGENTE' and criterio='MANUAL' and trabajador_id=$1`,[W.w5b]))[0].n===1,'elegir');n++;
 ok((await q(`select count(*)::int n from platinum_internal.drive_reparaciones where file_id='CONTRATO_0123456789abcde' and fuente='USUARIO'`))[0].n===1,'la elección queda en la bitácora de reparaciones');
 // Reintentar lectura (escaneo) con permiso de escritura.
 C.closeModal();await C.PLATINUM_DRIVE_DOCUMENTAL.abrir();sel(C,'[data-dd-vista="archivos"]').onclick();
 await esperar(()=>todos(C,'[data-dd-file]').length>0,'lista 3');
 todos(C,'[data-dd-file]').find(x=>x.getAttribute('data-dd-file')==='ESCANEO_0123456789abcdef').onclick();
 await esperar(()=>sel(C,'[data-dd-reintentar]'),'reintentar');sel(C,'[data-dd-reintentar]').onclick();
 await esperar(async()=>(await q(`select lectura from platinum_internal.drive_elementos where file_id='ESCANEO_0123456789abcdef'`))[0].lectura==='EN_COLA','en cola');n++;

 // ── Consulta restringida a un centro: sin botones de escritura; sin fichas de otros centros.
 const R=navegador(USUARIOS.restringido);
 await R.PLATINUM_DRIVE_DOCUMENTAL.abrir();sel(R,'[data-dd-vista="archivos"]').onclick();
 await esperar(()=>todos(R,'[data-dd-file]').length>0,'lista restringida');
 ok(!todos(R,'[data-dd-file]').some(x=>x.getAttribute('data-dd-file')==='CONTRATO_0123456789abcde'),'el contrato vinculado a otro centro no aparece');
 todos(R,'[data-dd-file]').find(x=>x.getAttribute('data-dd-file')==='RECIBO_0123456789abcdefg').onclick();
 await esperar(()=>sel(R,'[data-dd-detalle]'),'detalle restringido');
 ok(!sel(R,'[data-dd-revisar]')&&!sel(R,'[data-dd-reintentar]')&&!sel(R,'[data-dd-elegir]'),'consulta sin acciones de escritura');

 // ── Portal de contratos: sin acceso.
 const K=navegador(USUARIOS.contratos);await K.PLATINUM_DRIVE_DOCUMENTAL.abrir();
 ok(/No tienes permiso/.test(texto(K))&&!sel(K,'[data-dd-resumen]'),'usuario de contratos no ve el panel');

 // ── Administrador: verificar y sincronizar piden a la función (servidor), nunca a Drive desde el navegador; pausa.
 sel(A,'[data-dd-vista="resumen"]').onclick();
 sel(A,'[data-dd-op="SINCRONIZAR"]').onclick();await esperar(()=>A.invocaciones.length===1,'invocar');
 ok(A.invocaciones[0][0]==='drive-lectura'&&A.invocaciones[0][1].accion==='SINCRONIZAR'&&A.invocaciones[0][1].conexion===con&&Object.keys(A.invocaciones[0][1]).length===2,'sincronizar: sólo acción y conexión');
 await esperar(()=>sel(A,'[data-dd-op="PAUSAR"]'),'botón pausa');sel(A,'[data-dd-op="PAUSAR"]').onclick();
 await esperar(async()=>(await q('select pausada from platinum_internal.drive_conexiones'))[0].pausada===true&&sel(A,'[data-dd-op="REANUDAR"]'),'pausa');n++;
 ok(/En pausa/.test(texto(A)),'estado de pausa visible');
 sel(A,'[data-dd-op="REANUDAR"]').onclick();await esperar(async()=>(await q('select pausada from platinum_internal.drive_conexiones'))[0].pausada===false,'reanudar');n++;

 // ── Dos carpetas: selector, razones sociales, propuestas por asunto, documento de un tercero y listas largas acortadas.
 const con2=(await q(`insert into platinum_internal.drive_conexiones(nombre,carpeta_raiz,empresa_codigo,empresas_adicionales) values ('Segunda <i>carpeta</i>','RAIZDOS_0123456789abcdef','PLATINUM','{JIRE}') returning id`))[0].id;
 {
  const srv=(a,x)=>servicio(db,a,{conexion:con2,...x}),campo=(c,v)=>({campo:c,valor:v,metodo:'HOJA',lector:'prueba',confianza:0.95,validacion:'VALIDADO',pagina:null,seccion:'Hoja',fragmento:'f'});
  await srv('VERIFICADA',{identidad:'lector@prueba-ficticia.iam.gserviceaccount.com',unidad_tipo:'MI_UNIDAD'});await srv('INVENTARIO_INICIO',{corrida:'x',cursor:'c'});
  await srv('INVENTARIO_PAGINA',{carpeta:'RAIZDOS_0123456789abcdef',token:null,elementos:[]});await srv('INVENTARIO_FIN',{});
  const uuids=Array.from({length:12},(_,i)=>`${String(i).padStart(8,'0')}-AAAA-4BBB-8CCC-DDDDDDDDDDDD`);
  for(const [fid,cat,campos,s] of [['RELACION_0123456789abcdef','CFDI_RELACION',{rfc_emisor:'EPL010101AA1',uuids},'d'],['TERCERO_0123456789abcdefg','SUA_ARCHIVO',{rfc_emisor:'TER030303CC3'},'e'],
   ['LOTE_0123456789abcdefghij','COMPROBANTE_BANCARIO_GLOBAL',{folio_lote:'A1B2C3D4E5F60718293A4B5C6D7E8F90',operaciones:3,exitosas:3,importe_total:10},'f']]){
   await srv('CAMBIOS',{cambios:[{file_id:fid,tipo:'EN_ARBOL',elemento:{file_id:fid,padre_arbol:'RAIZDOS_0123456789abcdef',ruta:fid,profundidad:1,nombre:fid,tipo:'ARCHIVO',mime:'application/pdf',extension:'pdf',tamano:10,version:1,padres:[],sha256:s.repeat(64)}}]});
   const l=await srv('TOMAR',{});await srv('RESULTADO',{lote:l.lote,file_id:fid,version:1,sha256:s.repeat(64),categoria:cat,campos:Object.entries(campos).map(([k,v])=>campo(k,v))});}
 }
 const D2=navegador(USUARIOS.contador);await D2.PLATINUM_DRIVE_DOCUMENTAL.abrir();
 const elegir=v=>{const s=sel(D2,'#dd-con');Object.defineProperty(s,'value',{value:v,configurable:true});s.onchange();};
 ok(todos(D2,'#dd-con option').length===2&&!sel(D2,'#dd-con i'),'selector con las dos carpetas (nombre escapado)');
 elegir(con2);t=texto(D2);
 ok(/PLATINUM\s*JIRE/.test(t)&&/Elementos\s*3(?!\d)/.test(t),'razones sociales de la carpeta y su propia cobertura');
 ok(/CFDI del SAT que no están en PLATINUM\s*1(?!\d)/.test(t)&&/Pagos del banco que no están en PLATINUM\s*1(?!\d)/.test(t),'propuestas por asunto');
 todos(D2,'[data-dd-grupo]').find(x=>x.getAttribute('data-dd-grupo')==='CFDI_FALTANTES').onclick({preventDefault(){}});
 await esperar(()=>todos(D2,'[data-dd-file]').length===1,'filtro por asunto');
 ok(sel(D2,'[data-dd-file]').getAttribute('data-dd-file')==='RELACION_0123456789abcdef'&&sel(D2,'#dd-grupo option[selected]').getAttribute('value')==='CFDI_FALTANTES','la lista muestra sólo ese asunto y el filtro queda elegido');
 sel(D2,'[data-dd-file]').onclick();await esperar(()=>sel(D2,'[data-dd-detalle]'),'detalle relación');
 t=texto(D2);const folios=sel(D2,'[data-dd-folios] textarea');
 ok(/… \(12 en total\)/.test(t)&&/12 folio\(s\) fiscal\(es\)/.test(t)&&!/se muestran/.test(t)&&folios.textContent.trim().split('\n').length===12&&folios.textContent.includes('00000009-AAAA'),'campo acortado con su total; la propuesta trae todos los folios para copiar');
 ok(/Recibos y CFDI/.test(t)&&/CFDI del SAT que no están en PLATINUM/.test(t)&&!/documentos\.cfdi_uuid/.test(t),'asunto y destino en palabras de la oficina');
 // Más folios que los guardados: se dice cuántos se muestran.
 await q(`update platinum_internal.drive_propuestas set valor_drive=jsonb_set(valor_drive,'{faltan}','2500') where conexion_id=$1 and destino='documentos.cfdi_uuid'`,[con2]);
 // Marcar revisada: los contadores bajan sin perder la lista ni el filtro.
 const antesP=D2.PLATINUM_DRIVE_DOCUMENTAL._estado().con.propuestas;sel(D2,'[data-dd-revisar]').onclick();
 await esperar(()=>D2.PLATINUM_DRIVE_DOCUMENTAL._estado().con.propuestas===antesP-1,'contadores');n++;
 await esperar(()=>/se muestran 12 de 2,500/.test(texto(D2)),'detalle recargado con el total real');n++;
 ok(D2.PLATINUM_DRIVE_DOCUMENTAL._estado().vista==='archivos'&&todos(D2,'[data-dd-detalle]').length===1,'sigue en la lista y con un solo detalle');
 await esperar(()=>sel(D2,'[data-dd-estado="vacio"]'),'sin archivos con ese asunto');ok(/Ningún archivo con estos filtros/.test(texto(D2)),'lista vacía explicada');
 D2.closeModal2();sel(D2,'[data-dd-limpiar]').onclick();await esperar(()=>todos(D2,'[data-dd-file]').length===3,'quitar filtros');n++;
 // Error del servidor: se dice y se puede reintentar.
 const rpcReal=D2.sb.rpc;D2.sb.rpc=async(f,a)=>f==='drive_elementos_listar'?{data:null,error:{message:'tiempo agotado'}}:rpcReal(f,a);
 sel(D2,'[data-dd-buscar]').onclick();ok(sel(D2,'[data-dd-estado="cargando"]'),'mientras consulta dice «Cargando»');
 await esperar(()=>sel(D2,'[data-dd-estado="error"]'),'error');ok(/No se pudo consultar la lista: tiempo agotado/.test(texto(D2)),'error visible, no una lista vacía');
 D2.sb.rpc=rpcReal;sel(D2,'[data-dd-reintentar-lista]').onclick();await esperar(()=>todos(D2,'[data-dd-file]').length===3,'reintento');n++;
 // Dos clics y cambio de carpeta con el detalle en camino: una sola ventana, y ninguna de la carpeta anterior.
 let soltar=[];D2.sb.rpc=async(f,a)=>{if(f==='drive_elemento_detalle')await new Promise(z=>soltar.push(z));return rpcReal(f,a);};
 const f0=todos(D2,'[data-dd-file]')[0];f0.onclick();f0.onclick();await esperar(()=>soltar.length===2,'dos consultas');soltar.forEach(z=>z());
 await esperar(()=>sel(D2,'[data-dd-detalle]'),'detalle');await new Promise(z=>setTimeout(z,60));ok(todos(D2,'[data-dd-detalle]').length===1,'dos clics: una ventana');D2.closeModal2();
 soltar=[];todos(D2,'[data-dd-file]')[0].onclick();await esperar(()=>soltar.length===1,'consulta');sel(D2,'#dd-grupo option[value="PAGO_SIN_REGISTRAR"]').toggleAttribute('selected',true);
 D2.PLATINUM_DRIVE_DOCUMENTAL._estado().filtros={propuesta:'PAGO_SIN_REGISTRAR'};elegir(con);soltar.forEach(z=>z());await new Promise(z=>setTimeout(z,60));
 ok(!sel(D2,'[data-dd-detalle]')&&Object.keys(D2.PLATINUM_DRIVE_DOCUMENTAL._estado().filtros).length===0,'al cambiar de carpeta no aparece el detalle de la anterior ni quedan sus filtros');D2.sb.rpc=rpcReal;
 D2.closeModal();await D2.PLATINUM_DRIVE_DOCUMENTAL.abrir();elegir(con2);sel(D2,'[data-dd-vista="archivos"]').onclick();await esperar(()=>todos(D2,'[data-dd-file]').length===3,'lista segunda carpeta');
 todos(D2,'[data-dd-file]').find(x=>x.getAttribute('data-dd-file')==='TERCERO_0123456789abcdefg').onclick();await esperar(()=>sel(D2,'[data-dd-detalle]'),'detalle tercero');
 ok(/Documento de un tercero · RFC TER030303CC3/.test(texto(D2)),'documento de un contratista señalado');

 // ── Sin autorización: guía con la acción mínima (Lector + secreto), nunca escritura.
 await q(`update platinum_internal.drive_conexiones set estado='SIN_AUTORIZACION',ultimo_error='Falta la cuenta de servicio de sólo lectura'`);
 await A.PLATINUM_DRIVE_DOCUMENTAL.abrir();
 const guia=sel(A,'[data-dd-guia]');ok(guia&&/Lector/.test(guia.textContent)&&/DRIVE_SA_JSON/.test(guia.textContent)&&/drive\.readonly/.test(guia.textContent),'guía de autorización mínima para administrador');
 ok(/como Lector \(no Comentarista ni Editor\)/.test(guia.textContent)&&!/como (Editor|Comentarista|Propietario)/.test(guia.textContent)&&sel(A,'[data-dd-op="SINCRONIZAR"]').hasAttribute('disabled'),'no pide escritura; sincronizar deshabilitado');
 await C.PLATINUM_DRIVE_DOCUMENTAL.abrir();
 ok(/Un administrador debe completar/.test(sel(C,'[data-dd-guia]').textContent)&&!/DRIVE_SA_JSON/.test(sel(C,'[data-dd-guia]').textContent),'no administrador: aviso sin pasos técnicos');

 // ── El navegador nunca habla con Drive ni guarda tokens; el Drive simulado no cambió.
 ok([A,C,R,K].every(x=>x.rpcs.every(f=>SIG[f])),'sólo RPC permitidas');
 ok(![A,C,R,K].some(x=>/tok-simulado|private_key|Bearer/.test(x.document.body.innerHTML)),'sin tokens ni llaves en la página');
 ok(d.instantanea()===antes,'el Drive no cambia por usar la interfaz');
 ok(!/fetch\(|googleapis|localStorage|sessionStorage/.test(fuente),'el módulo no llama a Drive ni guarda en el navegador');
 }finally{await db.close();}
 console.log(`PASS Documentos de Drive (interfaz): ${n} controles (dos carpetas, resumen, cobertura, matriz, lista paginada en servidor, filtros, procedencia, propuestas, vínculo ambiguo, permisos por rol y centro, autorización mínima de sólo lectura).`);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1);});
