/* «Proyección por contratista»: sólo los contratistas con personal en el centro y las fechas elegidas, con las casillas vacías.
   Código real de 00, 13, 20, 22, 54 y 98; centros, contratistas y personas ficticios. */
'use strict';
const assert=require('node:assert/strict'),{partes,pagina,modulo,espera}=require('./soporte_interfaz.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),b,m);n++;};
const w=(id,obra_id,contratista,x={})=>({id,obra_id,contratista,no_trab:1,estatus:'ACTIVO',fecha_alta:'2026-08-03',periodo_pago:'SEMANAL',eliminado:false,...x});
const baja=(id,o,c,fecha_baja,x)=>w(id,o,c,{estatus:'BAJA',fecha_baja,...x});
const GENTE=[w('1','jar','CONTRATISTA UNO'),w('2','jar',' CONTRATISTA UNO '),w('3','jar','CONTRATISTA DOS'),
 baja('4','jar','SE FUE HACE MESES','2026-09-14'),baja('5','jar','TERMINO ESTA SEMANA','2026-12-23'),baja('6','jar','TERMINO EL PRIMER DIA','2026-12-21'),
 w('7','jar','ENTRA DESPUES',{fecha_alta:'2027-01-11'}),w('8','jar','SIN ACTIVAR',{estatus:'PENDIENTE'}),w('9','jar','  '),
 w('10','inf','CONTRATISTA TRES'),w('11','inf','CONTRATISTA UNO'),w('12','inf','Ñandú'),w('13','adm','OFICINA',{periodo_pago:'QUINCENAL'})];
const OBRAS=[['jar','CENTRO JAR','PLATINUM'],['inf','CENTRO INF','PLATINUM'],['adm','CENTRO ADM','PLATINUM'],['vac','CENTRO VACIO','PLATINUM'],['jir','CENTRO JIR','JIRE']]
 .map(([id,nombre,empresa_codigo])=>({id,nombre,empresa_codigo,activa:true,fecha_inicio:'2026-06-15'}));
function abrir({obra='jar',gente=GENTE,empresa='PLATINUM',html='',periodos=[]}={}){
 const p=pagina(html,{NAV_STEP:'trabajadores',NAV_BUSY:false,NAV_MENU_ACCION:null,VIEW:'trab',Date:class extends Date{constructor(...x){super(...(x.length?x:['2026-12-23T12:00:00-06:00']));}}});
 // linkedom no refleja el valor elegido de una lista.
 const S=Object.getPrototypeOf(p.document.createElement('select'));Object.defineProperty(S,'value',{configurable:true,get(){return this._v??(this.querySelector('option[selected]')||this.querySelector('option'))?.getAttribute('value')??'';},set(v){this._v=v;}});
 p.usar(modulo('00')+partes('08',['periodoPago','retFecha','retSumarDias'])+partes('10',['proySelector','pySemanaSel','proyFiniquitosSemana','proyQuincenaDeOtroCiclo'])+partes('22',['asVigenteSemana','asSinServicioSemana'])+partes('29',['isoWeekDe'])
  +partes('54',['periodoPropioDe','rangoPropioDe'])+modulo('98')+partes('13',['pcConPresencia','pcContratistas','pcSellados','pcMarcarTodos','openProyContratista','pcSemanaTrabajador','pcExigirMismasFechas','exportProyContratista']));
 p.sincronizado=0;Object.assign(p,{prepararVentana(){},recordarFicha(){},avisos:[],semSincroniza(a,b,c,cb){p.sincronizado++;cb?.();},periodoSincroniza(x,cb){p.sincronizado++;cb?.();},weekBounds:()=>['2026-12-21','2026-12-27'],isoWeek:()=>28,semObra:()=>28});
 const sb={rpc:async(f,a)=>({data:{obra_id:a.p_datos.obra_id,empresa_codigo:'JIRE',periodos},error:null})};
 p.pcDatosFrescos=async()=>({all:gente});p.correr('toast=(m,t)=>avisos.push([m,t])');
 p.fijar({sb,USER:{id:'u'},OBRAS,OBRA:OBRAS.find(o=>o.id===obra),EMPRESA_ACTIVA:empresa,CONTRATISTAS:[{nombre:'DEL CATALOGO SIN GENTE'}]});
 const caja=()=>p.document.getElementById('pc-cts'),casillas=()=>[...caja().querySelectorAll('input[type=checkbox]')];
 return Object.assign(p,{caja,casillas,lista:()=>casillas().map(x=>x.parentElement.textContent.trim()),marcados:()=>casillas().filter(x=>x.checked).map(x=>x.parentElement.textContent.trim()),
  marcar:(...cs)=>casillas().forEach(x=>{if(cs.includes(x.parentElement.textContent.trim()))x.checked=true;}),
  poner:(id,v,evento)=>{const c=p.document.getElementById(id),codigo=c.getAttribute('on'+evento);c.value=v;p.__c=c;p.correr('(function(){'+codigo+'}).call(__c)');}});
}
(async()=>{
 // Abre con el centro en pantalla: ni los de otros centros, ni los del catálogo, ni quien se fue antes, ni quien aún no entra.
 {const p=abrir();await p.openProyContratista();eq(p.avisos,[],'abre sin errores');
  const semana=['CONTRATISTA DOS','CONTRATISTA UNO','TERMINO EL PRIMER DIA','TERMINO ESTA SEMANA'];
  eq(p.lista(),semana,'sólo con personal en el centro; las bajas de la semana cuentan por su finiquito');eq(p.marcados(),[],'todas vacías');
  assert.match(p.caja().textContent,/CENTRO JAR/);n++;
  // Fechas: la semana siguiente ya no trae a los que terminaron; lo marcado se conserva, también mientras se escribe el año.
  p.marcar('CONTRATISTA UNO','TERMINO ESTA SEMANA');p.poner('pc-d2','0002-01-03','input');eq(p.lista(),[],'fechas al revés');assert.match(p.caja().textContent,/Revisa las fechas/);n++;
  p.poner('pc-d1','2026-12-28','input');p.poner('pc-d2','2027-01-03','input');eq([p.lista(),p.marcados()],[['CONTRATISTA DOS','CONTRATISTA UNO'],['CONTRATISTA UNO']],'semana siguiente');
  p.poner('pc-d1','2026-12-21','input');p.poner('pc-d2','2026-12-27','input');eq([p.lista(),p.marcados()],[semana,['CONTRATISTA UNO','TERMINO ESTA SEMANA']],'al volver a las fechas vuelve lo marcado');
  p.casillas()[p.lista().indexOf('TERMINO ESTA SEMANA')].checked=false;p.poner('pc-periodo','TODOS','change');eq(p.marcados(),['CONTRATISTA UNO'],'lo que se desmarca queda desmarcado');
  p.poner('pc-sem','28','input');eq([p.marcados(),p.sincronizado],[['CONTRATISTA UNO'],2],'el número de semana y el tipo de periodo también actualizan la lista');
  p.poner('pc-d1','2026-09-07','input');p.poner('pc-d2','2026-09-13','input');eq(p.lista(),['CONTRATISTA DOS','CONTRATISTA UNO','SE FUE HACE MESES','TERMINO EL PRIMER DIA','TERMINO ESTA SEMANA'],'en una semana pasada salen los de esa semana');
  // Centro: cambia la lista y empieza vacía.
  p.poner('pc-d1','2026-12-21','input');p.poner('pc-d2','2026-12-27','input');p.poner('pc-obra','inf','change');eq([p.lista(),p.marcados()],[['CONTRATISTA TRES','CONTRATISTA UNO','Ñandú'],[]],'otro centro');
  p.poner('pc-obra','jar','change');eq(p.marcados(),[],'al regresar tampoco trae lo de antes');
  p.poner('pc-obra','','change');eq([p.lista(),p.marcados()],[['CONTRATISTA DOS','CONTRATISTA TRES','CONTRATISTA UNO','Ñandú','OFICINA','TERMINO EL PRIMER DIA','TERMINO ESTA SEMANA'],[]],'todos los centros de la empresa, sin repetir');
  p.poner('pc-obra','vac','change');eq(p.lista(),[],'centro sin personal');assert.match(p.caja().textContent,/Ningún contratista tiene personal en CENTRO VACIO del 21\/12\/2026 al 27\/12\/2026/);n++;
  // Seleccionar todos y cierre: elegir contratistas no es información por guardar.
  p.poner('pc-obra','inf','change');p.pcMarcarTodos();eq(p.marcados(),p.lista(),'seleccionar todos');
  p.poner('pc-obra','jar','change');for(const x of p.casillas().slice(0,2))p.escribir(x,true,'change');
  eq([p.marcados().length,p.correr("CAPTURA.aviso(document.getElementById('modals'))")],[2,''],'cancelar no pregunta por las casillas marcadas');
  // Volver a abrir la ventana empieza de cero.
  await p.openProyContratista();eq(p.marcados(),[],'al abrir otra vez');}
 // Desde «Proyección de nómina» con otra semana elegida: la lista es de esas fechas.
 {const p=abrir({html:'<input id="py-sem" value="13"><input id="py-d1" value="2026-09-07"><input id="py-d2" value="2026-09-13"><select id="py-periodo"><option value="SEMANAL" selected>S</option></select>'});
  await p.openProyContratista();eq(p.lista().includes('SE FUE HACE MESES'),true,'usa las fechas que ya estaban elegidas');}
 // Al generar se vuelve a leer: quien no se ofreció se agrega sin marcar y se avisa, en vez de quedarse fuera en silencio.
 for(const [caso,cambia] of [['registrado con la ventana abierta',p=>{p.pcDatosFrescos=async()=>({all:[...GENTE,w('90','jar','RECIEN REGISTRADO')],altas:[],historicos:[]});}],
  ['sólo en la nómina autorizada',p=>{p.sellada={cierres:[{estado:'BORRADOR',snapshot:{modelo:{filas:[{w:{contratista:'DE UN BORRADOR'}}]}}},{estado:'PAGADO',snapshot:{modelo:{filas:[{w:{contratista:'RECIEN REGISTRADO'}},{w:{contratista:'CONTRATISTA UNO'}},{w:{contratista:'QUINCENAL AJENO',periodo_pago:'QUINCENAL'}}]}}}]};}]]){
  const p=abrir();p.sellada=null;p.pcDatosFrescos=async()=>({all:GENTE,altas:[],historicos:[]});p.pcVersiones=async()=>p.sellada;p.PLATINUM_FLOWS={filtrarAbiertos:(act,fins)=>({act,fins})};p.proyLeerFiniquitos=async()=>{throw Error('SIGUE');};
  await p.openProyContratista();cambia(p);p.marcar('CONTRATISTA UNO');await p.exportProyContratista();
  eq([p.avisos.length,p.marcados()],[1,['CONTRATISTA UNO']],caso+': no genera y conserva lo marcado');assert.match(p.avisos[0][0],/la lista no incluía a RECIEN REGISTRADO\. Ya aparece, sin marcar/);n++;
  eq(p.lista(),['CONTRATISTA DOS','CONTRATISTA UNO','RECIEN REGISTRADO','TERMINO EL PRIMER DIA','TERMINO ESTA SEMANA'],caso+': ya aparece');
  await p.exportProyContratista();assert.match(p.avisos[1][0],/SIGUE/,'al volver a generar continúa');n++;
  p.poner('pc-d1','2026-12-28','input');p.poner('pc-d2','2027-01-03','input');eq(p.lista().includes('RECIEN REGISTRADO'),caso.startsWith('registrado'),caso+': lo autorizado sólo vale para sus fechas');}
 // Un solo contratista: no hace falta el botón.
 {const p=abrir({gente:[GENTE[0]]});await p.openProyContratista();eq([p.lista(),/Seleccionar todos/.test(p.caja().textContent)],[['CONTRATISTA UNO'],false],'uno solo');}
 // Centro quincenal: abre en su quincena con su contratista.
 {const p=abrir({obra:'adm'});await p.openProyContratista();eq([p.document.getElementById('pc-periodo').value,p.lista()],['QUINCENAL',['OFICINA']],'quincenal');}
 // Centro con calendario NOI: la lista sigue al periodo que abre la pantalla y al que se elige después.
 {const NOI=(periodo_id,numero_noi,semana,desde,hasta)=>({periodo_id,numero_noi,semana,desde,hasta,empresa_codigo:'JIRE',anio:2026,periodicidad:'SEMANAL',clase:'ORDINARIO',claves_compatibles:[semana]});
  const p=abrir({obra:'jir',empresa:'JIRE',gente:[w('1','jir','CONTRATISTA UNO'),baja('2','jir','TERMINO ANTES','2026-12-21')],periodos:[NOI('a',52,21,'2026-12-16','2026-12-22'),NOI('b',53,22,'2026-12-23','2026-12-29')]});
  await p.openProyContratista();await espera(20);
  eq([p.avisos,p.document.getElementById('pc-d1').value,p.lista(),p.marcados()],[[],'2026-12-23',['CONTRATISTA UNO'],[]],'abre en su periodo NOI, no en la semana de lunes a domingo');
  p.marcar('CONTRATISTA UNO');{const s=p.document.getElementById('pc-per');s.value='a';s.dispatchEvent(new p.Event('change',{bubbles:true}));}
  eq([p.document.getElementById('pc-d1').value,p.lista(),p.marcados()],['2026-12-16',['CONTRATISTA UNO','TERMINO ANTES'],['CONTRATISTA UNO']],'otro periodo NOI');
  p.poner('pc-obra','jir','change');await espera(20);eq([p.lista().length>0,p.marcados(),p.avisos],[true,[],[]],'elegir el centro otra vez la deja vacía');}
 console.log('PASS contratistas del centro en la proyección: '+n+' comprobaciones.');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
