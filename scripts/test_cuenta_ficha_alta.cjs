// R-2 y R-3 (simulación 09/12/2026) en el alta/edición real (módulo 05) con Supabase simulado y datos ficticios.
// R-2: la CLABE/cuenta de transferencia de otra persona se bloquea con la respuesta del servidor; si no se puede comprobar, no se guarda.
// R-3: un ACTIVO por transferencia sin cuenta, sin CLABE y fuera de CREAR pide confirmación explícita antes de guardar.
const assert=require('node:assert/strict');
const {crear}=require('./soporte_padron_alta.cjs');
const base={obra_id:'A',contratista:'CONTRATISTA FICTICIO',id_cuadrilla:null,puesto:'AYUDANTE GENERAL',turno:'DIURNO',funciones:'APOYO',fecha_alta:'2026-09-01',fecha_reingreso:null,fecha_baja:null,
 semana_ingreso:'NOMINA 23',periodo_pago:'SEMANAL',tipo_contrato:'TIEMPO DETERMINADO',fecha_fin_contrato:'2026-12-31',sd:362,sdi:378.86,sal_semanal:2172,fecha_nacimiento:'1985-01-01',genero:'MASCULINO',
 estado_civil:'CASADO',escolaridad:'SECUNDARIA',nacionalidad:'MEXICANA',edo_nacimiento:'HIDALGO',direccion:'CALLE FICTICIA NUM. 1, COLONIA CENTRO',cp:'42000',telefono:'7710000001',correo:'persona.ficticia@example.test',
 beneficiario:'',banco:'BBVA',observaciones:'',docs:{},drive_link:'',movimiento_imss:'ALTA CON ACUSE',updated_at:'2026-11-01T10:00:00Z',eliminado:false};
const w1={...base,id:'w1',no_trab:1,primer_apellido:'FICTICIO',segundo_apellido:'UNO',nombres:'PERSONA',estatus:'ACTIVO',curp:'FIUP850101HHGCXR01',rfc:'FIUP850101XY1',nss:'11908511113',cuenta:'2999000101',clabe:'012180029990001011',forma_pago:'TRANSFERENCIA'};
const w9={...base,id:'w9',no_trab:9,primer_apellido:'FICTICIO',segundo_apellido:'NUEVE',nombres:'PERSONA',estatus:'ACTIVO',curp:'FINP960930MHGRMN09',rfc:'FINP960930AB1',nss:'11909609304',cuenta:'CREAR',clabe:'',forma_pago:'TRANSFERENCIA'};
const wb={...base,id:'wb',no_trab:5,primer_apellido:'FICTICIO',segundo_apellido:'BAJA',nombres:'PERSONA',estatus:'BAJA',fecha_baja:'2026-10-01',curp:'FIBP800101HHGCXR05',rfc:'FIBP800101XY1',nss:'11908000018',cuenta:'2999000105',clabe:'012180029990001053',forma_pago:'TRANSFERENCIA'};
const OTRA='012180029990001024';
let n=0;const ok=(c,m)=>{assert(c,m);n++;};
(async()=>{
 const h=crear({trabajadores:[w1,w9,wb]});
 const {c,$,paso,escrituras,toasts,escribir}=h;
 let respuesta=null,dialogos=[],aceptar=true;const llamadas=[];
 c.sb.rpc=async(nombre,args)=>{if(nombre!=='trabajador_cuenta_duplicada')return {data:{encontrado:false}};llamadas.push(args);const r=typeof respuesta==='function'?respuesta():respuesta;return r;};
 c.confirm=m=>{dialogos.push(m);return aceptar;};
 const abrir=async id=>{c.closeModal();c.openForm(id);await paso();await paso();};
 const escritos=()=>escrituras.filter(x=>x.tabla==='trabajadores').length;

 // R-2 · caso de origen: en la ficha de #1 se captura la CLABE de #2 (otra CURP). El servidor cuenta 1 en un centro visible.
 await abrir('w1');escribir('f-clabe',OTRA);respuesta={data:{clabe:1,cuenta:0,centro:'CENTRO A'}};
 let antes=escritos();await c.saveWorker('w1');
 ok(escritos()===antes,'CLABE de otra persona: no se guarda');
 ok(llamadas.at(-1).p_trabajador_id==='w1'&&llamadas.at(-1).p_curp===w1.curp&&llamadas.at(-1).p_clabe===OTRA&&llamadas.at(-1).p_cuenta===w1.cuenta,'la RPC recibe id propio, CURP, cuenta y CLABE: '+JSON.stringify(llamadas.at(-1)));
 ok(/La CLABE 012180029990001024 ya está registrada a otro trabajador ACTIVO o PENDIENTE con otra CURP \(centro CENTRO A\)/.test(toasts.at(-1))&&/No se guardó/.test(toasts.at(-1)),'mensaje claro con el centro: '+toasts.at(-1));
 ok($('wf-error-msg')?.dataset.campo==='f-clabe'&&$('f-clabe').value===OTRA,'foco en la CLABE y la captura se conserva');
 ok(!$('save-btn').disabled,'el botón Guardar queda disponible');
 // Centro no visible para quien captura: se bloquea sin nombrarlo.
 respuesta={data:{clabe:2,cuenta:0,centro:null}};await c.saveWorker('w1');
 ok(escritos()===antes&&/a 2 trabajadores ACTIVO o PENDIENTE con otra CURP \(en un centro que no tienes asignado\)/.test(toasts.at(-1)),'centro no visible: bloquea sin datos de la otra persona');
 // Cuenta numérica de otra persona.
 respuesta={data:{clabe:0,cuenta:1,centro:'CENTRO A'}};await c.saveWorker('w1');
 ok(escritos()===antes&&$('wf-error-msg')?.dataset.campo==='f-cuenta'&&/La cuenta 2999000101 ya está registrada/.test(toasts.at(-1)),'cuenta de otra persona: bloquea en el campo cuenta');
 // Falla de red o función no disponible: se informa y no se guarda (no bloquea en silencio).
 respuesta={error:{message:'Failed to fetch'}};await c.saveWorker('w1');
 ok(escritos()===antes&&/No se pudo comprobar que la CLABE no pertenezca a otro trabajador \(Failed to fetch\)\. No se guardó/.test(toasts.at(-1)),'error de la RPC: informa y no guarda: '+toasts.at(-1));
 respuesta=()=>{throw new TypeError('NetworkError when attempting to fetch resource.');};await c.saveWorker('w1');
 ok(escritos()===antes&&/No se pudo comprobar.*NetworkError/.test(toasts.at(-1)),'excepción de red: informa y no guarda');
 // Sin coincidencias: guarda (con el candado bancario existente aceptado).
 respuesta={data:{clabe:0,cuenta:0,centro:null}};dialogos=[];await c.saveWorker('w1');
 ok(escritos()===antes+1&&escrituras.at(-1).update.clabe===OTRA&&dialogos.some(d=>/ESTÁS CAMBIANDO LOS DATOS BANCARIOS/.test(d)),'sin coincidencias: guarda como antes');
 // Forma de pago distinta de transferencia: no consulta.
 await abrir('w1');const nLlamadas=llamadas.length;$('f-forma_pago').value='CHEQUE';escribir('f-nombres','PERSONA CHEQUE');antes=escritos();await c.saveWorker('w1');
 ok(llamadas.length===nLlamadas&&escritos()===antes+1,'CHEQUE: sin consulta, guarda');
 // Ficha de una BAJA: no se consulta (la regla es para ACTIVO/PENDIENTE).
 await abrir('wb');escribir('f-telefono','7710000009');antes=escritos();await c.saveWorker('wb');
 ok(llamadas.length===nLlamadas&&escritos()===antes+1,'BAJA: sin consulta');
 // Alta nueva con la CLABE de otra persona: se consulta sin id propio y se bloquea.
 await abrir(null);escribir('f-nombres','ALTA FICTICIA');escribir('f-curp','FIAP900215HHGNLS09');escribir('f-clabe',OTRA);respuesta={data:{clabe:1,cuenta:0,centro:'CENTRO A'}};
 antes=escritos();await c.saveWorker(null);
 ok(escritos()===antes&&llamadas.at(-1).p_trabajador_id===null&&llamadas.at(-1).p_curp==='FIAP900215HHGNLS09'&&/ya está registrada/.test(toasts.at(-1)),'alta nueva: bloquea con la comprobación del servidor');

 // R-3 · caso de origen: #9 ACTIVO, CREAR → «ya tiene cuenta» sin número ni CLABE.
 await abrir('w9');$('f-cuenta-modo').value='NUM';c.cuentaModo();escribir('f-cuenta','');escribir('f-clabe','');
 const nR3=llamadas.length;dialogos=[];aceptar=false;antes=escritos();await c.saveWorker('w9');
 ok(escritos()===antes&&dialogos.length===1,'R-3: pide confirmación y, si se cancela, no guarda');
 ok(/quedará ACTIVO con forma de pago TRANSFERENCIA pero sin número de cuenta, sin CLABE y sin solicitar tarjeta \(CREAR\)/.test(dialogos[0])&&/NO podrá dispersarse/.test(dialogos[0])&&/cheque o quedará POR DEFINIR/.test(dialogos[0])&&/¿Guardar de todos modos\?/.test(dialogos[0]),'explica que no se dispersa y que será cheque o POR DEFINIR: '+dialogos[0]);
 ok(llamadas.length===nR3,'sin cuenta ni CLABE: no hay nada que comparar en el servidor');
 aceptar=true;dialogos=[];await c.saveWorker('w9');
 ok(escritos()===antes+1&&escrituras.at(-1).update.cuenta===''&&escrituras.at(-1).update.forma_pago==='TRANSFERENCIA','confirmado: guarda sin cambiar la forma de pago');
 // Variantes que no requieren la confirmación.
 const v=w=>JSON.parse(JSON.stringify(c.validateWorker({...w9,cuenta:'',clabe:'',observaciones:'',...w},'w9',{marcar:false})));
 const r3=x=>x.warns.some(t=>/sin número de cuenta, sin CLABE/.test(t));
 ok(r3(v({}))&&!r3(v({cuenta:'CREAR'}))&&!r3(v({forma_pago:'CHEQUE'}))&&!r3(v({cuenta:'2999000109'}))&&!r3(v({clabe:'012180029990001095'})),'sólo ACTIVO + TRANSFERENCIA + sin cuenta/CLABE + fuera de CREAR');
 c.WORKERS.find(x=>x.id==='w9').estatus='PENDIENTE';ok(!r3(v({})),'PENDIENTE: no aplica (sin cuenta queda PENDIENTE como antes)');
 ok(!r3(JSON.parse(JSON.stringify(c.validateWorker({...w9,id:undefined,cuenta:'',clabe:'',observaciones:''},null,{marcar:false})))),'alta nueva: no aplica (queda PENDIENTE)');
 console.log('PASS cuenta en alta/edición: '+n+' comprobaciones; R-2 CLABE/cuenta de otra persona bloqueada por el servidor (centro visible, error de red sin guardar, CHEQUE/BAJA sin consulta) y R-3 confirmación del ACTIVO sin cuenta.');
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
