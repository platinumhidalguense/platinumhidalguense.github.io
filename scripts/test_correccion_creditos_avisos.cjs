// Avisos INFONAVIT: un crédito nuevo o una suspensión se atienden desde su renglón con los datos ya leídos, sin guardar solos;
// lo ambiguo no ofrece captura. Préstamos: aviso cruzado entre las dos formas de registrarlos. Código real 08, 29, 37 y 57.
const assert=require('node:assert/strict'),fs=require('node:fs'),S=require('./soporte_correccion_creditos.cjs');
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepStrictEqual(JSON.parse(JSON.stringify(a)),b,m);n++;};
(async()=>{
 const obras=S.obras(),a=S.persona(101,S.NORTE),b=S.persona(182,S.SUR),c=S.persona(183,S.SUR);
 const desc=[S.credito('db',b,398.2,'2026-10-20T15:00:00Z',{numero_credito:'1326000182',modalidad:'CUOTA_FIJA',factor:1700})];
 const h=await S.crear({obras:[obras[2],obras[3]],workers:[a,b,c],desc,tablas:{prestamos_empleados:[{empleado_id:'w183',fecha:'2026-12-01',monto_inicial:1000}]}}),B=h.box,$=h.$;
 B.selectObra=async id=>h.abrirCentro(id);
 const aviso=(folio,tipo,credito,x={})=>({folio,tipo,credito,nss:'99000000000',nombre:'PERSONA',motivo:'NUEVO CREDITO',fecha_aviso:'2026-12-18',modalidad:'VSM_UMI',factor:18.5,...x});
 const quien=w=>({id:w.id,obra_id:w.obra_id,centro:'SUR',no_trab:w.no_trab,nombre:'PERSONA',estatus:'ACTIVO',periodo:'SEMANAL'}),cb=[{numero_credito:'1326000182',modalidad:'CUOTA_FIJA',factor:1700,monto:398.2,periodicidad:'SEMANAL'}];
 const nuevo={aviso:aviso('R1','RETENCION','1326000183'),trabajador:quien(c),creditos:[]},susp={aviso:aviso('S1','SUSPENSION','1326000182',{factor:null,motivo:'LIQUIDADO'}),trabajador:quien(b),creditos:cb},
  ambiguo={aviso:aviso('R2','RETENCION','1326000999'),trabajador:null,creditos:[],candidatos:[{},{}]},dup={aviso:aviso('R3','RETENCION','1326000182'),trabajador:quien(b),creditos:[]};
 B.INFAVI={resultado:[nuevo,susp,ambiguo,dup]};
 // 1) Botones y contador.
 ok(/Crear retención/.test(B.infAvisoBoton(nuevo))&&/suspensión/i.test(B.infAvisoBoton(susp))&&B.infAvisoBoton(ambiguo)==='','lo ambiguo no ofrece captura');
 ok(/4 aviso\(s\) sin atender: 2 crédito\(s\) nuevo\(s\), 1 suspensión\(es\), 1 por identificar/.test(B.infAvisoPendientes(B.INFAVI.resultado).texto),'contador');
 // La tabla dice la modalidad en palabras, sin claves internas.
 h.document.getElementById('modals').innerHTML='<div id="ia-tools"></div><button id="ia-original"></button><div id="ia-out"></div>';
 Object.assign(B.INFAVI,{actual:{id:'c1',fecha_corte:'2026-12-20T10:00',avisos:[]},fresca:true});B.infAvisoRender();
 {const v=$('ia-out').textContent;ok(/Veces UMA \/ VSM · 18\.50/.test(v)&&/Cuota fija · 1,700\.00/.test(v)&&!/VSM_UMI|CUOTA_FIJA/.test(v),'modalidad en palabras: '+(v.match(/VSM_UMI|CUOTA_FIJA/)||[''])[0]);}
 h.document.getElementById('modals').innerHTML='';
 // 2) Crédito nuevo de otro centro: abre su ficha con lo leído y no guarda.
 await B.infAvisoAtender('R1');
 eq([B.OBRA.id,$('ds-tipo').value,$('ds-mod').value,$('ds-mensual').value,$('ds-credito').value],[S.SUR,'INFONAVIT','VSM_UMI','18.5','1326000183'],'datos del aviso');
 ok(Number($('ds-monto').value)>0,'el importe lo calcula el motor');ok(/R1/.test($('ds-motivo').value)&&/todavía no se guarda nada/.test(h.document.querySelector('[data-aviso-infonavit]').textContent),'folio y aclaración');eq(h.escrituras,[],'sin guardar solo');
 // 3) La ficha ya tiene un crédito aunque la comparación diga que no: no lo duplica.
 let ficha=null;B.openDetail=id=>{ficha=id;};await B.infAvisoAtender('R3');eq(ficha,'w182','abre la ficha para revisar');ok(!$('ds-credito')&&/La ficha cambió/.test(h.toasts.at(-1)[0]),'no abre la captura');
 // 4) Suspensión: la persona elige; nada cambia al abrir.
 await B.infAvisoAtender('S1');const t=h.document.getElementById('modals').textContent;ok(/Suspender un periodo/.test(t)&&/Dejar de descontar/.test(t)&&/1326000182/.test(t),'dos salidas');eq(h.escrituras,[],'sin cambios al abrir');
 // 5) Préstamos: descuento fijo sin saldo frente al préstamo con saldo del calendario.
 B.openDescuento('w183');$('ds-tipo').value='PRESTAMO';B.dsModalidad();ok($('ds-prestamo-hint').style.display!=='none','explica que no lleva saldo');
 $('ds-monto').value='200';B.window.__confirma=false;await B.saveDescuento('w183');eq(h.escrituras,[],'avisa del préstamo con saldo y se puede cancelar');
 B.window.__confirma=true;await B.saveDescuento('w183');eq(h.escrituras.length,1,'se registra sólo si se confirma');
 ok(/data-prestamo-fijo/.test(fs.readFileSync('frontend/modulos/57-calendario-trabajador.js','utf8')),'el calendario avisa del descuento fijo');
 console.log(`PASS avisos INFONAVIT y préstamos: ${n} comprobaciones.`);
})().catch(e=>{console.error(e);process.exit(1);});
