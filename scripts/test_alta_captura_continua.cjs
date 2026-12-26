// Alta y edición en una sola captura continua (04/12/2026). Plantilla y módulos reales, Supabase simulado y datos ficticios.
const assert=require('node:assert/strict');
const {crear}=require('./soporte_padron_alta.cjs');
const CURP='QUOJ900215HHGNLS09',RFC='QUOJ900215AB1',NSS='11909012343';
const existente={id:'w1',obra_id:'A',no_trab:7,primer_apellido:'FICTICIO',segundo_apellido:'EXISTENTE',nombres:'PERSONA',estatus:'ACTIVO',
 contratista:'CONTRATISTA FICTICIO',id_cuadrilla:null,puesto:'AYUDANTE GENERAL',turno:'DIURNO',funciones:'APOYO',fecha_alta:'2026-09-01',fecha_reingreso:null,fecha_baja:null,
 semana_ingreso:'NOMINA 23',periodo_pago:'SEMANAL',tipo_contrato:'TIEMPO DETERMINADO',fecha_fin_contrato:'2026-12-31',sd:362,sdi:378.86,sal_semanal:2172,
 curp:'FIEP850101HHGCXR01',rfc:'FIEP850101XY1',nss:'11908511113',fecha_nacimiento:'1985-01-01',genero:'MASCULINO',estado_civil:'CASADO',escolaridad:'SECUNDARIA',
 nacionalidad:'MEXICANA',edo_nacimiento:'HIDALGO',direccion:'CALLE FICTICIA NUM. 1, COLONIA CENTRO',cp:'42000',telefono:'7710000001',correo:'persona.ficticio@example.test',
 beneficiario:'BENEFICIARIA FICTICIA',benef_parentesco:'ESPOSA',benef_telefono:'7710000002',benef_porcentaje:100,cuenta:'1234567890',clabe:'012180001234567897',banco:'BBVA',
 forma_pago:'TRANSFERENCIA',observaciones:'',docs:{INE:'ENTREGADO','SOLICITUD DE EMPLEO':'NO APLICA',DATO_LEGADO:'CONSERVAR'},drive_link:'https://drive.example.test/x',
 movimiento_imss:'ALTA CON ACUSE',registro_patronal:'B0000000001',updated_at:'2026-11-01T10:00:00Z',eliminado:false};
const MATRIZ={identidad:['primer_apellido','segundo_apellido','nombres','curp','rfc','nss'],personales:['fecha_nacimiento','genero','edo_nacimiento','nacionalidad','estado_civil','escolaridad'],
 contacto:['telefono','correo','direccion','cp'],puesto:['obra_id','contratista','id_cuadrilla','puesto','no_trab','turno','funciones'],contrato:['fecha_alta','semana_ingreso','tipo_contrato','fecha_fin_contrato'],
 salario:['periodo_pago','sd','sdi','sal_semanal'],pago:['cuenta-modo','cuenta','clabe','banco','forma_pago','observaciones'],beneficiario:['beneficiario','benef_parentesco','benef_telefono','benef_porcentaje'],documentos:['drive_link']};
let n=0;const ok=(cond,msg)=>{assert(cond,msg);n++;};
(async()=>{
 const h=crear({trabajadores:[existente],cfg:{tabulador:{'AYUDANTE GENERAL':362,'OFICIAL ALBAÑIL':500}}});
 const {c,$,paso,escrituras,toasts,estado,escribir,document}=h;
 // 1. Estructura: una sola pantalla, bloques visibles, guía opcional y etiquetas.
 c.openForm(null);await paso();await paso();
 const body=$('worker-form-body'),bloques=[...body.querySelectorAll('.wf-bloque')];
 ok(bloques.length===9&&bloques.every(b=>!b.hidden&&!b.closest('[hidden]')),'Nueve bloques visibles a la vez');
 ok(!$('wf-next')&&!$('wf-back')&&!body.querySelector('.wf-panel'),'Sin pasos, Anterior ni Siguiente');
 ok(!$('save-btn').hidden&&!$('save-btn').disabled,'Guardar siempre disponible');
 ok(document.querySelectorAll('.wf-guia button').length===9&&$('wf-seccion-select').querySelectorAll('option').length===9,'Guía y selector de atajos');
 const ids=[...document.querySelectorAll('.worker-form [id]')].map(e=>e.id);ok(new Set(ids).size===ids.length,'IDs únicos');
 for(const [bloque,campos] of Object.entries(MATRIZ))for(const k of campos){
  const el=$('f-'+k);ok(el,'Existe f-'+k);ok(el.closest('.wf-bloque')?.id==='wf-b-'+bloque,`f-${k} en el bloque ${bloque}`);
  ok(document.querySelectorAll('#f-'+k).length===1,'Campo único '+k);
 }
 ok($('f-siroc-wrap'),'El contenedor de SIROC se conserva aunque el centro no tenga catálogo');
 ok($('wf-documentos').closest('.wf-bloque').id==='wf-b-documentos'&&$('wf-review').closest('.wf-bloque').id==='wf-b-documentos','Documentos y resumen al final');
 const tag=(k,cl)=>!!($('f-'+k).closest('.wf-grid > div')||$('f-'+k).parentElement).querySelector('label .'+cl);
 ok(tag('nombres','wf-tag-g')&&$('f-nombres').getAttribute('aria-required')==='true','Nombre: obligatorio');
 ok(tag('obra_id','wf-tag-g'),'Centro: obligatorio');
 for(const k of ['primer_apellido','curp','rfc','nss','telefono','contratista','puesto','fecha_alta','sal_semanal','cuenta-modo'])ok(tag(k,'wf-tag-a'),k+': requerido para ACTIVO');
 ok(!tag('correo','wf-tag-a'),'el correo queda pendiente a la vista, pero no detiene el estatus ACTIVO');
 for(const k of ['segundo_apellido','estado_civil','escolaridad','beneficiario','benef_parentesco','benef_telefono','direccion','cp','turno','funciones','drive_link'])ok(tag(k,'wf-tag-o'),k+': opcional');
 for(const k of ['rfc','fecha_nacimiento','genero','edo_nacimiento','banco','sd','sdi','sal_semanal','no_trab','semana_ingreso','tipo_contrato','fecha_fin_contrato'])ok(tag(k,'wf-tag-d'),k+': derivado');
 ok($('wf-leyenda').textContent.includes('PENDIENTE')&&$('wf-privacy').textContent.includes('beneficiario')&&$('wf-privacy').querySelector('a[href="privacidad.html"]'),'Leyenda y aviso de privacidad');
 ok(/No se podrá guardar todavía: El nombre es obligatorio/.test($('wf-progress').textContent)&&$('wf-progress').dataset.estado==='bloqueo'&&!$('wf-ir-faltante').hidden,'Estado inicial: falta el nombre');
 ok(!$('f-nombres').classList.contains('err'),'El estado del pie no pinta campos en rojo mientras se captura');
 // H5: etiquetas sin redundancias.
 ok(!/\*|opcional\)/.test($('f-id_cuadrilla').closest('.wf-grid > div').querySelector('label').textContent),'Cuadrilla sin «(opcional)» duplicado');
 ok(!$('f-tipo_contrato').closest('.wf-grid > div').querySelector('.wf-tag-o')&&!$('f-fecha_fin_contrato').closest('.wf-grid > div').querySelector('.wf-tag-o'),'Contrato fijo: sólo etiqueta de derivado');
 ok(/cuenta o CLABE/.test($('f-cuenta').closest('.wf-grid > div').querySelector('.wf-tag-a').textContent)&&/cuenta o CLABE/.test($('f-clabe').closest('.wf-grid > div').querySelector('.wf-tag-a').textContent),'Cuenta y CLABE como alternativas');
 ok(/revisar|por completar/.test($('wf-g-identidad').textContent)&&$('wf-g-documentos').textContent==='✓','Guía con pendientes por bloque');
 // Atajos: no ocultan ni pierden datos.
 escribir('f-nombres','JOSUÉ YAEL');c.wfIrABloque('beneficiario');
 ok($('wf-ir-beneficiario').getAttribute('aria-current')==='location'&&document.activeElement?.id==='wf-h-beneficiario','Atajo al bloque');
 ok($('f-nombres').value==='JOSUÉ YAEL'&&bloques.every(b=>!b.hidden),'Atajo sin ocultar ni perder');
 c.workerFormPaso(9);ok($('wf-ir-documentos').getAttribute('aria-current')==='location','Compatibilidad workerFormPaso → bloque');
 ok($('worker-form-body').dataset.step==='9','H4: el monitor de actividad recibe el bloque visible');
 ok(/PENDIENTE · faltan/.test($('wf-progress').textContent),'Con nombre: se guardaría PENDIENTE');
 c.wfIrAFaltante();ok(document.activeElement?.id==='f-primer_apellido','Ir al primer dato pendiente');

 // 2. Asistencias: CURP, edad, RFC parcial, no reemplazo silencioso.
 escribir('f-curp',CURP.slice(0,10));c.curpAssist();
 ok($('f-fecha_nacimiento').value==='15/02/1990'&&$('f-rfc').value==='QUOJ900215','CURP parcial → fecha y RFC parcial');
 ok(/\d+ años/.test($('wf-edad').textContent),'Edad calculada');
 escribir('f-curp',CURP);c.curpAssist();
 ok($('f-genero').value==='MASCULINO'&&$('f-edo_nacimiento').value==='HIDALGO'&&!$('f-edo_nacimiento').hasAttribute('data-default'),'CURP completa → género y estado');
 ok(/homoclave/i.test($('h-rfc').textContent),'Pide la homoclave');
 c.actualizarResumenFormulario();
 ok(/No se podrá guardar todavía: Falta la homoclave del RFC/.test($('wf-progress').textContent)&&/revisar/.test($('wf-g-identidad').textContent)&&$('wf-ir-faltante').textContent==='Ir al dato por corregir','H2: el pie no promete un guardado con RFC sin homoclave');
 c.wfIrAFaltante();ok(document.activeElement?.id==='f-rfc','H2: ir al dato por corregir');
 // Corregir la CURP actualiza lo que aún es sugerencia...
 escribir('f-curp','QUOJ910316MHGNLS02');c.curpAssist();
 ok($('f-fecha_nacimiento').value==='16/03/1991'&&$('f-genero').value==='FEMENINO'&&$('f-rfc').value==='QUOJ910316','Sugerencias se actualizan con la CURP corregida');
 // ...pero nunca lo escrito a mano.
 escribir('f-fecha_nacimiento','01/01/1991');escribir('f-edo_nacimiento','QUERETARO');$('f-edo_nacimiento').removeAttribute('data-default');
 $('f-genero').value='MASCULINO';escribir('f-rfc',RFC);
 escribir('f-curp',CURP);c.curpAssist();
 ok($('f-fecha_nacimiento').value==='01/01/1991'&&/Usar el de la CURP/.test($('h-fecha_nacimiento').textContent),'Fecha manual conservada con aviso');
 ok($('f-edo_nacimiento').value==='QUERETARO'&&/Usar el de la CURP/.test($('h-edo_nacimiento').textContent),'Estado manual conservado con aviso');
 ok($('f-genero').value==='MASCULINO'&&/Coincide/.test($('h-genero').textContent),'Género que coincide');
 ok($('f-rfc').value===RFC,'RFC con homoclave no se reemplaza');
 c.curpUsarDato('fecha_nacimiento');c.curpUsarDato('edo_nacimiento');
 ok($('f-fecha_nacimiento').value==='15/02/1990'&&$('f-edo_nacimiento').value==='HIDALGO','Usar el de la CURP sólo por acción explícita');
 // CLABE → banco: el predeterminado se actualiza; el escrito a mano se conserva.
 $('f-cuenta-modo').value='NUM';c.cuentaModo();
 escribir('f-clabe','072180001234567893');c.clabeAssist();
 ok($('f-banco').value==='BANORTE'&&/CUENTA BANORTE/.test($('f-observaciones').value),'CLABE detecta banco y lo anota');
 escribir('f-clabe','014180001234567890');c.clabeAssist();
 ok($('f-banco').value==='SANTANDER'&&/CUENTA SANTANDER/.test($('f-observaciones').value)&&!/BANORTE/.test($('f-observaciones').value),'H7: la nota automática sigue al banco de la CLABE');
 escribir('f-clabe','072180001234567893');c.clabeAssist();ok($('f-observaciones').value==='CUENTA BANORTE','Nota automática sin acumularse');
 escribir('f-banco','BANCO CAPTURADO');escribir('f-clabe','012180001234567897');c.clabeAssist();
 ok($('f-banco').value==='BANCO CAPTURADO'&&/Usar BBVA/.test($('h-banco').textContent),'Banco manual conservado con aviso');
 c.clabeUsarBanco();ok($('f-banco').value==='BBVA','Usar el banco de la CLABE por acción explícita');
 // Puesto → tabulador: sugiere; un SD manual se conserva hasta aplicar el tabulador.
 $('f-puesto').value='AYUDANTE GENERAL';c.tabAssist();
 ok($('f-sd').value==='362'&&$('f-sdi').value===c.sdiInicialSugerido(362)&&$('f-sal_semanal').value==='2172.00','Tabulador sugiere SD, SDI y salario');
 $('f-puesto').value='OFICIAL ALBAÑIL';c.tabAssist();ok($('f-sd').value==='500'&&$('f-sal_semanal').value==='3000.00','Cambio de puesto actualiza sugerencias');
 escribir('f-sdi','401.2345');$('f-puesto').value='AYUDANTE GENERAL';c.tabAssist();
 ok($('f-sd').value==='362'&&$('f-sdi').value==='401.2345'&&/Se conservó el SDI capturado/.test($('h-puesto').textContent),'H1: SDI escrito a mano se conserva al elegir puesto');
 $('f-puesto').value='OFICIAL ALBAÑIL';c.tabAssist();ok($('f-sd').value==='500'&&$('f-sdi').value==='401.2345','H1: y al cambiar de puesto');
 escribir('f-sdi','');$('f-puesto').value='AYUDANTE GENERAL';c.tabAssist();ok($('f-sdi').value===c.sdiInicialSugerido(362),'SDI vacío vuelve a sugerirse');
 escribir('f-sd','450');escribir('f-sal_semanal','2800');$('f-puesto').value='OFICIAL ALBAÑIL';c.tabAssist();
 ok($('f-sd').value==='450'&&$('f-sal_semanal').value==='2800'&&/Aplicar el tabulador/.test($('h-puesto').textContent),'SD y salario manuales conservados');
 $('f-puesto').value='AYUDANTE GENERAL';c.tabAssist(true);ok($('f-sd').value==='362'&&$('f-sal_semanal').value==='2800'&&/Se conservó el salario/.test($('h-puesto').textContent),'Aplicar el tabulador respeta el salario escrito');
 // Domicilio en formato oficial.
 c.openDireccionAsistente();for(const [k,v] of Object.entries({calle:'CALLE FICTICIA',ext:'10',col:'CENTRO',cp:'42000',mun:'PACHUCA DE SOTO',edo:'HIDALGO'}))$('da-'+k).value=v;
 c.aplicarDireccion();ok(/^CALLE FICTICIA NUM\. 10, COLONIA CENTRO, C\.P\. 42000, PACHUCA DE SOTO, HIDALGO$/.test($('f-direccion').value)&&$('f-cp').value==='42000','Asistente de domicilio');

 // 3. Validación: el error lleva al campo, deja el mensaje y no pierde datos.
 escribir('f-curp','QUOJ900215');escribir('f-telefono','12');
 await c.saveWorker(null);
 ok(escrituras.length===0&&$('wf-error-msg')?.dataset.campo==='f-curp'&&document.activeElement?.id==='f-curp'&&$('f-curp').getAttribute('aria-invalid')==='true','Error de CURP enfocado');
 ok($('f-nombres').value==='JOSUÉ YAEL'&&$('f-direccion').value.startsWith('CALLE FICTICIA'),'Sin pérdida de datos');
 escribir('f-curp',CURP);ok(!$('wf-error-msg')&&!$('f-curp').hasAttribute('aria-invalid'),'Corregir el campo retira el mensaje');
 await c.saveWorker(null);ok(escrituras.length===0&&$('wf-error-msg')?.dataset.campo==='f-telefono'&&document.activeElement?.id==='f-telefono','Siguiente error: teléfono');
 ok($('f-telefono').getAttribute('maxlength')==='16','Teléfono admite guiones al teclear');
 escribir('f-curp',existente.curp);escribir('f-telefono','771-000-0003');await c.saveWorker(null);
 ok(escrituras.length===0&&$('wf-error-msg')?.dataset.campo==='f-curp'&&/Ya existe un trabajador con esa CURP/.test($('wf-error-msg').textContent),'CURP duplicada bloquea');
 escribir('f-curp',CURP);escribir('f-nss',existente.nss);await c.saveWorker(null);
 ok(escrituras.length===0&&$('wf-error-msg')?.dataset.campo==='f-nss'&&/otra persona/.test($('wf-error-msg').textContent),'NSS de otra persona bloquea');
 escribir('f-nss','11909012340');await c.saveWorker(null);ok(escrituras.length===0&&/dígito verificador/.test($('wf-error-msg').textContent),'Dígito verificador del NSS');

 // 4. Alta completa en una sola captura: doble envío bloqueado y cada dato en su columna.
 const valores={primer_apellido:'Quintero',segundo_apellido:'Olvera',nss:NSS,telefono:'771-000-0004',correo:'Josue.Quintero@Example.test',contratista:'contratista ficticio',
  funciones:'apoyo en obra',estado_civil:'SOLTERO',escolaridad:'PREPA',nacionalidad:'MEXICANA',beneficiario:'Beneficiaria Ficticia',benef_parentesco:'madre',benef_telefono:'771 000 0005',benef_porcentaje:'100',
  cuenta:'0123456789',drive_link:'https://drive.example.test/alta'};
 for(const [k,v] of Object.entries(valores))escribir('f-'+k,v);
 $('f-estado_civil').value='SOLTERO';$('f-escolaridad').value='PREPA';
 c.formDocEstado('SOLICITUDDEEMPLEO','ENTREGADO',true);c.formDocEstado('INE','ENTREGADO',true);
 c.actualizarResumenFormulario();ok(/Completo · se guardará como ACTIVO/.test($('wf-progress').textContent)&&$('wf-ir-faltante').hidden,'Estado: completo');
 let soltar;estado.hold=(t,ops,op)=>t==='trabajadores'&&op==='insert'?new Promise(r=>soltar=r):null;
 const primero=c.saveWorker(null);await paso();
 ok($('save-btn').disabled&&$('save-btn').getAttribute('aria-busy')==='true','Guardando: botón bloqueado');
 await c.saveWorker(null);await paso();soltar();await primero;await paso();estado.hold=null;
 const inserts=escrituras.filter(x=>x.op==='insert');ok(inserts.length===1,'Doble envío: una sola inserción');
 const p=inserts[0].update;
 const esperado={primer_apellido:'QUINTERO',segundo_apellido:'OLVERA',nombres:'JOSUÉ YAEL',curp:CURP,rfc:RFC,nss:NSS,fecha_nacimiento:'1990-02-15',genero:'MASCULINO',edo_nacimiento:'HIDALGO',
  nacionalidad:'MEXICANA',estado_civil:'SOLTERO',escolaridad:'PREPA',telefono:'7710000004',correo:'josue.quintero@example.test',direccion:$('f-direccion')?.value||p.direccion,cp:'42000',
  obra_id:'A',contratista:'CONTRATISTA FICTICIO',puesto:'AYUDANTE GENERAL',no_trab:8,turno:'DIURNO',funciones:'APOYO EN OBRA',fecha_alta:'2026-11-10',semana_ingreso:'NOMINA 33',
  periodo_pago:'SEMANAL',sd:362,sal_semanal:2800,cuenta:'0123456789',clabe:'012180001234567897',banco:'BBVA',forma_pago:'TRANSFERENCIA',
  beneficiario:'BENEFICIARIA FICTICIA',benef_parentesco:'MADRE',benef_telefono:'7710000005',benef_porcentaje:100,drive_link:'https://drive.example.test/alta',estatus:'ACTIVO',movimiento_imss:'SIN MOVIMIENTO',creado_por:'prueba@example.test'};
 for(const [k,v] of Object.entries(esperado))assert.deepEqual(p[k],v,'Destino '+k),n++;
 ok(p.docs['SOLICITUD DE EMPLEO']==='ENTREGADO'&&p.docs.INE==='ENTREGADO'&&p.docs['CURP (documento)']==='PENDIENTE','Documentos');
 ok(Math.abs(p.sdi-Number(c.sdiInicialSugerido(362)))<1e-9&&p.observaciones==='','SDI y observaciones (CLABE final BBVA: sin nota de otro banco)');
 ok(!('registro_patronal' in p)&&!('prima_rt' in p),'IMSS se gestiona en la ficha');
 ok(!document.querySelector('.worker-form')&&/Registro confirmado/.test($('modals').textContent),'Guardado claro');
 c.closeModal();

 // 5. Edición: mismo componente, conserva datos y funciones; el SD documentado cambia con el puesto como antes.
 c.openForm('w1');await paso();await paso();
 const f=c.collectForm();
 for(const k of ['contratista','puesto','funciones','turno','fecha_alta','semana_ingreso','periodo_pago','sd','sdi','sal_semanal','curp','rfc','nss','genero','estado_civil','escolaridad','nacionalidad','edo_nacimiento','direccion','cp','telefono','correo','beneficiario','benef_parentesco','benef_telefono','benef_porcentaje','cuenta','clabe','banco','forma_pago','observaciones','drive_link'])
  assert.deepEqual(f[k],existente[k],'Edición conserva '+k),n++;
 ok(f.fecha_nacimiento==='1985-01-01'&&f.docs.DATO_LEGADO==='CONSERVAR'&&f.docs.INE==='ENTREGADO','Edición conserva fecha y documentos legados');
 ok(!('movimiento_imss' in f)&&!('registro_patronal' in f),'Edición no toca IMSS');
 ok($('f-fecha_reingreso')&&$('f-fecha_reingreso').closest('.wf-bloque').id==='wf-b-contrato','Reingreso visible al editar');
 ok(/Expediente completo/.test($('wf-progress').textContent),'Estado de edición');
 $('f-puesto').value='OFICIAL ALBAÑIL';c.tabAssist();ok($('f-sd').value==='500','Cambio de puesto en edición: SD documentado → tabulador');
 escribir('f-clabe','072180001234567893');c.clabeAssist();ok($('f-banco').value==='BANORTE','Banco derivado de la CLABE guardada se actualiza');
 escribir('f-nombres','PERSONA EDITADA');await c.saveWorker('w1');
 const up=escrituras.at(-1);ok(up.op==='update'&&up.ops.some(([k,v])=>k==='id'&&v==='w1')&&up.ops.some(([k,v])=>k==='updated_at'&&v==='2026-11-01T10:00:00Z')&&up.update.nombres==='PERSONA EDITADA','Edición con guarda de versión');
 ok(!('movimiento_imss' in up.update),'Edición sin IMSS');
 c.closeModal();
 // Versión cambiada: no se sobrescribe y la captura sigue abierta.
 c.openForm('w1');await paso();await paso();estado.cero=true;escribir('f-nombres','OTRA');await c.saveWorker('w1');estado.cero=false;
 ok(document.querySelector('.worker-form')&&$('f-nombres').value==='OTRA'&&!$('save-btn').disabled&&/cambió/.test(toasts.at(-1)),'Concurrencia: no sobrescribe ni pierde captura');
 c.closeModal();

 // 6. SIROC: centro inicial sin catálogo y cambio a uno con catálogo; obligatorio para guardar.
 c.OBRAS.push({id:'C',nombre:'CENTRO C',empresa_codigo:'PLATINUM',sirocs:[{clave:'S1',nombre:'CONSTRUCCIÓN',registro:'C0000001'}]});
 c.openForm(null);await paso();await paso();
 ok(!$('f-siroc'),'Sin catálogo: sin SIROC');$('f-obra_id').value='C';c.sirocFormularioRefresca();
 ok($('f-siroc')&&$('f-siroc').closest('.wf-bloque').id==='wf-b-puesto'&&$('f-siroc-wrap').querySelector('.wf-tag-g')&&!/\*/.test($('f-siroc-wrap').querySelector('label').textContent),'Con catálogo: SIROC obligatorio y etiquetado (sin «*» duplicado)');
 escribir('f-nombres','ALTA SIROC');await c.saveWorker(null);ok($('wf-error-msg')?.dataset.campo==='f-siroc'&&document.activeElement?.id==='f-siroc','Error de SIROC enfocado');
 c.closeModal();

 // 7. Alta futura y consulta.
 c.openForm(null);await paso();await paso();escribir('f-fecha_alta','2026-11-20');escribir('f-nombres','FUTURA');
 for(const [k,v] of Object.entries({primer_apellido:'FUTURA',contratista:'CONTRATISTA FICTICIO',puesto:'AYUDANTE GENERAL',sal_semanal:'2172',curp:'FUTA900215MHGTTT02',rfc:'FUTA900215AB1',nss:'11909022227',telefono:'7710000006',correo:'futura@example.test'}))escribir('f-'+k,v);
 c.actualizarResumenFormulario();ok(/PENDIENTE programado/.test($('wf-progress').textContent),'Alta futura: PENDIENTE programado');
 escribir('f-nss',NSS);c.actualizarResumenFormulario();ok(/No se podrá guardar todavía: El NSS .* ya pertenece a otra persona/.test($('wf-progress').textContent),'H2: el pie anticipa el NSS de otra persona (el alta anterior ya está en el padrón)');
 c.closeModal();estado.editar=false;c.openForm(null);ok(!$('worker-form-body'),'Consulta no abre el alta');
 console.log(`PASS alta en una sola captura: ${n} comprobaciones (estructura, etiquetas, atajos, CURP/RFC/edad/estado, CLABE/banco, tabulador, domicilio, validaciones con foco, duplicados, doble envío, destinos, edición, concurrencia, SIROC, alta futura, consulta).`);
})().catch(e=>{console.error(e);process.exitCode=1;});
