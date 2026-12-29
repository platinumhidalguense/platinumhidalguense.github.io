// R-4 (simulación 09/12/2026): «Incidentes, incapacidades y ST-7» (módulo 36) sin permiso de salud. DOM/VM sintéticos,
// sin navegador ni red. Sin permiso (CAPTURISTA): no se ofrece captura de incapacidad/ST-7, no se consultan casos IMSS ni ST-7
// y nunca se envía un certificado a gemini-citt; se muestra un aviso claro. Con permiso (CONTADOR) el flujo no cambia.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),{parseHTML}=require('linkedom');
const src=fs.readFileSync('frontend/modulos/36-imss-sin-servicio-st7.js','utf8'),fns={};
for(const nd of acorn.parse(src,{ecmaVersion:'latest'}).body)if(nd.type==='FunctionDeclaration')fns[nd.id.name]=src.slice(nd.start,nd.end);
const usar=['ctrlPermisoSalud','ctrlAvisoSinSalud','openCtrlCasosIMSS','openCtrlNuevoCasoIMSS','ctrlLeerCertificadoIMSS','ctrlPreviewPagoCertificadoIMSS','openCtrlIncidentes','ctrlFiltrarSalud','ctrlAbrirCasoDesdeIncidente','st7Pendientes','ctrlOpcionesTrabajador','ctrlSinAplicarIMSS','ctrlUltimaNota'];
for(const k of usar)assert(fns[k],'función '+k+' en 36');
const {document}=parseHTML('<html><body><div id="modals"></div></body></html>');
const $=id=>document.getElementById(id);
const W={id:'w4',obra_id:'o',no_trab:4,primer_apellido:'PERSONA',nombres:'FICTICIA',curp:'XAXX920425MHGRML04',nss:'11909204251'};
const tablas={control_incidentes_laborales:[{id:'i1',obra_id:'o',trabajador_id:'w4',fecha_hora:'2026-12-02T10:00:00Z',tipo:'ACCIDENTE',severidad:'LEVE',estado:'ABIERTO',posible_riesgo_trabajo:false,lugar:'OBRA FICTICIA'}],
 control_casos_imss:[{id:'c1',obra_id:'o',trabajador_id:'w4',tipo_caso:'INCAPACIDAD',estado:'EN_SEGUIMIENTO',certificado_desde:'2026-11-30',certificado_hasta:'2026-12-06',folio_certificado:'SIM-EG-000004',control_casos_imss_semanas:[]}],
 control_st7_acuses:[{id:'s1',obra_id:'o',trabajador_id:'w4',folio_st7:'ST7-FICTICIO',recibido_en:'2026-12-02T12:00:00Z'}]};
let permiso={salud:false},consultas=[],rpcs=[],ia=[],dialogos=[],aceptar=true,toasts=[];
const sb={from(t){const q={select(){return q;},eq(){return q;},is(){return q;},order(){return q;},async range(){consultas.push(t);return {data:structuredClone(tablas[t]||[]),error:null};}};return q;},
 async rpc(nombre,args){rpcs.push({nombre,args});if(nombre!=='control_rrhh_operar'||args.p_accion!=='PERMISOS')throw Error('RPC inesperada '+nombre);
  if(permiso.error)return {data:null,error:{message:permiso.error}};return {data:{admin:false,escritura:true,salud:permiso.salud,vip:false,rol:permiso.rol||'CAPTURISTA',usuario_id:permiso.usuario??box.USER.id},error:null};}};
class FileReader{readAsDataURL(f){this.result='data:'+f.type+';base64,QUJD';setImmediate(()=>this.onload());}}
const box={document,$,sb,FileReader,console,structuredClone,setImmediate,USER:{id:'u-cap',email:'capturista@ficticio.test'},OBRA:{id:'o',empresa_codigo:'PLATINUM'},WORKERS:[W],NAV_MENU_ACCION:null,
 CTRL_TABLAS:{inc:'control_incidentes_laborales',casosIMSS:'control_casos_imss',st7:'control_st7_acuses'},
 fetchAllRows:async make=>make().order().range(0,999),ctrlAuditar(){},ctrlNav:t=>`<div class="m-head"><h2>${t}</h2></div>`,ctrlEstado:e=>String(e),st7Fecha:v=>String(v||''),fmtD:v=>String(v||''),
 esc:v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),fullName:w=>[w.primer_apellido,w.nombres].join(' '),esAdmin:()=>false,puedeEditarTrabajador:()=>true,ctrlFaltaScript:e=>e.message,
 modal:h=>{$('modals').innerHTML='<div class="overlay">'+h+'</div>';},toast:(m,t)=>toasts.push([m,t]),confirm:m=>{dialogos.push(m);return aceptar;},
 iaLlamar:async(fn,datos)=>{ia.push({fn,datos});return {ok:false,error:'Servicio de lectura no disponible (prueba)'};},openCtrlSemanaIMSS(){},_uuid:()=>'nuevo',window:{}};
box.window=box;vm.createContext(box);vm.runInContext(fs.readFileSync('frontend/modulos/116-guardado-confirmado.js','utf8'),box);vm.runInContext(usar.map(k=>fns[k]).join('\n'),box);
let n=0;const ok=(c,m)=>{assert(c,m);n++;};
const tick=()=>new Promise(r=>setImmediate(r));
const html=()=>$('modals').innerHTML;
const archivo=()=>({files:[{type:'application/pdf',size:1024,name:'CERTIFICADO_IMSS_SIMULACION.pdf'}],value:'CERTIFICADO_IMSS_SIMULACION.pdf',isConnected:true});
(async()=>{
 // Sin permiso de salud (CAPTURISTA): pantalla de incidentes con aviso, sin captura de incapacidad/ST-7 ni consultas de salud.
 await box.openCtrlIncidentes();
 ok(/Expediente único de incidentes e IMSS/.test(html())&&/＋ Incidente/.test(html()),'la pantalla abre con los incidentes (no son datos de salud)');
 ok($('salud-sin-permiso')&&/no tiene permiso de salud \(sólo ADMIN o CONTADOR\)/.test($('salud-sin-permiso').textContent)&&/no se envía ningún certificado/.test($('salud-sin-permiso').textContent),'aviso claro de permiso');
 ok(!/openCtrlNuevoCasoIMSS|openCtrlNuevoST7|ctrlAbrirCasoDesdeIncidente/.test(html()),'sin botones de incapacidad, ST-7 ni certificado desde incidente');
 ok(consultas.join()==='control_incidentes_laborales','sólo se consultan incidentes: '+consultas.join());
 ok(rpcs.length===1&&rpcs[0].args.p_accion==='PERMISOS','el permiso se consulta al servidor (control_rrhh_operar · PERMISOS)');
 // Entradas directas (atajos antiguos o llamadas desde otro módulo): tampoco se ofrece la captura ni se envía nada.
 $('modals').innerHTML='';toasts=[];await box.openCtrlNuevoCasoIMSS();
 ok(!$('im-archivo')&&/no tiene permiso de salud/.test(toasts.at(-1)?.[0]),'nuevo caso IMSS: no abre el formulario y avisa');
 let entrada=archivo();ia=[];dialogos=[];await box.ctrlLeerCertificadoIMSS(entrada);
 ok(ia.length===0&&dialogos.length===0&&entrada.value===''&&/no tiene permiso de salud/.test(toasts.at(-1)[0]),'lectura de certificado: no pregunta ni envía a gemini-citt');
 // Sin respuesta del servidor o de otra sesión: se trata como sin permiso (nunca se envía el certificado).
 permiso={error:'Failed to fetch'};consultas=[];await box.openCtrlIncidentes();
 ok(/No se pudo comprobar tu permiso de salud \(Failed to fetch\)/.test($('salud-sin-permiso')?.textContent||'')&&consultas.join()==='control_incidentes_laborales','error al comprobar: aviso y sin consultas de salud');
 entrada=archivo();await box.ctrlLeerCertificadoIMSS(entrada);ok(ia.length===0&&dialogos.length===0,'error al comprobar: no se envía el certificado');
 permiso={salud:true,usuario:'otra-sesion'};entrada=archivo();await box.ctrlLeerCertificadoIMSS(entrada);ok(ia.length===0&&/otra sesión/.test(toasts.at(-1)[0]),'permiso de otra sesión: no se envía');
 // Con permiso de salud (CONTADOR): el flujo no cambia.
 box.USER={id:'u-conta',email:'contador@ficticio.test'};permiso={salud:true,rol:'CONTADOR'};consultas=[];
 await box.openCtrlIncidentes();
 ok(!$('salud-sin-permiso')&&/openCtrlNuevoCasoIMSS\(\)/.test(html())&&/openCtrlNuevoST7\(\)/.test(html())&&/ctrlAbrirCasoDesdeIncidente\('i1'\)/.test(html()),'con permiso: botones de incapacidad, ST-7 y certificado');
 ok(consultas.sort().join()==='control_casos_imss,control_incidentes_laborales,control_st7_acuses'&&/SIM-EG-000004/.test(html())&&/ST7-FICTICIO/.test(html()),'con permiso: casos IMSS y ST-7 visibles');
 await box.openCtrlNuevoCasoIMSS();ok($('im-archivo')&&$('im-w'),'con permiso: formulario del caso IMSS');
 aceptar=false;dialogos=[];entrada=archivo();await box.ctrlLeerCertificadoIMSS(entrada);
 ok(dialogos.length===1&&/enviará el certificado —incluidos NSS y CURP— a Gemini/.test(dialogos[0])&&ia.length===0,'con permiso: pide la misma confirmación; si se cancela no envía');
 aceptar=true;entrada=archivo();await box.ctrlLeerCertificadoIMSS(entrada);await tick();
 ok(ia.length===1&&ia[0].fn==='gemini-citt'&&ia[0].datos.obra_id==='o'&&ia[0].datos.mime==='application/pdf','con permiso y confirmación: se lee como antes');
 console.log('PASS permiso de salud en incapacidades: '+n+' comprobaciones; sin permiso no se ofrece captura/lectura ni se envía a gemini-citt (aviso claro, error = sin permiso); con permiso el flujo no cambia.');
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
