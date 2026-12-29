// Valores fiscales con vigencia: cada cálculo toma el valor de su fecha, se detiene con un mensaje claro si falta y el
// administrador captura el año siguiente con vista previa y confirmación. Los valores de 2027 de esta prueba son ficticios.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{parseHTML}=require('linkedom');
const lee=n=>fs.readFileSync('frontend/modulos/'+n+'.js','utf8');let n=0;
const J=x=>JSON.parse(JSON.stringify(x)),eq=(a,b,m)=>{assert.deepEqual(J(a),J(b),m);n++;},ok=(c,m)=>{assert(c,m);n++;},falla=(f,rx,m)=>{assert.throws(f,rx,m);n++;};
const {document}=parseHTML('<html><body><div id="modals"></div></body></html>');
let hoy='2026-12-23',rpcs=[],respuesta=null,avisos=[],confirma=true;
const box={document,console,Date,Math,Number,String,Array,Object,Set,Map,JSON,Error,Promise,today:()=>hoy,$:id=>document.getElementById(id),WORKERS:[],OBRA:null,
 PERIODOS:{SEMANAL:{dias:7},QUINCENAL:{dias:15}},periodoPago:w=>w.periodo_pago,money:v=>Number(v).toFixed(2),fmtD:f=>f?String(f).slice(0,10).split('-').reverse().join('/'):'',
 esc:v=>String(v??'').replaceAll('<','&lt;'),toast:(m,t)=>avisos.push([m,t]),confirm:()=>confirma,prompt:()=>null,modal:h=>{document.getElementById('modals').innerHTML=h;},closeModal(){},
 ctrlTabla:(c,f)=>'<table><tr>'+c.map(x=>'<th>'+x+'</th>').join('')+'</tr>'+f.join('')+'</table>',puestoDatosCentral:()=>null,fullName:w=>w.nombres,
 sb:{rpc:async(f,p)=>{rpcs.push([f,J(p)]);return respuesta(f,p);}}};
box.window=box;vm.createContext(box);
vm.runInContext(lee('27-fiscal-costos'),box);vm.runInContext(lee('72-aguinaldo-nucleo')+'\n'+lee('94-jornada-extra-core'),box);

// 1) Valores 2026 exactos y vigencia por fecha.
const v26=box.FISC('2026-06-15');
eq([v26.sm,v26.sm_frontera,v26.uma,v26.umi,v26.isn,v26.seg,v26.subsidio_pct,v26.subsidio_tope_mensual,v26.tarifa.length,v26.ceav.length],[315.04,440.87,117.31,100.81,3,15,15.02,11492.66,11,8],'valores 2026');
eq(v26.provisional,[],'2026 está completo');eq(box.FISC('2025-12-31',true).sm,278.80,'2025 conserva su mínimo');
eq([box.FISC('2026-01-31',true).uma,box.FISC('2026-02-01',true).uma,box.FISC('2027-01-31',true).uma],[113.14,117.31,117.31],'la UMA cambia el 1 de febrero');
eq([box.FISC('2026-01-31',true).subsidio_pct,box.FISC('2026-02-01',true).subsidio_pct],[15.59,15.02],'subsidio de enero 2026');

// 2) Enero de 2027 sin capturar: lo ordinario se estima y queda anotado; lo definitivo se detiene y dice qué, desde cuándo y quién.
const prov=box.FISC('2027-01-05');eq(prov.sm,315.04);eq(prov.provisional,['SM_GENERAL'],'queda anotado como provisional');
falla(()=>box.FISC('2027-01-05',true).tarifa,/Falta capturar «Tarifa mensual de ISR» para el 05\/01\/2027.*terminó el 31\/12\/2026.*administrador.*Sistema → Valores fiscales/);
falla(()=>box.PLATINUM_JORNADA.smVigente('2027-01-05'),/salario mínimo validado.*Valores fiscales/);falla(()=>box.PLATINUM_AGUINALDO.umaVigente('2027-02-01'),/UMA validada.*Valores fiscales/);
eq(box.valoresFiscalesFaltantes('2026-11-15','2026-12-15'),[],'en noviembre todavía no avisa');
const faltan=box.valoresFiscalesFaltantes('2026-12-23','2027-01-23');eq(faltan.length,10,'desde diciembre avisa lo que falta para enero');eq([...new Set(faltan.map(x=>x.desde))],['2027-01-01']);
ok(!faltan.some(x=>x.clave==='UMA'),'la UMA de 2026 sigue vigente en enero');eq(box.valoresFiscalesFaltantes('2027-01-15','2027-02-15').find(x=>x.clave==='UMA').desde,'2027-02-01');

// 3) La tabla del servidor manda; 2026 no cambia al capturar 2027.
const servidor=(extra=[])=>[...box.FISC.base.map((v,i)=>({...J(v),id:i+1,fuente:v.fuente||'FUENTE',protegido:true,valor:v.clave.startsWith('ISR_')?v.valor.map((t,k)=>[t[0],k===v.valor.length-1?null:t[1],t[2],t[3]]):v.valor})),...extra];
const casos=[500,2100.5,4321.09,9999.99],antes=casos.map(x=>box.isrTarifa(x,7*12/365,false,'2026-12-18'));
(async()=>{
 const tarifa27=servidor().find(v=>v.clave==='ISR_MENSUAL').valor.map((t,i,a)=>[i?box.redondearCentavos(a[i-1][1]*2)+.01:.01,t[1]==null?null:box.redondearCentavos(t[1]*2),t[2]*2,t[3]]);
 respuesta=()=>({data:{administrador:true,historial:[],valores:servidor([{id:90,clave:'ISR_MENSUAL',desde:'2027-01-01',hasta:'2027-12-31',fuente:'FICTICIA',valor:tarifa27},{id:91,clave:'SM_GENERAL',desde:'2027-01-01',hasta:'2027-12-31',fuente:'FICTICIA',valor:400}])},error:null});
 ok(await box.cargarValoresFiscales());eq(box.FISC('2027-01-05',true).sm,400);eq(box.FISC('2027-01-05',true).tarifa.at(-1)[1],1e12,'último renglón sin límite');
 eq(casos.map(x=>box.isrTarifa(x,7*12/365,false,'2026-12-18')),antes,'2026 idéntico al centavo');ok(casos.some((x,i)=>box.isrTarifa(x,7*12/365,false,'2027-01-08')!==antes[i]),'enero usa su propia tarifa');
 eq(box.PLATINUM_JORNADA.smVigente('2027-01-05').general,400);
 respuesta=()=>({data:null,error:{message:'sin red'}});eq(await box.cargarValoresFiscales(),null);eq(box.FISC('2027-01-05',true).sm,400,'si la consulta falla conserva lo último leído');
 respuesta=()=>{throw Error('sin red');};eq(await box.cargarValoresFiscales(),null,'tampoco detiene la entrada');
 // Al entrar y antes de calcular una nómina reintenta; si no se pueden leer, la nómina no se calcula con los del año anterior.
 const bien=()=>({data:{administrador:true,historial:[],valores:servidor()},error:null}),esperas=[];box.setTimeout=(f,ms)=>{esperas.push(ms);f();};
 let van=0;respuesta=()=>++van<3?{data:null,error:{message:'sin red'}}:bien();ok(await box.cargarValoresFiscales(3));eq([van,esperas],[3,[600,1200]],'lee al tercer intento');
 van=0;respuesta=()=>{van++;return {data:{valores:[]},error:null};};await assert.rejects(box.valoresFiscalesFrescos(),e=>e.fiscal===true&&/No se pudieron leer los valores fiscales vigentes.*Revisa la conexión/.test(e.message));n++;eq(van,3,'tres intentos y se detiene');
 van=0;respuesta=()=>{van++;return {data:null,error:{code:'42501',message:'Sin permiso para consultar los valores fiscales'}};};eq([await box.cargarValoresFiscales(3),van],[null,1],'sin permiso no insiste ni retrasa la entrada');
 await assert.rejects(box.valoresFiscalesFrescos(),e=>e.fiscal===true&&/Tu sesión terminó o tu cuenta no tiene permiso/.test(e.message)&&!/conexión/.test(e.message));n++;
 // Una respuesta que salió antes y llega tarde no pisa los valores más recientes.
 {const uma=x=>({data:{valores:[{clave:'UMA',desde:'2026-02-01',hasta:'2027-01-31',valor:x}]},error:null}),salidas=[];respuesta=()=>new Promise(r=>salidas.push(r));
  const vieja=box.cargarValoresFiscales(),reciente=box.cargarValoresFiscales();salidas[1](uma(2));await reciente;salidas[0](uma(1));ok(await vieja);eq(box.valoresFiscalesDe('UMA')[0].valor,2,'conserva la más reciente');}
 respuesta=bien;await box.valoresFiscalesFrescos();ok(/if\(!await cargarValoresFiscales\(\)&&!cargarValoresFiscales\.negado\)cargarValoresFiscales\(3\);/.test(lee('01-sesion-centros-sincronizacion')),'la entrada lee una vez y, si falla, sigue intentando sin detenerse');
 ok(/Promise\.all\(\[calendariosDeCentros\(ids\),valoresFiscalesFrescos\(\)\]\)/.test(lee('13-control-salarial-diferenciales')),'el libro por contratista también los lee de nuevo');

 // 4) Pantalla del administrador.
 respuesta=(f,p)=>({data:{administrador:true,historial:[],valores:servidor()},error:null});
 await box.openValoresFiscales();const texto=()=>document.getElementById('modals').textContent;
 ok(texto().includes('Falta')&&texto().includes('desde el 01/01/2027'));ok(texto().includes('$315.04'));eq(document.getElementById('vf-capturar').hidden,false,'el administrador puede capturar');
 box.vfCapturar();const pon=(k,v)=>{const e=document.getElementById('vf-'+k);assert(e,'vf-'+k);e.value=v;};
 eq([document.getElementById('vf-SM_GENERAL-desde').getAttribute('value'),document.getElementById('vf-SM_GENERAL-hasta').getAttribute('value'),document.getElementById('vf-UMA-desde').getAttribute('value')],['2027-01-01','2027-12-31','2027-02-01'],'propone la vigencia siguiente');
 box.vfPrevia();ok(document.getElementById('vf-error').textContent.includes('Captura al menos un valor'));
 pon('SM_GENERAL-valor','330.79');box.vfPrevia();ok(/fuente oficial/.test(document.getElementById('vf-error').textContent),'exige la fuente');
 pon('SM_GENERAL-fuente','FUENTE FICTICIA DE PRUEBA');box.vfPrevia();ok(/fecha en que se publicó/.test(document.getElementById('vf-error').textContent),'exige la fecha de publicación');
 pon('SM_GENERAL-publicacion','2026-12-09');rpcs=[];box.vfPrevia();eq(rpcs,[],'la vista previa no guarda');ok(document.getElementById('vf-previa').textContent.includes('330.79')&&document.getElementById('vf-previa').textContent.includes('5.00%'));
 confirma=false;await box.vfGuardar();eq(rpcs,[],'sin confirmación no guarda');
 confirma=true;await box.vfGuardar();eq(rpcs[0],['control_valores_fiscales',{p_accion:'GUARDAR',p:{confirmar:true,valores:[{clave:'SM_GENERAL',desde:'2027-01-01',hasta:'2027-12-31',valor:330.79,fuente:'FUENTE FICTICIA DE PRUEBA',fecha_publicacion:'2026-12-09'}]}}]);
 respuesta=()=>({data:{administrador:false,historial:[],valores:servidor()},error:null});await box.openValoresFiscales();eq(document.getElementById('vf-capturar').hidden,true,'quien no administra sólo consulta');

 // 5) Ningún módulo de cálculo vuelve a traer importes del año escritos a mano.
 for(const m of ['05-alta-edicion','08-retenciones-incidencias','10-proyeccion-nomina','29-bajas-creditos-motor','30-contratistas-alertas','33-finiquitos','46-papeles-prestaciones','48-isr-mensual-quincenal','52-motor-nomina-semanal','53-motor-nomina-quincenal','54-asignacion-motores-nomina','57-calendario-trabajador'])
  ok(!/\b(315\.04|440\.87|117\.31|100\.81|11492\.66|15\.02)\b/.test(lee(m).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm,'')),m);
 console.log(`PASS valores fiscales con vigencia: ${n} comprobaciones; 2026 exacto, avisos de lo que falta, bloqueo claro, captura con vista previa y confirmación.`);
})().catch(e=>{console.error(e);process.exitCode=1;});
