// Faltas e incapacidades para NOI (109-exportacion-faltas-noi.js): núcleo real, Excel real releído y vista en DOM sintético con
// datos ficticios. Sin red, sin Supabase y sin escrituras.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),XLSX=require('xlsx-js-style'),{parseHTML}=require('linkedom');
const fuente=fs.readFileSync('frontend/modulos/109-exportacion-faltas-noi.js','utf8'),idse=fs.readFileSync('frontend/modulos/100-reporte-idse.js','utf8');
let n=0;const plano=x=>x===undefined?null:JSON.parse(JSON.stringify(x));
const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(plano(a),plano(b),m);n++;};
const base={console,Date,Math,Number,String,Array,Object,Set,Map,JSON,Promise,Error,Intl,RegExp,Symbol,parseInt};
const c={...base};c.globalThis=c;c.window=c;vm.createContext(c);vm.runInContext(fuente,c);
const F=c.PLATINUM_FALTAS_NOI,S={desde:'2026-12-21',hasta:'2026-12-27'};
const ficha=(id,no,x={})=>({id,obra_id:'P1',eliminado:false,estatus:'ACTIVO',no_trab:no,nombres:'NOMBRE '+id,primer_apellido:'PATERNO',segundo_apellido:'MATERNO',fecha_alta:'2026-05-04',fecha_baja:null,fecha_reingreso:null,periodo_pago:'SEMANAL',...x});
const falta=(id,f,x={})=>({id:id+f,empleado_id:id,fecha_aplicacion:f,id_incidencia:2,clase:'AUSENCIA',estado:'APLICADO',created_at:'2026-12-22T15:00:00Z',...x});
const caso=(id,d,h,x={})=>({id:'c'+id+d,trabajador_id:id,ramo_certificado:'ENFERMEDAD_GENERAL',tipo_certificado:'INICIAL',calificacion_rt:'NO_APLICA',certificado_desde:d,certificado_hasta:h,folio_certificado:'AA000001',estado:'EN_SEGUIMIENTO',created_at:'2026-12-20T15:00:00Z',...x});
const semana=['2026-12-21','2026-12-22','2026-12-23','2026-12-24','2026-12-25','2026-12-26','2026-12-27'];
const correr=x=>F.construir({obraId:'P1',semana:S,...x});
const motivos=r=>r.excluidas.map(x=>[x.trabajador_id,x.desde,x.motivo]);

/* ---------- Plantilla oficial ---------- */
eq(F.COLUMNAS.map(x=>x[1]),['Clave trabajador','Tipo falta','% falta','Certificado IMSS','% pagado por IMSS','Fecha inicio','Fecha fin','Clave tipo de incapacidad','Observaciones'],'encabezados y orden de la plantilla de Aspel NOI 11');
eq(F.HOJA,'Faltas','nombre de la hoja de la plantilla');

/* ---------- Faltas ---------- */
{const r=correr({faltas:[falta('b','2026-12-22'),falta('a','2026-12-23'),falta('a','2026-12-21')],fichas:[ficha('a',10),ficha('b',2)]});
 eq(r.filas.map(x=>[x.clave,x.tipo,x.pct,x.certificado,x.pct_imss,x.desde,x.hasta,x.incapacidad]),[[2,2,100,null,null,'2026-12-22','2026-12-22',null],[10,2,100,null,null,'2026-12-21','2026-12-21',null],[10,2,100,null,null,'2026-12-23','2026-12-23',null]],'un renglón por día, 100 %, ordenado por clave y fecha');}
{const r=correr({faltas:semana.map(f=>falta('a',f)),fichas:[ficha('a',1)]}),s=correr({faltas:semana.map(f=>falta('a',f)),fichas:[ficha('a',1)],domingos:false});
 eq([r.filas.length,s.filas.length,motivos(s)],[7,6,[['a','2026-12-27','DOMINGO']]],'el domingo registrado va, o se excluye a la vista con la casilla');
 eq(F.resumen(r.filas),{renglones:7,personas:1,faltas:7,incapacidades:0,domingos:1},'resumen');}
{const r=correr({faltas:[falta('a','2026-12-20'),falta('a','2026-12-28'),falta('a','2026-12-21',{estado:'ANULADO'}),falta('a','2026-12-22',{clase:'PERCEPCION'}),falta('a','2026-12-23'),falta('a','2026-12-23',{id:'otra'}),falta('a','2026-12-24',{id_incidencia:9}),falta('a','2026-12-26',{id_incidencia:4})],fichas:[ficha('a',1)]});
 eq(r.filas.map(x=>[x.desde,x.tipo]),[['2026-12-23',2],['2026-12-24',9]],'fuera de la semana, anuladas, otras clases y repetidas no salen; tipo 9 conserva su clave');
 eq(motivos(r),[['a','2026-12-26','TIPO']],'un tipo genérico se avisa para captura a mano');}
{const r=correr({faltas:['x','otro','sin','cero','papelera','gemelo1','gemelo2'].map(id=>falta(id,'2026-12-21')),fichas:[ficha('otro',5,{obra_id:'P2'}),ficha('sin',null),ficha('cero',0),ficha('papelera',6,{eliminado:true}),ficha('gemelo1',7),ficha('gemelo2',7)]});
 eq([r.filas.length,Object.fromEntries(motivos(r).map(x=>[x[0],x[2]]))],[0,{x:'SIN_FICHA',otro:'OTRO_CENTRO',sin:'SIN_NUMERO',cero:'SIN_NUMERO',papelera:'SIN_FICHA',gemelo1:'NUMERO_REPETIDO',gemelo2:'NUMERO_REPETIDO'}],'sin clave única en el centro no se exporta');}
{const w=ficha('a',1,{estatus:'BAJA',fecha_baja:'2026-12-22'}),r=correr({faltas:semana.slice(0,4).map(f=>falta('a',f)),fichas:[w]});
 eq([r.filas.map(x=>x.desde),motivos(r).map(x=>x[1])],[['2026-12-21','2026-12-22'],['2026-12-23','2026-12-24']],'la falta del día de la baja va; las posteriores no');
 const re=ficha('b',2,{fecha_baja:'2026-12-07',fecha_reingreso:'2026-12-14'});
 eq(['2026-05-03','2026-05-04','2026-12-07','2026-12-10','2026-12-14','2026-12-21'].map(f=>F.contratado(re,f)),[false,true,true,false,true,true],'reingreso: ciclo anterior, hueco y ciclo vigente');
 eq(['2026-12-21','2026-12-22','2026-12-23'].map(f=>F.contratado({...re,estatus:'BAJA',fecha_baja:'2026-12-22'},f)),[true,true,false],'baja después del reingreso');}

/* ---------- Incapacidades ---------- */
{const r=correr({casos:[caso('a','2026-12-12','2027-01-08',{ramo_certificado:'RIESGO_TRABAJO',calificacion_rt:'SI_TRABAJO',folio_certificado:' bb000004 '}),caso('b','2026-12-24','2026-12-25'),caso('m','2026-12-01','2026-12-23',{ramo_certificado:'MATERNIDAD',folio_certificado:'BB000003'})],fichas:[ficha('a',1),ficha('b',2),ficha('m',3)]});
 eq(r.filas.map(x=>[x.clave,x.tipo,x.pct,x.certificado,x.pct_imss,x.desde,x.hasta,x.incapacidad,x.revisar]),[[1,17,100,'BB000004',100,'2026-12-21','2026-12-27',1,false],[2,1,null,'AA000001',null,'2026-12-24','2026-12-25',2,false],[3,1,null,'BB000003',null,'2026-12-21','2026-12-23',3,false]],'ramo a tipo de falta y clave; el certificado se recorta a la nómina');}
{const r=correr({casos:[caso('a','2026-12-21','2026-12-22'),caso('a','2026-12-22','2026-12-23',{folio_certificado:'AA000002'}),caso('b','2026-12-21','2026-12-22',{folio_certificado:'111111'}),caso('c','2026-12-21','2026-12-22',{folio_certificado:null}),caso('d','2026-12-21','2026-12-22',{ramo_certificado:'SIN_CERTIFICADO'}),caso('e','2026-12-21','2026-12-22',{tipo_certificado:'SIN_CERTIFICADO'}),caso('f','2026-12-21','2026-12-22',{estado:'DESCARTADO'}),caso('g','2026-11-01','2026-12-20'),caso('h',null,null)],
  faltas:[falta('a','2026-12-21'),falta('a','2026-12-24'),falta('b','2026-12-21')],fichas:['a','b','c','d','e','f','g','h'].map((id,i)=>ficha(id,i+1))});
 eq(r.filas.map(x=>[x.clave,x.clase,x.desde]),[[1,'INCAPACIDAD','2026-12-21'],[1,'FALTA','2026-12-24'],[2,'FALTA','2026-12-21']],'la falta cubierta por certificado válido no se duplica; con folio inválido la falta sigue');
 eq(motivos(r).map(x=>x[0]+x[2]).sort(),['aCUBIERTA','aENCIMADA','bFOLIO','cFOLIO','dSIN_CERTIFICADO','eSIN_CERTIFICADO'],'cada incapacidad detenida dice por qué; descartadas y fuera de fecha no aparecen');}
ok(correr({casos:[caso('a','2026-12-21','2026-12-22',{ramo_certificado:'RIESGO_TRABAJO'})],fichas:[ficha('a',1)]}).filas[0].revisar,'riesgo de trabajo sin calificación se marca para revisar');
eq(correr({casos:[caso('a','2026-12-12','2027-01-08')],fichas:[ficha('a',1,{estatus:'BAJA',fecha_baja:'2026-12-23'})]}).filas.map(x=>[x.desde,x.hasta,x.dias]),[['2026-12-21','2026-12-23',3]],'la incapacidad termina con la baja');
eq(Object.keys(F.MOTIVOS).length,11,'todos los motivos tienen texto');

/* ---------- Capturas posteriores al reporte de NOI ---------- */
{const f=correr({faltas:[falta('a','2026-12-21'),falta('b','2026-12-21',{created_at:'2026-12-22T18:00:00+00:00'}),falta('b','2026-12-22',{created_at:'2026-12-22T18:00:05+00:00'})],fichas:[ficha('a',1),ficha('b',2)]}).filas;
 eq([F.tardias(f,'2026-12-22T17:00:00.5+00:00').map(x=>[x.clave,x.dias]),F.tardias(f,null)],[[[2,2]],[]],'sólo lo capturado después de cargar NOI');}

/* ---------- Excel ---------- */
{const r=correr({faltas:[falta('b','2026-12-22')],casos:[caso('a','2026-12-12','2027-01-08',{ramo_certificado:'RIESGO_TRABAJO'})],fichas:[ficha('a',12),ficha('b',40)]});
 const wb=XLSX.read(XLSX.write(F.libro(XLSX,r.filas),{type:'buffer',bookType:'xlsx'}),{type:'buffer',cellNF:true}),ws=wb.Sheets.Faltas;
 eq([wb.SheetNames,ws['!ref']],[['Faltas'],'A1:I3'],'una hoja, encabezado en la fila 1 y nueve columnas');
 eq(['A2','B2','C2','D2','E2','H2'].map(k=>[ws[k].t,ws[k].v]),[['n',12],['n',17],['n',100],['s','AA000001'],['n',100],['n',1]],'números como número y certificado como texto');
 eq(['F2','G2','F3','G3'].map(k=>[ws[k].t,XLSX.SSF.format('dd/mm/yyyy',ws[k].v),ws[k].z]),[['n','21/12/2026','dd/mm/yyyy'],['n','27/12/2026','dd/mm/yyyy'],['n','22/12/2026','dd/mm/yyyy'],['n','22/12/2026','dd/mm/yyyy']],'fechas reales de Excel');
 eq(['D3','E3','H3','I3'].map(k=>ws[k]?.v??null),[null,null,null,null],'la falta deja vacías las columnas de incapacidad');
 ok(!Object.keys(ws).some(k=>ws[k]?.f),'sin fórmulas');}
ok(!/\.(insert|update|upsert|delete)\(|\.rpc\(/.test(fuente),'el módulo no escribe');
ok(!/sal_semanal|\bsdi?\b|sueldo_/i.test(fuente.replace(/\/\*[\s\S]*?\*\//g,'')),'no lee ni usa sueldos');

/* ---------- Vista ---------- */
(async()=>{
 const {document}=parseHTML('<!doctype html><html><body><div id="modals"></div></body></html>');
 const v={...base,document,XLSX};v.globalThis=v;v.window=v;vm.createContext(v);
 vm.runInContext('var OBRA=null;function modal(h,w){document.getElementById("modals").innerHTML=\'<div class="modal \'+w+\'">\'+h+\'</div>\';}function closeModal(){document.getElementById("modals").innerHTML="";}var AVISOS=[],SALUD={salud:true};function toast(m){AVISOS.push(m);}async function ctrlPermisoSalud(){return SALUD;}function semanaBaseObra(o){return o.fecha_inicio;}',v);
 vm.runInContext(idse,v);vm.runInContext(fuente,v);
 const tablas={incidencias_empleados:[...semana.map(f=>falta('a',f)),falta('b','2026-12-14',{created_at:'2026-12-22T18:00:00Z'})],control_casos_imss:[caso('c','2026-12-12','2027-01-08',{ramo_certificado:'RIESGO_TRABAJO'})],
  trabajadores:[ficha('a',10),ficha('b',20),ficha('c',30)],control_cierres_nomina:[{desde:'2026-12-14',hasta:'2026-12-20',archivo_noi:'NOMINA PRUEBA.xlsx',noi:[{created_at:'2026-12-18T18:00:00.5+00:00'}]}]};
 const consultas=[];let ctx={},retener=null,fallo=null;
 const consulta=t=>{const q={t,sel:'',f:[]};const p=new Proxy({},{get:(_,k)=>k==='q'?q:(...a)=>{if(k==='select')q.sel=a[0];else q.f.push([k,...a]);return p;}});return p;};
 v.PLATINUM_PERSONAL={contexto:()=>ctx,vigente:x=>x===ctx,leer:async(t,k,f)=>{const q=f(consulta(t)).q;consultas.push(q);if(retener)await retener;if(fallo===t)throw Error('sin conexión');
  const val=(m,col)=>q.f.find(x=>x[0]===m&&x[1]===col)?.[2];
  let filas=tablas[t];
  if(t==='incidencias_empleados')filas=filas.filter(x=>x.fecha_aplicacion>=val('gte','fecha_aplicacion')&&x.fecha_aplicacion<=val('lte','fecha_aplicacion'));
  if(t==='control_casos_imss')filas=filas.filter(x=>x.certificado_desde<=val('lte','certificado_desde')&&x.certificado_hasta>=val('gte','certificado_hasta'));
  if(t==='trabajadores')filas=filas.filter(x=>val('in','id').includes(x.id));
  if(t==='control_cierres_nomina')filas=filas.filter(x=>x.desde===val('eq','snapshot->>desde')&&x.hasta===val('eq','snapshot->>hasta'));
  return {filas:plano(filas)};}};
 v.PLATINUM_PERIODOS={estricto:()=>false,fechaLocal:()=>'2026-12-23',cargar:async()=>({periodos:[]})};
 const $=id=>document.getElementById(id),A=v.PLATINUM_FALTAS_NOI,filas=()=>[...document.querySelectorAll('#fnoi-tabla tbody tr')].map(tr=>[...tr.children].map(td=>td.textContent));
 await A.abrir();ok(v.AVISOS.pop().includes('Selecciona un centro'),'sin centro no abre');
 v.OBRA={id:'P1',nombre:'INFONAVIT PRUEBA',empresa_codigo:'PLATINUM',fecha_inicio:'2026-03-30'};
 const abriendo=A.abrir();ok($('fnoi-excel').disabled&&$('fnoi-estado').textContent.includes('Consultando'),'sin Excel mientras consulta');await abriendo;
 eq($('fnoi-estado').textContent,'7 días de falta y 1 incapacidad · 2 personas · Semana 39 · 21–27 dic 2026 · Ejercicio 2026','abre en la nómina vigente del centro con su conteo');
 eq([filas().length,filas()[0].slice(0,7),filas()[7].slice(0,7)],[8,['10','PATERNO MATERNO NOMBRE a','Falta','2','21/12/2026','21/12/2026',''],['30','PATERNO MATERNO NOMBRE c','Incapacidad · riesgo de trabajo','17','21/12/2026','27/12/2026','AA000001']],'tabla con lo que lleva el Excel');
 ok($('fnoi-avisos').textContent.includes('#30')&&$('fnoi-avisos').textContent.includes('no está calificado así'),'riesgo de trabajo sin calificar: aviso');
 ok(!consultas.some(q=>/sal_semanal|sd\b|sdi/.test(q.sel)),'no se consultan sueldos');
 const casilla=$('fnoi-domingos');casilla.onchange({target:{checked:false}});
 eq([filas().length,$('fnoi-excluidas').hidden,$('fnoi-excluidas').textContent.includes('Domingo no incluido')],[7,false,true],'sin domingo: sale de la tabla y queda a la vista');casilla.onchange({target:{checked:true}});
 const escritos=[],bitacora=[];v.XLSX={...XLSX,writeFile:(wb,nombre)=>escritos.push({wb,nombre})};v.registrarExportacion=async(wb,nombre)=>bitacora.push([nombre,plano(wb.__auditObraIds)]);
 $('fnoi-excel').onclick();
 eq([escritos[0].nombre,escritos[0].wb.Sheets.Faltas['!ref'],bitacora],['NOI_FALTAS_PLATINUM_INFONAVIT_PRUEBA_2026_S39.xlsx','A1:I9',[['NOI_FALTAS_PLATINUM_INFONAVIT_PRUEBA_2026_S39.xlsx',['P1']]]],'Excel con centro y semana, registrado en la bitácora de exportaciones');
 // Semana anterior, con el reporte de NOI ya cargado y una falta capturada después.
 const sel=$('fnoi-semana'),s38=A._estado().semanas.find(s=>s.numero===38);await sel.onchange({target:{value:s38.id}});
 ok($('fnoi-estado').textContent.startsWith('1 día de falta y 1 incapacidad'),'cambia de semana y vuelve a consultar');
 ok(/18\/12\/2026.*NOMINA PRUEBA\.xlsx.*2 personas, así que NOI pudo pagar completo: #20 .*\(1 día\), #30 .*\(7 días\)/.test($('fnoi-avisos').textContent),'avisa quién quedó fuera de la nómina ya calculada');
 // Sin permiso de salud no se consultan certificados y se dice.
 v.SALUD={salud:false};consultas.length=0;await $('fnoi-recargar').onclick();
 ok(!consultas.some(q=>q.t==='control_casos_imss')&&$('fnoi-avisos').textContent.includes('no ve incapacidades')&&filas().length===1,'sin permiso de salud: sólo faltas');
 v.SALUD={salud:false,error:'x'};await $('fnoi-recargar').onclick();ok($('fnoi-avisos').textContent.includes('No se pudo comprobar'),'permiso no comprobado: se distingue');v.SALUD={salud:true};
 // Una lectura de apoyo fallida no detiene; la de faltas sí y no deja generar.
 fallo='control_cierres_nomina';await $('fnoi-recargar').onclick();ok(!$('fnoi-excel').disabled&&$('fnoi-avisos').textContent.includes('No se pudo revisar si esta semana'),'sin historial de NOI se puede generar y se dice');
 fallo='incidencias_empleados';await $('fnoi-recargar').onclick();eq([$('fnoi-excel').disabled,$('fnoi-estado').getAttribute('role'),filas().length],[true,'alert',0],'si fallan las faltas no hay archivo parcial');fallo=null;
 // Respuesta tardía al cambiar de centro.
 let soltar;retener=new Promise(r=>soltar=r);const vieja=$('fnoi-recargar').onclick();v.OBRA={...v.OBRA,id:'P2',nombre:'OTRO CENTRO'};ctx={};soltar();retener=null;await vieja;
 eq([$('fnoi-excel').disabled,filas().length],[true,0],'la respuesta del centro anterior se descarta');
 const antes=escritos.length;$('fnoi-excel').onclick();eq(escritos.length,antes,'no se genera con otro centro activo');
 v.OBRA.id='P3';tablas.incidencias_empleados=[];tablas.control_casos_imss=[];await A.abrir();
 ok($('fnoi-excel').disabled&&$('fnoi-estado').textContent.startsWith('Sin faltas ni incapacidades')&&filas()[0][0].includes('No hay nada que importar'),'semana sin faltas: no se genera un archivo vacío');
 // Integración: orden de carga, menú y acceso desde Exports contables.
 const mods=JSON.parse(fs.readFileSync('frontend/modulos.json','utf8')).modules,pos=x=>mods.indexOf('frontend/modulos/'+x+'.js');
 ok(pos('109-exportacion-faltas-noi')>pos('100-reporte-idse')&&pos('100-reporte-idse')>0,'carga después del calendario que reutiliza');
 ok(fs.readFileSync('frontend/index.template.html','utf8').includes('sbGo(()=>PLATINUM_FALTAS_NOI.abrir(),this)')&&fs.readFileSync('frontend/modulos/18-exportacion-banca-tarjetas.js','utf8').includes('PLATINUM_FALTAS_NOI.abrir()'),'accesos en el menú y en Exports contables');
 console.log('PASS faltas para NOI: '+n+' comprobaciones · plantilla oficial, faltas por día, certificados recortados a la nómina, bajas y reingresos, claves únicas, permisos de salud, capturas tardías y Excel releído. Sin importación real en NOI.');
})().catch(e=>{console.error(e);process.exit(1);});
