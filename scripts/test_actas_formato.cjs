// Actas (24-actas-nom035.js): reimpresión del formato general anterior (trabajador y 2 testigos, sin empresa), testigos de
// config.actas_testigos, y la lista de Actas con los documentos RH que se abren para corregir, imprimir o bajar en Word.
// Código real del módulo, DOM sintético (linkedom) y datos ficticios. Sin red ni escrituras.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{parseHTML}=require('linkedom');
const fuente=fs.readFileSync('frontend/modulos/24-actas-nom035.js','utf8'),util=fs.readFileSync('frontend/modulos/00-configuracion-utilidades.js','utf8');
let comprobaciones=0;const ok=(c,m)=>{assert(c,m);comprobaciones++;};const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)),m);comprobaciones++;};
const linea=re=>{const m=util.match(re);assert(m,'no se encontró '+re);return m[0];};
const ayudas=[/^const \$=.*$/m,/^const esc=.*$/m,/^const fullName=.*$/m,/^const fmtD=.*$/m,/^const fechaMexico=.*$/m,/^const today=.*$/m,/^const MES=.*$/m].map(linea).join('\n');

const OBRA={id:'OBRA-1',nombre:'CENTRO DE PRUEBA'};
const persona=(id,ap,nom,datos={})=>({id,obra_id:OBRA.id,primer_apellido:ap,segundo_apellido:'',nombres:nom,estatus:'ACTIVO',eliminado:false,puesto:'AYUDANTE',nss:'00000000000',...datos});
const WORKERS=[persona('w1','PRUEBA','JUAN'),persona('t-fijo','FIJO','TESTIGO'),persona('t-b','OPCION','BETA')];
const CFG={fijo:{id:'t-fijo',nombre:'Fijo Testigo'},opciones:[{id:'t-a',nombre:'OPCION ALFA'},{id:'t-b',nombre:'OPCION BETA'},{id:'t-c',nombre:'OPCION GAMA'}]};

function contexto({cfg=CFG,escribe=true,ACTAS=[]}={}){
 const {document}=parseHTML('<!doctype html><html><body><div id="modals"></div><input id="actas-q"><div id="actas-stats"></div><table><tbody id="actas-tbody"></tbody></table></body></html>');
 const ctx={console,Date,Math,Number,String,Array,Object,Set,Map,JSON,Promise,Error,Intl,RegExp,Symbol,parseInt,isFinite,document};
 ctx.globalThis=ctx;ctx.window=ctx;ctx.OBRA=OBRA;ctx.WORKERS=WORKERS;ctx.ACTAS=ACTAS;ctx.CFGEMP=cfg?{actas_testigos:cfg}:{};ctx.ventanas=[];ctx.docs=[];
 ctx.toast=()=>{};ctx.cartaCfg=()=>({lugar:'CIUDAD DE PRUEBA'});ctx.empresaDeTrabajador=()=>'PRUEBA';ctx.CFGEMP.empresa_PRUEBA={razon:'EMPRESA DE PRUEBA SA DE CV'};ctx.puedeEditarTrabajador=()=>escribe;
 ctx.PLATINUM_FORMATOS_RH={es:a=>/^RH-/.test(a?.detalle?.formato||''),documento:a=>{ctx.docs.push(a.id);return true;}};
 ctx.sb={from(t){throw Error('sin consultas: '+t);}};
 ctx.open=()=>{const w={html:'',document:{write(h){w.html+=h;},close(){}}};ctx.ventanas.push(w);return w;};
 vm.createContext(ctx);vm.runInContext(ayudas,ctx);require('./soporte_datos_patron.cjs').instalar(ctx,{carta:false});vm.runInContext(fuente,ctx);
 return ctx;
}
const general=(id,mas={})=>({id,trabajador_id:'w1',tipo:'AMONESTACION ESCRITA',fecha:'2026-11-02',motivo:'RETARDOS',descripcion:'Llegó tarde el lunes.',sancion:'',testigo1:'FIJO ACTUAL TESTIGO',testigo2:'OPCION GAMA',activo:true,detalle:{},...mas});
{
 /* ---------- Configuración de testigos ---------- */
 eq(contexto().actaTestigosCfg(),{fijo:{id:'t-fijo',nombre:'FIJO TESTIGO'},opciones:CFG.opciones},'configuración normalizada');
 eq(contexto({cfg:{fijo:CFG.fijo,opciones:[CFG.fijo,{id:'',nombre:'X'}]}}).actaTestigosCfg(),null,'sin opciones válidas distintas del fijo no hay lista');
 eq(contexto({cfg:null}).actaTestigosCfg(),null,'sin configuración');

 /* ---------- Reimpresión del formato general anterior ---------- */
 const c=contexto({ACTAS:[general('g'),general('vieja',{descripcion:'',testigo1:'',testigo2:'',detalle:undefined})]});
 c.generarActaDoc('g');const html=c.ventanas[0].html,firmas=h=>[...h.matchAll(/<div><b>([^<]+)<\/b>/g)].map(m=>m[1]);
 eq(firmas(html),['EL TRABAJADOR','TESTIGO','TESTIGO'],'tres firmas: trabajador y dos testigos');
 ok(!/POR LA EMPRESA/.test(html),'sin firma de la empresa');
 ok(!/DECLARACIÓN DEL TRABAJADOR|uso exclusivo del trabajador|class="campo"/.test(html),'sin apartado para la declaración del trabajador');
 ok(!/Documento generado|Base de Trabajadores|folio/i.test(html),'sin leyenda al pie');
 ok(/DESCRIPCIÓN DE LOS HECHOS:<\/b> Llegó tarde el lunes\./.test(html)&&/MOTIVO:<\/b> RETARDOS/.test(html),'hechos redactados y motivo');
 ok(/fue escuchado en relación con los hechos/.test(html)&&/artículo 134 de la Ley Federal del Trabajo/.test(html),'el resto del texto se conserva');
 ok(/class="firmas uno">\s*<div><b>EL TRABAJADOR<\/b><br><br><br>PRUEBA JUAN<\/div>/.test(html),'firma del trabajador sola y centrada');
 ok(/<b>TESTIGO<\/b><br><br><br>FIJO ACTUAL TESTIGO<\/div>\s*<div><b>TESTIGO<\/b><br><br><br>OPCION GAMA<\/div>/.test(html),'nombres de los testigos bajo su firma');
 c.generarActaDoc('vieja');const vieja=c.ventanas[1].html;
 eq(firmas(vieja),['EL TRABAJADOR','TESTIGO','TESTIGO'],'un acta sin testigos sale con sus tres firmas');
 ok((vieja.match(/____________/g)||[]).length===2,'testigos vacíos con línea para llenar a mano');

 /* ---------- Lista ---------- */
 const ACTAS=[general('g'),{...general('r2',{tipo:'ACTA ADMINISTRATIVA',motivo:'INASISTENCIA: 18/12/2026',fecha:'2026-12-21'}),detalle:{formato:'RH-RES-02'}},
  {...general('r4',{tipo:'AVISO DE RESCISION',motivo:'RESCISIÓN',fecha:'2026-12-22'}),detalle:{formato:'RH-RES-04'}},general('anulada',{activo:false})];
 const l=contexto({ACTAS}),filas=x=>[...x.document.querySelectorAll('#actas-tbody tr')];
 l.renderActasView();
 eq(filas(l).map(t=>t.getAttribute('onclick')),["PLATINUM_FORMATOS_RH.corregir('r4')","PLATINUM_FORMATOS_RH.corregir('r2')","generarActaDoc('g')"],'los documentos RH se abren para corregir; los anteriores se imprimen');
 eq(filas(l).map(t=>t.querySelectorAll('button').length),[4,4,2],'imprimir, Word, abrir y anular en los documentos RH; imprimir y anular en los anteriores');
 eq([...l.document.querySelectorAll('#actas-stats .n')].slice(0,3).map(x=>x.textContent),['1','1','1'],'actas, amonestaciones y documentos de rescisión se cuentan aparte');
 l.document.getElementById('actas-q').value='rh-res-04';l.renderActasView();eq(filas(l).length,1,'se busca por formato');
 const lectura=contexto({ACTAS,escribe:false});lectura.renderActasView();
 eq(filas(lectura).map(t=>t.getAttribute('onclick')),["generarActaDoc('r4')","generarActaDoc('r2')","generarActaDoc('g')"],'sin permiso de edición sólo se imprime');
 l.generarActaDoc('r4');eq([l.docs,l.ventanas.length],[['r4'],0],'un documento RH se imprime con su propio formato');
 console.log(`PASS actas: ${comprobaciones} comprobaciones (reimpresión del formato general, testigos configurados y lista con los documentos RH).`);
}
