/* «Qué sigue» no se pierde al resolver un pendiente, otra alta con los mismos datos de trabajo, fecha propuesta del movimiento IMSS,
   aviso del NSS sólo cuando cambia y búsqueda por número. Pantallas reales 04/05/70/71 con datos ficticios, sin red. */
'use strict';
const assert=require('node:assert/strict'),{crear}=require('./soporte_padron_alta.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a??null)),b,m);n++;},ok=(v,m)=>{assert(v,m);n++;};
const persona={id:'w1',obra_id:'A',no_trab:7,primer_apellido:'FICTICIO',segundo_apellido:'EJEMPLO',nombres:'PERSONA',estatus:'ACTIVO',contratista:'CONTRATISTA FICTICIO',id_cuadrilla:'c1',puesto:'OFICIAL ALBAÑIL',turno:'NOCTURNO',funciones:'APOYO',
 fecha_alta:'2026-11-09',fecha_reingreso:null,fecha_baja:null,semana_ingreso:'NOMINA 33',periodo_pago:'QUINCENAL',tipo_contrato:'TIEMPO DETERMINADO',fecha_fin_contrato:'2026-12-31',sd:777,sdi:800,sal_semanal:4000,
 curp:'FIEP850101HHGCXR01',rfc:'FIEP850101XY1',nss:'11908511113',fecha_nacimiento:'1985-01-01',genero:'MASCULINO',estado_civil:'CASADO',escolaridad:'SECUNDARIA',nacionalidad:'MEXICANA',edo_nacimiento:'HIDALGO',direccion:'CALLE FICTICIA NUM. 1, COLONIA CENTRO',cp:'42000',
 telefono:'7710000001',correo:'',beneficiario:'B',benef_parentesco:'ESPOSA',benef_telefono:'7710000002',benef_porcentaje:100,cuenta:'2999000101',clabe:'012180001234567897',banco:'BBVA',forma_pago:'TRANSFERENCIA',observaciones:'',docs:{INE:'ENTREGADO'},drive_link:'',
 movimiento_imss:'SIN MOVIMIENTO',fecha_mov_imss:null,registro_patronal:'',updated_at:'2026-11-01T10:00:00Z',eliminado:false};
function pantalla(...gente){
 const h=crear({trabajadores:gente.length?gente:[{...persona}],cfg:{tabulador:{'AYUDANTE GENERAL':362,'OFICIAL ALBAÑIL':500}}}),{c}=h,vigias=[];
 // Aviso de cambios de ventana: el DOM de prueba no lo trae; aquí se dispara a mano con h.destapar().
 c.MutationObserver=class{constructor(f){this.f=f;vigias.push(this);}observe(){this.activo=true;}disconnect(){this.activo=false;}};
 h.destapar=()=>vigias.filter(v=>v.activo).forEach(v=>v.f());
 c.CUADS=[{id:'c1',nombre:'CUADRILLA 1',contratista:'CONTRATISTA FICTICIO'}];c.preguntas=[];c.confirm=m=>{c.preguntas.push(m);return true;};
 h.cargar('33-finiquitos.js',['diasVacaciones']);c.minimoVigente=()=>({sm:315.04,texto:'mínimo'});
 h.filas=()=>[...h.document.querySelectorAll('[data-sigue]')].map(f=>[f.getAttribute('data-sigue'),f.querySelector('b').textContent.replace('✔ ','')]);
 return h;
}
const cambiar=(h,id,v)=>{h.$(id).value=v;h.c.__c=h.$(id);require('node:vm').runInContext(`(function(){${h.$(id).getAttribute('onchange')}}).call(__c)`,h.c);};
(async()=>{
 // 1. La lista queda debajo del control IMSS y al volver marca lo hecho; también conserva el contrato generado.
 {const h=pantalla(),{c,$}=h;c.siguientesPasos(c.WORKERS[0],{msg:'Alta capturada.',alta:true});
  eq(h.filas(),[['falta','Alta ante el IMSS'],['falta','Contrato'],['falta','Documentos'],['falta','Correo']]);
  c.pasoSiguiente('imss','w1');h.destapar();ok($('imss-mov')&&$('sigue-lista'),'se abre encima, sin cerrar la lista');
  cambiar(h,'imss-mov','ALTA PRESENTADA');eq([$('imss-fecha').value,/fecha de alta de su ficha/.test($('imss-fecha-nota').textContent)],['2026-11-09',true],'propone la fecha de alta y dice de dónde salió');
  await c.saveIMSSWorker('w1');h.destapar();await h.paso();ok(!$('imss-mov')&&!$('ficha-personal')&&$('sigue-lista'),'vuelve a la lista, no a la ficha');
  eq(h.filas()[0],['hecho','Alta ante el IMSS']);ok(/09\/11\/2026|2026-11-09/.test($('sigue-lista').textContent)&&/Falta guardar el PDF del acuse/.test($('sigue-lista').textContent),'no afirma que haya acuse');
  // Contrato: cancelar no lo da por hecho; generarlo sí.
  c.openContrato=()=>c.modal2('<button id="ct-generar">Generar</button>');c.generarContrato=async()=>{};c.pasoSiguiente('contrato','w1');await $('ct-generar').onclick();eq(h.filas()[1],['falta','Contrato'],'la ventana sigue abierta: no se generó');
  c.generarContrato=async()=>c.closeModal2();await $('ct-generar').onclick();eq(h.filas()[1],['hecho','Contrato']);ok(/Falta que lo firmen/.test($('sigue-lista').textContent));}
 // 2. Otra alta igual: copia lo de trabajo y nada personal; el sueldo sale del tabulador, no de la persona anterior.
 {const h=pantalla(),{c,$}=h;c.siguientesPasos({...c.WORKERS[0],contratista:null,puesto:null},{msg:'Alta capturada.',alta:true});ok(/Se copian sus datos de trabajo: sin contratista, .*sin puesto.*Sólo capturas los personales/.test($('modals').textContent),'se lee bien aunque falten datos');
  c.siguientesPasos(c.WORKERS[0],{msg:'Alta capturada.',alta:true});c.sigueOtraIgual();await h.paso();
  const v=k=>$('f-'+k).value;eq([v('contratista'),v('puesto'),v('turno'),v('periodo_pago'),v('fecha_alta')],['CONTRATISTA FICTICIO','OFICIAL ALBAÑIL','NOCTURNO','QUINCENAL','2026-11-09']);
  eq(['primer_apellido','nombres','curp','rfc','nss','telefono','cuenta','clabe'].map(v),['','','','','','','',''],'ningún dato personal ni bancario');eq(v('sd'),'500','tabulador');
  ok(/Mismos datos de trabajo que FICTICIO EJEMPLO PERSONA/.test($('wf-copiado').textContent)&&/CUADRILLA 1/.test($('wf-copiado').textContent),$('wf-copiado').textContent);
  // Un alta normal no copia nada.
  c.$('modals').innerHTML='';c.openForm(null);await h.paso();eq([v('contratista'),$('wf-copiado')],['',null]);
  // Todos los documentos de una vez: respeta «No aplica» y se deshace.
  const claves=c.DOCS.map(k=>k.replace(/[^A-Z]/g,'')),est=()=>claves.map(k=>$('doc-'+k).value);c.formDocEstado(claves[1],'NO APLICA',true);
  const b=$('wf-docs-todos');c.formDocsTodos(b);eq(est(),['ENTREGADO','NO APLICA','ENTREGADO']);ok(/Deshacer/.test(b.textContent));c.formDocsTodos(b);eq(est(),['PENDIENTE','NO APLICA','PENDIENTE']);}
 // 3. Fecha del movimiento IMSS: sólo se propone; no pisa lo escrito ni lo ya guardado, y en modificaciones no inventa.
 {const caso=async(extra,mov,previa)=>{const h=pantalla({...persona,...extra});h.c.openIMSSWorker('w1');if(previa)h.$('imss-fecha').value=previa;cambiar(h,'imss-mov',mov);return h.$('imss-fecha').value;};
  eq(await caso({},'MODIFICACION PRESENTADA').catch(()=>''),'','modificación');
  eq(await caso({},'ALTA PRESENTADA','2026-11-10'),'2026-11-10','lo escrito a mano se queda');
  eq(await caso({estatus:'BAJA',fecha_baja:'2026-11-08'},'BAJA PRESENTADA'),'2026-11-08');
  eq(await caso({fecha_baja:'2026-06-01',fecha_reingreso:'2026-11-02',movimiento_imss:'ALTA CON ACUSE',fecha_mov_imss:'2025-01-10'},'ALTA PRESENTADA'),'2026-11-02','reingreso: no arrastra la fecha del ingreso anterior');
  eq(await caso({movimiento_imss:'ALTA PRESENTADA',fecha_mov_imss:'2026-11-10'},'ALTA CON ACUSE'),'2026-11-10','la ya guardada de ese movimiento se conserva');}
 // 3b. Tras un reingreso no se propone la baja del ingreso anterior: se pide elegir; sin elegir, guardar otra cosa conserva lo anotado.
 {const h=pantalla({...persona,fecha_baja:'2026-10-01',fecha_reingreso:'2026-11-02',movimiento_imss:'BAJA PRESENTADA',fecha_mov_imss:'2026-10-01'}),{c,$}=h;c.openIMSSWorker('w1');
  eq([$('imss-mov').value,$('imss-fecha').value,/BAJA PRESENTADA del [\d\/-]{10}, de su ingreso anterior/.test($('imss-fecha-nota').textContent)],['','',true]);
  h.escribir('imss-prima','1.5');await c.saveIMSSWorker('w1');const e=JSON.stringify(h.escrituras.at(-1));ok(/BAJA PRESENTADA/.test(e)&&/2026-10-01/.test(e),'conserva lo anotado: '+e);
  const g=pantalla({...persona,fecha_reingreso:'2026-11-02',movimiento_imss:'BAJA PRESENTADA',fecha_mov_imss:'2026-10-01'});g.c.openIMSSWorker('w1');g.$('imss-fecha').value='2026-11-03';await g.c.saveIMSSWorker('w1');eq(g.escrituras.length,0,'una fecha sin movimiento no se guarda');
  cambiar(g,'imss-mov','ALTA PRESENTADA');await g.c.saveIMSSWorker('w1');const a=JSON.stringify(g.escrituras.at(-1));ok(/ALTA PRESENTADA/.test(a)&&/2026-11-03/.test(a),a);
  const b=pantalla({...persona,estatus:'BAJA',fecha_baja:'2026-11-20',movimiento_imss:'BAJA PRESENTADA',fecha_mov_imss:'2026-11-20'});b.c.openIMSSWorker('w1');eq(b.$('imss-mov').value,'BAJA PRESENTADA','la baja vigente sí se muestra');}
 // 4. NSS y CURP de años distintos: nota junto al campo; se pregunta al cambiarlos, no en cada guardado.
 {const raro={...persona,nss:'11904711113'},h=pantalla(raro),{c,$}=h,pregunto=()=>c.preguntas.filter(p=>/año de nacimiento/.test(p)).length;
  c.openForm('w1');await h.paso();await h.paso();ok(/año de nacimiento 47 y la CURP 85/.test($('h-nss').textContent),$('h-nss').textContent);
  h.escribir('f-telefono','7710000009');await c.saveWorker('w1');eq([pregunto(),h.escrituras.length],[0,1],'cambiar el teléfono no vuelve a preguntar');
  const g=pantalla();g.c.openForm('w1');await g.paso();await g.paso();eq(g.$('h-nss').textContent,'11 dígitos.');g.escribir('f-nss','11904711113');await g.c.saveWorker('w1');eq(g.c.preguntas.filter(p=>/año de nacimiento/.test(p)).length,1,'al cambiar el NSS sí');}
 // 5. Buscar por número: esa persona va primero, señalada; con letras o sin número exacto no se señala a nadie.
 {const h=pantalla({...persona,id:'a',no_trab:3,telefono:'7710000141'},{...persona,id:'b',no_trab:90,nss:'11908514113'},{...persona,id:'c',no_trab:141,nombres:'BUSCADA'}),{c,$}=h;
  const ver=q=>{$('q').value=q;c.renderTable();return [...h.document.querySelectorAll('#tbody tr[data-padron-trabajador]')].map(r=>r.getAttribute('data-padron-trabajador')+(r.hasAttribute('data-padron-exacta')?'*':''));};
  eq(ver('141')[0],'c*');eq(ver('141').length,3,'las demás coincidencias siguen');eq(h.window._NAVIDS[0],'c','y la navegación de la ficha usa el mismo orden');eq(ver('BUSCADA'),['c']);ok(!ver('14').some(x=>x.includes('*')));ok(!ver('').some(x=>x.includes('*')));}
 // 6. Guardar el control IMSS desde la ficha la deja en su sitio y en su sección: no se dibuja otra encima, vacía.
 {const h=pantalla(),{c,$}=h;await c.openDetail('w1',undefined,{seccion:'imss'});await h.paso();c.openIMSSWorker('w1');cambiar(h,'imss-mov','ALTA PRESENTADA');await c.saveIMSSWorker('w1');for(let i=0;i<8;i++)await h.paso();
  eq([h.document.querySelectorAll('#ficha-personal').length,$('modals').children.length,$('ficha-panel-titulo').textContent],[1,1,'IMSS']);ok(/Gestionar IMSS/.test($('ficha-panel-cuerpo').textContent),$('ficha-panel-cuerpo').textContent.slice(0,200));}
 console.log('PASS qué sigue, alta igual, fecha IMSS, NSS y búsqueda por número: '+n+' comprobaciones.');
})().catch(e=>{console.error(e);process.exit(1);});
