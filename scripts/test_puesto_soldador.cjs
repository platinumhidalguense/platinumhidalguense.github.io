// Puesto NOI 23 · SOLDADOR (mismo SD, SDI y semanal que OPERADOR DE MAQUINARIA: 376 / 394.5425 / 2,484.74).
// Recorre las funciones reales que usan puestos, claves y salarios: catálogo/selector, resolución de clave,
// alta nueva, cambio de puesto en la ficha, Excel NOI de altas y TXT de altas SUA. Datos ficticios; sin red ni base.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;},ok=(v,m)=>{assert(v,m);n++;};
const VARS=['PERIODOS','ISR_M','F_SEM','SEMANA1','normSem','NOI_HDR','EDO_CURP','NOI_ANCHOS_ALTAS'];
const code=[];for(const p of JSON.parse(fs.readFileSync('frontend/modulos.json')).modules){const s=fs.readFileSync(p,'utf8');
 for(const x of acorn.parse(s,{ecmaVersion:'latest'}).body)if(x.type==='FunctionDeclaration'||x.type==='VariableDeclaration'&&x.declarations.some(d=>VARS.includes(d.id?.name)))code.push(s.slice(x.start,x.end));}
const catalogo=JSON.parse(fs.readFileSync('scripts/fixtures/puestos-noi.json','utf8'));
// Tabulador vigente en producción tras la migración (sólo puestos y SD; sin personas).
const tabulador={'OFICIAL ALBAÑIL':362,'AYUDANTE GENERAL':329,'AUXILIAR DE OBRA':376,'OPERADOR DE MAQUINARIA':376,'SOLDADOR':376};
const fiscal={anio:2026,sm:315.04,uma:117.31,umi:100.81,subsidio_pct:15.02,subsidio_tope_mensual:11492.66,subsidio_semanal_metodo:'cuota_diaria_truncada',
 ceav:[[1,3.15],[1.5,3.68],[2,4.85],[2.5,5.56],[3,6.03],[3.5,6.36],[4,6.61],[99,7.51]],seguro_danos_bim:15,isn:3};
const nodo=v=>({value:v,dataset:{},innerHTML:'',textContent:''});
let els={};
const box={console,window:{},CFGEMP:{fiscal,tabulador,puestos_central:structuredClone(catalogo)},WORKERS:[],OBRA:{id:'o1',registro_patronal:'A1234567890'},
 XLSX:null,texts:[],messages:[]};
vm.createContext(box);
vm.runInContext(fs.readFileSync('frontend/modulos/80-puestos-central.js','utf8'),box);
vm.runInContext(code.join('\n'),box);
Object.assign(box,{$:id=>els[id],esc:s=>String(s??''),money:v=>Number(v).toFixed(2),empresaDeObra:()=> 'PLATINUM',empresaDeTrabajador:()=> 'PLATINUM',
 toast:(m,t)=>box.messages.push({m,t}),dlText:(text,name)=>box.texts.push({text,name}),rpDe:w=>w.registro_patronal||box.OBRA.registro_patronal,
 fullName:w=>[w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' ')});
const formulario=(w,puesto)=>{els={'f-puesto':nodo(puesto),'f-sd':nodo(w?String(w.sd):''),'f-sdi':nodo(w?String(w.sdi):''),'f-sal_semanal':nodo(w?String(w.sal_semanal):''),
 'h-puesto':nodo(''),'f-periodo_pago':nodo('SEMANAL'),'worker-form-body':{dataset:{workerId:w?.id||''}}};};
const valores=()=>[els['f-sd'].value,els['f-sdi'].value,els['f-sal_semanal'].value].map(String);

// 1) Catálogo y selector: SOLDADOR es la clave 23 (no existe la 22) y va al final, sin reordenar 1–21.
const lista=box.catalogoPuestos();
eq(lista.length,22,'22 puestos en el selector de alta, cambio de puesto y recepción de papeles (claves 1–21 y 23)');
eq(lista[21],'SOLDADOR','SOLDADOR al final del selector');
eq(lista.slice(0,21),catalogo.catalogo.filter(c=>c.clave<=21).sort((a,b)=>a.clave-b.clave).map(c=>c.descripcion),'claves 1–21 intactas y en su orden');
ok(!catalogo.catalogo.some(c=>c.clave===22),'no se inventa una clave 22');
for(const v of ['SOLDADOR','soldador',' Soldador ','SOLDADOR  '])eq(box.puestoResolver(v).clave,23,'resuelve «'+v+'»');
eq(box.puestoNombre({puesto:'soldador'}),'SOLDADOR','descripción de salida');
eq(box.puestoResolver({puesto:'SOLDADOR'}).resuelto,true,'una ficha con SOLDADOR no aparece en «puesto sin clave NOI»');
for(const v of ['AYUDANTE DE SOLDADOR','SOLDADURA','SOLDADOR ESPECIALIZADO'])eq(box.puestoResolver(v).resuelto,false,'no inventa equivalencia para «'+v+'»');
eq([box.noiPuestoClave('OPERADOR DE MAQUINARIA'),box.noiPuestoClave('AUXILIAR DE OBRA'),box.noiPuestoClave('OFICIAL PINTOR')],[19,21,20],'las claves 19, 20 y 21 no cambian');

// 2) Mismo salario que OPERADOR DE MAQUINARIA: SD del tabulador, SDI de primer año y semanal neto del motor real.
eq(tabulador.SOLDADOR,tabulador['OPERADOR DE MAQUINARIA'],'tabulador: SOLDADOR = OPERADOR DE MAQUINARIA');
eq(Math.max(...Object.entries(tabulador).filter(([k])=>k!=='SOLDADOR').map(([,v])=>v)),376,'376 es el SD más alto de obra del tabulador de la prueba');
formulario(null,'OPERADOR DE MAQUINARIA');box.tabAssist();const operador=valores();
formulario(null,'SOLDADOR');box.tabAssist();
eq(valores(),['376','394.5425','2484.74'],'alta: SD 376 · SDI 394.5425 · semanal 2,484.74');
eq(valores(),operador,'alta: mismos SD, SDI y semanal que OPERADOR DE MAQUINARIA');
ok(/SD \$376 · SDI \$394\.5425/.test(els['h-puesto'].innerHTML)&&/NETO estimado \$2484\.74/.test(els['h-puesto'].innerHTML),'alta: desglose visible');
const nn=box.sueldoNetoPeriodo(376,'394.5425',{periodo_pago:'SEMANAL'});
eq([nn.bruto,nn.isr,nn.imss,nn.sub,nn.neto,nn.motor],[2632,80.47,66.79,123.27,2484.74,'SEMANAL_V1'],'motor semanal: bruto 2,632 − ISR 80.47 − IMSS 66.79 = 2,484.74');
// Elegir otro puesto y volver: las sugerencias siguen al puesto.
els['f-puesto'].value='AYUDANTE GENERAL';box.tabAssist();eq(valores()[0],'329','alta: otro puesto cambia el SD');
els['f-puesto'].value='soldador';box.tabAssist();eq(valores(),['376','394.5425','2484.74'],'alta: escrito en minúsculas también toma el tabulador');
// Un salario escrito a mano no se sustituye; se avisa la diferencia.
els['f-sal_semanal'].value='2600.00';els['f-puesto'].value='SOLDADOR';box.tabAssist();
eq(valores()[2],'2600.00','alta: importe capturado a mano conservado');ok(/Se conservó el salario del periodo capturado \(\$2600\.00\); el tabulador sugiere \$2484\.74/.test(els['h-puesto'].innerHTML),'alta: aviso de diferencia');

// 3) Cambio de puesto en la ficha: OFICIAL ALBAÑIL (362 / 379.8521 / 2,400.26) → SOLDADOR, y reversión sin guardar.
const w={id:'w1',obra_id:'o1',no_trab:9,puesto:'OFICIAL ALBAÑIL',sd:362,sdi:379.8521,sal_semanal:2400.26,periodo_pago:'SEMANAL'};
box.WORKERS=[w];const antes=JSON.stringify(w);
formulario(w,'SOLDADOR');box.tabAssist();
eq(valores(),['376','394.5425','2484.74'],'cambio de puesto: SD, SDI y semanal de SOLDADOR');
ok(/Salario del periodo: \$2400\.26 → \$2484\.74/.test(els['h-puesto'].innerHTML),'cambio de puesto: muestra el salario anterior y el nuevo');
els['f-puesto'].value='OFICIAL ALBAÑIL';box.tabAssist();
eq(valores(),['362','379.8521','2400.26'],'cambio revertido: SD, SDI y semanal documentados');
eq(JSON.stringify(w),antes,'el formulario no modifica la ficha hasta guardar');
// Ya con SOLDADOR guardado, reabrir la ficha no altera nada.
const w3={...w,id:'w3',puesto:'SOLDADOR',sd:376,sdi:394.5425,sal_semanal:2484.74};box.WORKERS=[w3];formulario(w3,'SOLDADOR');box.tabAssist();
eq(valores(),['376','394.5425','2484.74'],'ficha SOLDADOR: idempotente al reabrir');

// 4) Layouts: Excel NOI de altas (clave de puesto 23, SD y SDI) y TXT de altas SUA (SDI en centavos).
const alta={...w3,id:'w4',primer_apellido:'LOPEZ',segundo_apellido:'RAMIREZ',nombres:'PEDRO',nss:'00987654321',curp:'LORP880202HHGPMD02',rfc:'LORP880202XY1',
 fecha_nacimiento:'1988-02-02',fecha_alta:'2026-12-14',genero:'MASCULINO',cp:'01234',estatus:'ACTIVO'};
eq(Array.from(box.noiProblemasAlta(alta,true)),[],'alta completa sin observaciones (incluye clave de puesto NOI)');
eq(box.noiPuestoSeleccionado(alta),23,'Excel NOI: puesto con clave 23');
const fila=box.noiFilaAlta(alta,box.noiPuestoSeleccionado(alta));
eq([fila[4],fila[40],fila[41],fila[42],fila[56],fila[57]],[376,1,23,3,394.5425,365],'Excel NOI: SD 376, depto 1, puesto 23, contrato 3, SDI 394.5425, 365 días');
const sua=box.noiLineaSUA(alta);
eq(sua,'A123456789000987654321LORP880202XY1LORP880202HHGPMD02LOPEZ$RAMIREZ$PEDRO30141220260039454','TXT SUA: SDI 394.5425 → 0039454 (394.54)');
ok(!/SOLDADOR/.test(sua),'el layout SUA no lleva puesto: sólo identificación, fecha y SDI');
console.log('PASS puesto 23 SOLDADOR: '+n+' comprobaciones (selector 22 claves sin 22, resolución exacta, alta 376/394.5425/2,484.74 igual a OPERADOR DE MAQUINARIA con motor real, cambio de puesto y reversión, importe manual conservado, Excel NOI clave 23, TXT SUA SDI 394.54)');
