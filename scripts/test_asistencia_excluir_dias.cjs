// Listas de asistencia: «Excluir días» (2026-12-19). Código real del módulo 22 sobre DOM sintético (linkedom) y datos
// ficticios: casillas por día del rango, aviso, Excel sin la columna excluida y con «NO LABORABLE» en PERÍODO. La exclusión
// se guarda por fecha en la configuración compartida (config 'asistencia_dias_excluidos'), así vale en todos los centros,
// razones sociales, usuarios y equipos; quien no puede escribir (o si falla la red) la conserva sólo en su navegador.
// Varias pestañas y varios usuarios a la vez no se pisan. Revisión de firmas con los días reales.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{parseHTML}=require('linkedom'),XLSX=require('xlsx-js-style');
const root=path.resolve(__dirname,'..');
const src=fs.readFileSync(path.join(root,'frontend/modulos/22-asistencia-directorio.js'),'utf8'),excel=fs.readFileSync(path.join(root,'frontend/modulos/07-exportacion-corporativa.js'),'utf8');
const JORNADA=require(path.join(root,'frontend/modulos/94-jornada-extra-core.js'));
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;},eq=(a,b,m)=>{const j=x=>x===undefined?x:JSON.parse(JSON.stringify(x));assert.deepEqual(j(a),j(b),m);n++;};   // arreglos del contexto vm: se comparan por valor
const S39=['2026-12-21','2026-12-27'],S40=['2026-12-28','2027-01-03'],CLAVE_CFG='asistencia_dias_excluidos',CLAVE_LS='platinum_asistencia_dias_excluidos';
const gente=[1,2,3].map(i=>({id:'t'+i,no_trab:i,nombres:'PERSONA FICTICIA '+i,nss:'0000000000'+i,estatus:'ACTIVO',fecha_alta:'2026-01-05'}));
const tick=()=>new Promise(r=>setImmediate(r));
const copia=x=>x==null?x:JSON.parse(JSON.stringify(x));
// Base compartida (tabla config) y su cliente: cada respuesta llega en otro turno, como por la red.
function baseConfig(){return {filas:new Map(),impresas:[],escrituras:0,intentos:0};}
function cliente(db,perfil){
 return {from:t=>{if(t==='asistencia_listas_impresas')return {insert:async f=>{db.impresas.push(copia(f));return {error:null};}};
  assert.equal(t,'config','sólo se toca la tabla config y la constancia de la lista impresa');let clave=null;
  const q={select:c=>{assert.equal(c,'valor');return q;},eq:(c,v)=>{assert.equal(c,'clave');clave=v;return q;},
   maybeSingle:async()=>{await tick();if(perfil.sinRed)return {data:null,error:{message:'sin red'}};const f=db.filas.get(clave);return {data:f?{valor:copia(f.valor)}:null,error:null};},
   upsert:async fila=>{db.intentos++;await tick();if(perfil.sinRed)return {error:{message:'sin red'}};
    if(!perfil.escribe)return {error:{message:'new row violates row-level security policy for table "config"'}};
    eq(Object.keys(fila).sort(),['actualizado_por','clave','valor'],'sólo clave, valor y quién');
    db.filas.set(fila.clave,copia(fila));db.escrituras++;return {error:null};}};
  return q;}};
}
// Almacenamiento del navegador: compartido entre pestañas y centros de un mismo navegador.
function almacen({bloqueado=false,inicial={}}={}){const m=new Map(Object.entries(inicial));
 return {m,getItem:k=>{if(bloqueado)throw Error('bloqueado');return m.has(k)?m.get(k):null;},setItem:(k,v)=>{if(bloqueado)throw Error('bloqueado');m.set(k,String(v));}};}
const locales=ls=>JSON.parse(ls.m.get(CLAVE_LS)||'{}');
// Una pestaña: usuario (escribe o no), navegador (almacenamiento), centro y semana. CFGEMP se carga al iniciar sesión.
function pestana(nombre,{db,ls,rango=S39,escribe=true,sinRed=false}){
 const {document}=parseHTML('<!doctype html><html><body></body></html>');
 const toasts=[],descargas=[],perfil={escribe,sinRed};
 const CFGEMP={};db.filas.forEach((f,k)=>{CFGEMP[k]=copia(f.valor);});
 const box={XLSX,Date,Math,String,Number,Array,Object,JSON,Set,Map,console,document,localStorage:ls,PLATINUM_JORNADA:JORNADA,
  OBRA:{id:'o-'+nombre,nombre,ubicacion:'UBICACIÓN FICTICIA'},WORKERS:gente,ALTAS_CORTAS:[],VAC:[],vacEsAjuste:()=>false,CFGEMP,
  sb:cliente(db,perfil),USER:{id:'u-'+nombre,email:'usuario.ficticio@ejemplo.test'},puedeEditarTrabajador:()=>perfil.escribe,
  $:id=>document.getElementById(id),esc:s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),
  fullName:w=>w.nombres,fmtD:f=>f,toast:(m,t)=>toasts.push([t,m]),dl:(wb,nom)=>descargas.push({wb,nom}),setTimeout:()=>0,
  modal:html=>{document.body.innerHTML=html;},closeModal:()=>{},today:()=>rango[0],weekBounds:()=>rango.slice(),semObra:()=>39,isoWeekDe:()=>39,semanaValida:n=>Number.isInteger(n)&&n>0,
  semRange:()=>rango.slice(),rangoTexto:(a,b)=>`DEL ${a} AL ${b}`,puestoNombre:()=>'',
  asGruposCuadrilla:lst=>lst.length?[{contratista:'CONTRATISTA FICTICIO',cuadrilla:'C1',lider:'',gente:lst}]:[],
  asPaginas:gs=>gs.map((g,i)=>({grupo:g,gente:g.gente,parte:1,partes:1,numero:i+1}))};
 box.window=box;vm.createContext(box);
 vm.runInContext(excel.slice(0,excel.indexOf('function dlPlain')),box);
 vm.runInContext(src,box);
 const listo=async()=>{for(let i=0;i<4;i++){await vm.runInContext('AS_EXCLUIR_COLA',box);await tick();}};
 return {box,document,toasts,descargas,perfil,listo,CFGEMP};
}
const casillas=doc=>[...doc.querySelectorAll('[data-as-excluir]')];
const marcadas=doc=>casillas(doc).map(c=>c.hasAttribute('checked'));
const nota=doc=>doc.getElementById('as-excluir-nota').textContent;
const hojas=wb=>wb.SheetNames.map(s=>XLSX.utils.sheet_to_json(wb.Sheets[s],{header:1,defval:''}));
const diasHoja=(p,i=0)=>{const r=hojas(p.descargas[p.descargas.length-1].wb)[i];return r[4].slice(i===0?3:2).filter(Boolean);};
const compartidas=db=>(db.filas.get(CLAVE_CFG)||{valor:{fechas:[]}}).valor.fechas;

(async()=>{
// 1) Usuario 1, navegador 1, centro A, semana del 21 al 27 de diciembre: seis casillas, el 25 señalado.
const db=baseConfig(),ls1=almacen();
const A=pestana('CENTRO A',{db,ls:ls1});
A.box.openAsistencia();await A.listo();
let cs=casillas(A.document);
eq(cs.map(c=>c.getAttribute('data-as-excluir')),['2026-12-21','2026-12-22','2026-12-23','2026-12-24','2026-12-25','2026-12-26'],'una casilla por día de lunes a sábado');
eq(marcadas(A.document),[false,false,false,false,false,false],'nada excluido de entrada');
const etiquetas=cs.map(c=>c.parentNode.textContent.replace(/\s+/g,' ').trim());
eq(etiquetas[4],'VIE 25/DIC · descanso obligatorio','el 25 de diciembre se señala (art. 74 LFT) sin excluirse solo');
ok(etiquetas.filter(t=>t.includes('descanso obligatorio')).length===1,'sólo el 25 lleva la señal');
ok(nota(A.document).includes('Marca un día'),'aviso inicial');

// 2) Excluir el viernes 25: vale al instante; se sube a la configuración compartida sólo como fecha.
const antes=casillas(A.document)[0];
const prom=A.box.asExcluirDia('2026-12-25',true);A.box.asUpdateStat();
eq(A.box.asExcluidosEn(...S39),['2026-12-25'],'vale al instante, antes de que conteste la base');
ok(nota(A.document).includes('Guardando para todos'),'mientras sube, lo dice');
eq(await prom,true,'quedó en la configuración compartida');await A.listo();
eq(db.filas.get(CLAVE_CFG),{clave:CLAVE_CFG,valor:{fechas:['2026-12-25']},actualizado_por:'usuario.ficticio@ejemplo.test'},'en la base sólo la fecha (y quién la guardó)');
eq(locales(ls1),{},'ya no queda anulación local: manda la compartida');
ok(casillas(A.document)[0]===antes,'marcar no vuelve a pintar las casillas (no se pierde el foco)');
let t=nota(A.document);
ok(t.includes('5 día(s)')&&t.includes('LUN 21/DIC, MAR 22/DIC, MIÉ 23/DIC, JUE 24/DIC, SÁB 26/DIC')&&t.includes('NO LABORABLE: VIE 25/DIC'),'aviso con los días que quedan');
ok(t.includes('Vale para todos los centros, razones sociales y usuarios'),'aviso de que es compartido');

// 3) Generar: cada hoja (cuadrilla y nuevo ingreso) sin columna del viernes y con «NO LABORABLE» en PERÍODO.
A.box.exportAsistencia();
eq(A.descargas.length,1,'se descarga el Excel');
let hs=hojas(A.descargas[0].wb);
eq(hs.length,1+3,'una hoja de cuadrilla y tres de nuevo ingreso');
hs.forEach((r,i)=>{
 eq(r[4].slice(i===0?3:2).filter(Boolean),['LUNES\n21/DIC','MARTES\n22/DIC','MIÉ.\n23/DIC','JUEVES\n24/DIC','SÁBADO\n26/DIC'],'hoja '+(i+1)+' sin el viernes');
 eq(r[2][2],'DEL 2026-12-21 AL 2026-12-27   |   SEMANA 39   |   NO LABORABLE: VIE 25/DIC','PERÍODO de la hoja '+(i+1));
});
ok(A.toasts.some(([k,m])=>k==='ok'&&m.includes('NO LABORABLE: VIE 25/DIC')),'el aviso de generación lo menciona');

// 4) Otro centro (otra razón social) en el mismo navegador: la misma semana ya sale sin el viernes; otra semana no.
const B=pestana('CENTRO B',{db,ls:ls1});
B.box.openAsistencia();await B.listo();
eq(marcadas(B.document),[false,false,false,false,true,false],'el viernes 25 ya viene marcado en el otro centro');
B.box.exportAsistencia();eq(diasHoja(B).length,5,'el otro centro también genera cinco días');
const C=pestana('CENTRO C',{db,ls:ls1,rango:S40});
C.box.openAsistencia();await C.listo();
eq(marcadas(C.document),[false,false,false,false,false,false],'la exclusión es por fecha: otra semana no se afecta');
eq(C.box.asExcluidosEn(...S40),[],'ninguna fecha excluida en la semana siguiente');

// 5) OTRO usuario en OTRO equipo (almacenamiento vacío) que inició sesión después: ya la ve y genera cinco días.
const U2=pestana('CENTRO D',{db,ls:almacen()});
U2.box.openAsistencia();
eq(marcadas(U2.document),[false,false,false,false,true,false],'otro equipo: viene marcada desde la configuración');
U2.box.exportAsistencia();eq(diasHoja(U2).length,5,'otro equipo: cinco días');
// …y uno que inició sesión ANTES (su configuración cargada no la tenía): al abrir el generador se relee y se repinta.
const db0=baseConfig(),lsV=almacen(),viejo=pestana('CENTRO E',{db:db0,ls:lsV});
viejo.box.sb=cliente(db,viejo.perfil);
viejo.box.openAsistencia();
eq(marcadas(viejo.document),[false,false,false,false,false,false],'con la configuración vieja todavía no la ve');
await viejo.listo();
eq(marcadas(viejo.document),[false,false,false,false,true,false],'tras releer la base la casilla aparece marcada');
viejo.box.exportAsistencia();eq(diasHoja(viejo).length,5,'y genera cinco días');

// 6) Revisión de firmas: mismos días que la hoja impresa, con sus nombres reales.
B.box.openRevisarFirmas();
eq([B.box._RF.nDias,B.box._RF.etiquetas],[5,['LUN 21/DIC','MAR 22/DIC','MIÉ 23/DIC','JUE 24/DIC','SÁB 26/DIC']],'cinco días con su nombre');
ok(B.document.body.textContent.includes('(no laborable: vie 25/dic)'),'la indicación de la foto menciona el día excluido');
const W=40,H=40;
Object.assign(B.box._RF,{data:{data:new Uint8ClampedArray(W*H*4).fill(255)},natW:W,natH:H,corners:[{x:0,y:0},{x:W-1,y:0},{x:W-1,y:H-1},{x:0,y:H-1}]});
B.box.rfAnalizar();
const ths=()=>[...B.document.querySelectorAll('#rf-out thead th')].slice(1).map(x=>x.textContent);
eq(ths(),['LUN 21/DIC','MAR 22/DIC','MIÉ 23/DIC','JUE 24/DIC','SÁB 26/DIC'],'columnas del análisis con los días reales (sin VIE)');
ok(B.document.getElementById('rf-out').textContent.includes('SÁB 26/DIC'),'el resumen nombra el sábado');
B.box._RF.nDias=4;B.box.rfAnalizar();
eq(ths(),['DÍA 1','DÍA 2','DÍA 3','DÍA 4'],'si se cambia a mano el número de días no se adivinan nombres');

// 7) Usuario de sólo lectura: ve la compartida; si desmarca, sólo cambia en SU navegador y lo dice; la base no se toca.
const lsL=almacen(),L=pestana('CENTRO L',{db,ls:lsL,escribe:false});
L.box.openAsistencia();await L.listo();
eq(marcadas(L.document),[false,false,false,false,true,false],'sólo lectura: ve la exclusión compartida');
const escritas=db.escrituras,intentos=db.intentos;
eq(await L.box.asExcluirDia('2026-12-25',false),false,'no se intenta guardar en la base');L.box.asUpdateStat();
eq([db.escrituras,db.intentos],[escritas,intentos],'la base no cambió y ni se intentó escribir');eq(compartidas(db),['2026-12-25'],'la compartida sigue igual');
eq(locales(lsL),{'2026-12-25':false},'la anulación queda en su navegador');
t=nota(L.document);
ok(t.includes('VIE 25/DIC quedó sólo en este navegador')&&t.includes('tu usuario no puede cambiar la configuración compartida'),'aviso de que sólo es local y por qué');
L.box.exportAsistencia();eq(diasHoja(L).length,6,'su lista sale con seis días');
const L2=pestana('CENTRO L2',{db,ls:lsL,escribe:false});   // otra pestaña del mismo navegador, abierta antes
L2.box.openAsistencia();await L2.listo();
eq(marcadas(L2.document),[false,false,false,false,false,false],'su otra pestaña respeta la anulación local');
B.box.openAsistencia();await B.listo();eq(B.box.asExcluidosEn(...S39),['2026-12-25'],'los demás siguen sin el viernes');

// 8) Usuario que escribe pero sin red: la marca vale en su navegador y avisa que no se guardó para todos.
const lsN=almacen(),N=pestana('CENTRO N',{db,ls:lsN,sinRed:true});
N.box.openAsistencia();N.CFGEMP[CLAVE_CFG]={fechas:['2026-12-25']};await N.listo();
eq(await N.box.asExcluirDia('2026-12-26',true),false,'no se pudo guardar en la base');await N.listo();
eq(locales(lsN),{'2026-12-26':true},'queda en su navegador');
eq(N.box.asExcluidosEn(...S39),['2026-12-25','2026-12-26'],'su lista sale sin viernes ni sábado');
ok(nota(N.document).includes('SÁB 26/DIC quedó sólo en este navegador')&&nota(N.document).includes('no se pudo guardar en la base'),'aviso de falla de red');
eq(compartidas(db),['2026-12-25'],'la base no cambió');
// Vuelve la red y vuelve a marcar: se sube y se quita la anulación local.
N.perfil.sinRed=false;eq(await N.box.asExcluirDia('2026-12-26',true),true,'con red se sube');await N.listo();
eq([compartidas(db),locales(lsN)],[['2026-12-25','2026-12-26'],{}],'compartida con ambos y sin anulación local');
eq(await N.box.asExcluirDia('2026-12-26',false),true,'y se desmarca igual');await N.listo();
eq(compartidas(db),['2026-12-25'],'el sábado vuelve a laborarse para todos');

// 9) Dos pestañas del mismo navegador (hallazgo de revisión): la que se abrió antes ve lo de la otra y no lo borra.
const ls9=almacen(),P1=pestana('CENTRO P1',{db,ls:ls9}),P2=pestana('CENTRO P2',{db,ls:ls9});
P2.box.openAsistencia();await P2.listo();
P1.box.openAsistencia();await P1.listo();
eq(await P1.box.asExcluirDia('2026-12-24',true),true,'pestaña 1 excluye el jueves');
P2.box.openAsistencia();await P2.listo();
eq(marcadas(P2.document),[false,false,false,true,true,false],'pestaña 2 lo ve al reabrir');
eq(await P2.box.asExcluirDia('2026-12-21',true),true,'pestaña 2 excluye el lunes');
eq(compartidas(db),['2026-12-21','2026-12-24','2026-12-25'],'nadie borró lo del otro');
await P2.box.asExcluirDia('2026-12-21',false);await P1.box.asExcluirDia('2026-12-24',false);
eq(compartidas(db),['2026-12-25'],'se quitan igual');

// 10) Dos usuarios marcando al mismo tiempo: cada guardado relee, cambia sólo su fecha y comprueba; no se pierde ninguno.
const X1=pestana('CENTRO X1',{db,ls:almacen()}),X2=pestana('CENTRO X2',{db,ls:almacen()});
X1.box.openAsistencia();X2.box.openAsistencia();await X1.listo();await X2.listo();
const [r1,r2]=await Promise.all([X1.box.asExcluirDia('2026-12-23',true),X2.box.asExcluirDia('2026-12-22',true)]);
eq([r1,r2],[true,true],'ambos guardados confirmados');
eq(compartidas(db),['2026-12-22','2026-12-23','2026-12-25'],'quedaron las dos fechas');
await Promise.all([X1.box.asExcluirDia('2026-12-23',false),X2.box.asExcluirDia('2026-12-22',false)]);
eq(compartidas(db),['2026-12-25'],'y se quitan las dos');
// Marcar y desmarcar rápido en la misma pestaña: gana el último clic y no queda anulación local.
const lsR=almacen(),Rp=pestana('CENTRO R',{db,ls:lsR});Rp.box.openAsistencia();await Rp.listo();
const p26=Rp.box.asExcluirDia('2026-12-26',true);Rp.box.asExcluirDia('2026-12-26',false);
eq(Rp.box.asExcluidosEn(...S39),['2026-12-25'],'al instante vale el último clic');
eq(await p26,true,'el primer guardado (marcar) termina');
eq([compartidas(db),locales(lsR)],[['2026-12-25','2026-12-26'],{'2026-12-26':false}],'a media fila la base aún tiene el sábado, pero la anulación local del último clic sigue');
eq(Rp.box.asExcluidosEn(...S39),['2026-12-25'],'y la lista sigue sin excluir el sábado');
await Rp.listo();
eq([compartidas(db),locales(lsR),Rp.box.asExcluidosEn(...S39)],[['2026-12-25'],{},['2026-12-25']],'en la base también gana el último clic');

// 11) Desmarcar el 25 (usuario que escribe): vuelve la semana completa para todos.
B.box.openAsistencia();await B.listo();
eq(await B.box.asExcluirDia('2026-12-25',false),true,'se quita de la compartida');B.box.asUpdateStat();
eq(marcadas(B.document),[false,false,false,false,true,false],'la casilla se pintó marcada (se desmarca con el clic)');
ok(nota(B.document).includes('Marca un día'),'el aviso ya no menciona exclusiones');
eq(compartidas(db),[],'la base queda sin fechas');
B.descargas.length=0;B.box.exportAsistencia();
const r11=hojas(B.descargas[0].wb)[0];
eq([r11[4].slice(3).filter(Boolean).length,r11[2][2]],[6,'DEL 2026-12-21 AL 2026-12-27   |   SEMANA 39'],'semana completa como antes');
B.box.openRevisarFirmas();eq(B.box._RF.etiquetas,['LUN 21/DIC','MAR 22/DIC','MIÉ 23/DIC','JUE 24/DIC','VIE 25/DIC','SÁB 26/DIC'],'revisión con seis días');
const A2=pestana('CENTRO A2',{db,ls:ls1});A2.box.openAsistencia();await A2.listo();
eq(marcadas(A2.document),[false,false,false,false,false,false],'el primer equipo ya no lo ve excluido');

// 12) Excluir todos los días: no genera y lo dice.
const T=pestana('CENTRO T',{db:baseConfig(),ls:almacen()});
T.box.openAsistencia();await T.listo();
['2026-12-21','2026-12-22','2026-12-23','2026-12-24','2026-12-25','2026-12-26'].forEach(f=>T.box.asExcluirDia(f,true));T.box.asUpdateStat();
ok(nota(T.document).includes('Excluiste todos los días'),'aviso en rojo');
T.box.exportAsistencia();
eq(T.descargas.length,0,'no se descarga nada');
ok(T.toasts.some(([k,m])=>k==='err'&&m.includes('Excluiste todos los días')),'error claro al generar');
await T.listo();

// 13) Navegador sin almacenamiento (privado o bloqueado) y sin permiso: funciona mientras la página esté abierta.
const Z=pestana('CENTRO Z',{db:baseConfig(),ls:almacen({bloqueado:true}),escribe:false});
Z.box.openAsistencia();await Z.listo();
eq(casillas(Z.document).length,6,'abre aunque no se pueda leer el almacenamiento');
await Z.box.asExcluirDia('2026-12-25',true);Z.box.asUpdateStat();Z.box.exportAsistencia();
eq(diasHoja(Z).length,5,'excluye en memoria sin poder guardar');

// 14) Contenido ajeno o dañado (navegador o base): se ignora sin romper y nada se pinta como HTML.
const dbR=baseConfig();
const R=pestana('CENTRO R1',{db:dbR,ls:almacen({inicial:{[CLAVE_LS]:'{dañado'}})});
R.box.openAsistencia();await R.listo();eq(R.box.asExcluidosEn(...S39),[],'JSON dañado: sin exclusiones');
const Q=pestana('CENTRO Q',{db:dbR,ls:almacen({inicial:{[CLAVE_LS]:JSON.stringify({'2026-12-25':true,'<img>':true,'2026-12-26':'si','2026-12-24x':true})}})});
Q.box.openAsistencia();await Q.listo();eq(Q.box.asExcluidosEn(...S39),['2026-12-25'],'navegador: sólo fechas válidas con sí/no');
ok(!Q.document.body.innerHTML.includes('<img>'),'nada del almacenamiento se pinta como HTML');
const viejoFormato=pestana('CENTRO VF',{db:dbR,ls:almacen({inicial:{[CLAVE_LS]:JSON.stringify(['2026-12-25'])}})});
viejoFormato.box.openAsistencia();await viejoFormato.listo();eq(viejoFormato.box.asExcluidosEn(...S39),[],'un arreglo (formato ajeno) se ignora');
dbR.filas.set(CLAVE_CFG,{clave:CLAVE_CFG,valor:{fechas:['2026-12-24','<img>',7,null,'2026-12-23x'],otra:'cosa'},actualizado_por:''});
const Qb=pestana('CENTRO Q2',{db:dbR,ls:almacen()});Qb.box.openAsistencia();await Qb.listo();
eq(Qb.box.asExcluidosEn(...S39),['2026-12-24'],'base: sólo fechas válidas');
ok(!Qb.document.body.innerHTML.includes('<img>'),'nada de la base se pinta como HTML');
dbR.filas.set(CLAVE_CFG,{clave:CLAVE_CFG,valor:'texto',actualizado_por:''});
const Qc=pestana('CENTRO Q3',{db:dbR,ls:almacen()});Qc.box.openAsistencia();await Qc.listo();eq(Qc.box.asExcluidosEn(...S39),[],'valor ajeno en la base: sin exclusiones');
const esc0=dbR.escrituras;
eq(await Qc.box.asExcluirDia('<script>',true),false,'una fecha inválida no se guarda');eq(dbR.escrituras,esc0,'ni se intenta');
eq(Qc.box.asExcluidosEn(...S39),[],'ni cambia nada');

console.log(`OK test_asistencia_excluir_dias: ${n} comprobaciones`);
})().catch(e=>{console.error(e);process.exit(1);});
