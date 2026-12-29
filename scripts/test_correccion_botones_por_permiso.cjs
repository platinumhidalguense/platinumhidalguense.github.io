// Botones según lo que la base acepta de cada usuario. Código real de 00, 16, 21, 31, 32 y 36 con datos ficticios.
const {tomar,caja,base,correr,assert}=require('./soporte_correccion_cheques.cjs');
let n=0;const ok=(c,m)=>{assert(c,m);n++;};
const U={ // lo que trae app_usuarios y si la base le deja borrar renglones (app_puede_borrar)
 administrador:[{full_access:true,rol:'ADMIN',puede_escribir:true,puede_eliminar:true},true],
 contadora:[{full_access:true,rol:'CONTADOR',puede_escribir:true,puede_eliminar:false},true],
 'captura con «Eliminar registros»':[{full_access:false,rol:'CAPTURISTA',puede_escribir:true,puede_eliminar:true},true],
 captura:[{full_access:false,rol:'CAPTURISTA',puede_escribir:true,puede_eliminar:false},false],
 inactivo:[{full_access:false,activo:false,rol:'CAPTURISTA',puede_escribir:true,puede_eliminar:true},false],
 'sólo contratos':[{full_access:false,rol:'CONSULTA',solo_contratos:true,puede_eliminar:true},false]};
const persona={id:'w',no_trab:1,nombre:'PERSONA FICTICIA',estatus:'BAJA',motivo_baja:'RENUNCIA VOLUNTARIA',fecha_alta:'2026-01-05',fecha_baja:'2026-12-16',monto_finiquito:4210.5,obra_id:'A',sd:300};
(async()=>{
 // 1. «Eliminar registros» se lee del perfil y sirve igual que en la base.
 const PERM=['esAdmin','esVip','cargaPermisos','puedeEliminarCheque','puedeEditarTrabajador','PUEDE_BORRAR','puedeBorrarRegistros'];
 for(const [quien,[u,puede]] of Object.entries(U)){
  const c=caja({ES_VIP:false,ES_ADMIN:false,SOLO_CONTRATOS:false,PUEDE_EDITAR_TRABAJADORES:false,PUEDE_ELIMINAR_CHEQUES:false,PUEDE_CREAR_CHEQUES:false});
  c.sb=base(s=>s.op==='rpc'?{data:false,error:null}:{data:[Object.fromEntries(s.columnas.split(',').map(k=>[k,k==='activo'?u.activo!==false:u[k]??false]))],error:null});
  correr(c,tomar('00-configuracion-utilidades.js',PERM));await correr(c,'cargaPermisos()');
  ok(correr(c,'puedeBorrarRegistros()')===puede,quien+(puede?' puede':' no puede')+' borrar renglones');
  c.USER=null;ok(correr(c,'puedeBorrarRegistros()')===false,'sin sesión no se borra');
 }
 // 2. Cuadrillas y folios justificados: el botón de borrar depende de ese permiso, no del de cheques.
 for(const borra of [true,false]){
  const c=caja({CUADS:[{id:'c1',contratista:'CONTRATISTA',nombre:'UNO',activa:true}]});c.puedeBorrarRegistros=()=>borra;c.puedeEliminarCheque=()=>!borra;
  correr(c,tomar('21-cuadrillas.js',['openCuadrillas','cuadLider']));correr(c,'openCuadrillas()');const h=c.$('modals').innerHTML;
  ok(/borrarCuadrilla\(/.test(h)===borra,'borrar cuadrilla: '+borra);ok(/title="Editar|✎/.test(h),'corregir la cuadrilla se conserva');
  correr(c,tomar('16-control-pagos-folios.js',['CF_MOTIVOS','CF_LEJANO','_cfNum','cfAnalizar','_cfPad','cfRango','cfRender']));c.$('modals').innerHTML='<div id="cf-out"></div>';
  correr(c,"window._CF=cfAnalizar([{consecutivo:'1',num_cheque:'1'},{consecutivo:'3',num_cheque:'3'}],[{id:'j',numero:'2',motivo:'DAÑADO',obra_id:'A'}]);cfRender()");
  ok(/quitarFolioJust\(/.test(c.$('cf-out').innerHTML)===borra,'quitar la justificación de un folio: '+borra);
 }
 // 3. Quien sólo consulta ve la ventana sin el botón que la base rechaza; quien captura lo conserva.
 for(const edita of [true,false]){
  const c=caja({WORKERS:[persona],CFGEMP:{}});c.edita=edita;
  Object.assign(c,{datosPatron:()=>({razon:'EMPRESA FICTICIA'}),avisoPatronModal:()=>'',avisoPatron:()=>'',avisoPatronHTML:()=>'',avisoPatronCampos:()=>'',empresaDeTrabajador:()=>'PLATINUM',empresaDeObra:()=>'PLATINUM',razonSocialEmpresa:()=>'EMPRESA FICTICIA',cartaCfg:()=>({sufijo:'SA',dest:'X'}),cargarHistConstancias(){},iniAntig:w=>w.fecha_alta,logoEmpresa:()=>'',ctrlNav:t=>t,generarBajaDoc(){}});
  correr(c,tomar('36-imss-sin-servicio-st7.js',['openCtrlEditarAltaCorta']));c.window._CTRLALT=[{id:'x',trabajador_id:'w',semana:38,estado_servicio:'PENDIENTE'}];correr(c,"openCtrlEditarAltaCorta('x')");
  ok(/ctrlActualizarAltaCorta\(/.test(c.$('modals').innerHTML)===edita,'guardar revisión del caso: '+edita);ok(c.$('abe-net').hasAttribute('disabled')!==edita,'campos del caso: '+edita);
  correr(c,tomar('32-legajos.js',['openRenuncia']));correr(c,"openRenuncia('w')");
  ok(/openCorregirFiniquito\(/.test(c.$('modals').innerHTML)===edita&&!!c.$('rn-guardar')===edita,'corregir importe y guardar la carta: '+edita);
  c.puedeEliminarCheque=()=>false;correr(c,"openRenuncia('w')");ok(!/openCorregirFiniquito\(/.test(c.$('modals').innerHTML)&&/avisa a administración/.test(c.$('modals').textContent),'sin el permiso puntual se dice a quién acudir');
  c._uuid=()=>'op';correr(c,tomar('121-guardado-confirmado.js',['nuevaOperacion'])+tomar('31-documentos-laborales.js',['CL_OP','openConstanciaLaboral','clError']));correr(c,"openConstanciaLaboral('w')");
  ok(!!c.$('cl-emitir')===edita&&!!c.$('cl-hist'),'emitir constancia: '+edita+'; el historial siempre se ve');
  ok(/no tiene permiso/.test(correr(c,`clError({message:'new row violates row-level security policy for table "constancias_laborales"'})`)),'un rechazo por permiso no se anuncia como función sin activar');
  ok(/no está activada/.test(correr(c,`clError({message:'relation "constancias_laborales" does not exist'})`)),'si de verdad falta la tabla se sigue diciendo');
 }
 console.log(`PASS botones según el permiso de cada usuario: ${n} comprobaciones.`);
})().catch(e=>{console.error(e);process.exit(1);});
