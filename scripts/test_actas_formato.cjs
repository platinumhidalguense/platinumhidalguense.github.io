// Actas administrativas (24-actas-nom035.js): formato de firmas (trabajador y 2 testigos, sin empresa), testigo fijo y
// testigo a elegir desde config.actas_testigos, sin apartado de declaración del trabajador ni leyenda al pie.
// Código real del módulo, DOM sintético (linkedom) y datos ficticios. Sin red ni escrituras reales.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{parseHTML}=require('linkedom');
const fuente=fs.readFileSync('frontend/modulos/24-actas-nom035.js','utf8'),util=fs.readFileSync('frontend/modulos/00-configuracion-utilidades.js','utf8');
let comprobaciones=0;const ok=(c,m)=>{assert(c,m);comprobaciones++;};const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)),m);comprobaciones++;};
const linea=re=>{const m=util.match(re);assert(m,'no se encontró '+re);return m[0];};
const ayudas=[/^const \$=.*$/m,/^const esc=.*$/m,/^const fullName=.*$/m,/^const today=.*$/m,/^const MES=.*$/m].map(linea).join('\n');

const OBRA={id:'OBRA-1',nombre:'CENTRO DE PRUEBA'};
const persona=(id,ap,nom,datos={})=>({id,obra_id:OBRA.id,primer_apellido:ap,segundo_apellido:'',nombres:nom,estatus:'ACTIVO',eliminado:false,puesto:'AYUDANTE',nss:'00000000000',...datos});
const WORKERS=[persona('w1','PRUEBA','JUAN'),persona('t-fijo','FIJO','TESTIGO'),persona('t-b','OPCION','BETA')];
const CFG={fijo:{id:'t-fijo',nombre:'Fijo Testigo'},opciones:[{id:'t-a',nombre:'OPCION ALFA'},{id:'t-b',nombre:'OPCION BETA'},{id:'t-c',nombre:'OPCION GAMA'}]};

function contexto({cfg=CFG,vivos=null}={}){
 const {document}=parseHTML('<!doctype html><html><body><div id="modals"></div></body></html>');
 const ctx={console,Date,Math,Number,String,Array,Object,Set,Map,JSON,Promise,Error,Intl,RegExp,Symbol,parseInt,isFinite,document};
 ctx.globalThis=ctx;ctx.window=ctx;ctx.OBRA=OBRA;ctx.USER={email:'usuario@prueba.invalid'};ctx.WORKERS=WORKERS;ctx.ACTAS=[];
 ctx.CFGEMP=cfg?{actas_testigos:cfg}:{};ctx.avisos=[];ctx.insertados=[];ctx.consultas=[];ctx.ventanas=[];
 ctx.toast=(m,c)=>ctx.avisos.push([m,c]);ctx.markWrite=()=>{};ctx.loadObraData=async()=>{};ctx.setTimeout=f=>f();
 ctx.modal=html=>{document.getElementById('modals').innerHTML=`<div class="overlay"><div class="modal md">${html}</div></div>`;};
 ctx.closeModal=()=>{document.getElementById('modals').innerHTML='';};
 ctx.cartaCfg=()=>({lugar:'CIUDAD DE PRUEBA'});ctx.empresaDeTrabajador=()=>'PRUEBA';ctx.CFGEMP.empresa_PRUEBA={razon:'EMPRESA DE PRUEBA SA DE CV'};
 ctx.sb={from(tabla){
  if(tabla==='trabajadores')return {select(c){return {in(col,ids){ctx.consultas.push({tabla,c,col,ids});return Promise.resolve(vivos===null?{data:null,error:{message:'sin permiso'}}:{data:vivos.filter(r=>ids.includes(r.id)),error:null});}};}};
  if(tabla==='actas')return {insert(rec){return {select(){const fila={id:'acta-'+(ctx.insertados.length+1),activo:true,...rec};ctx.insertados.push(rec);ctx.ACTAS.push(fila);return Promise.resolve({data:[fila],error:null});}};}};
  throw Error('tabla inesperada '+tabla);}};
 ctx.open=()=>{const w={html:'',document:{write(h){w.html+=h;},close(){}}};ctx.ventanas.push(w);return w;};
 vm.createContext(ctx);vm.runInContext(ayudas,ctx);vm.runInContext(fuente,ctx);
 return ctx;
}
const llenar=(ctx,{trab='PRUEBA JUAN',motivo='FALTAS INJUSTIFICADAS',desc='No se presentó el lunes.'}={})=>{
 const $=id=>ctx.document.getElementById(id);$('ac-trab').setAttribute('value',trab);$('ac-trab').value=trab;
 $('ac-motivo').value=motivo;$('ac-desc').value=desc;$('ac-sancion').value='';
};
const elegir=(ctx,id)=>{const s=ctx.document.getElementById('ac-t2');for(const o of s.querySelectorAll('option'))o.toggleAttribute('selected',o.value===id);};

(async()=>{
 /* ---------- Configuración ---------- */
 const c0=contexto();
 eq(c0.actaTestigosCfg(),{fijo:{id:'t-fijo',nombre:'FIJO TESTIGO'},opciones:CFG.opciones},'configuración normalizada');
 eq(contexto({cfg:{fijo:CFG.fijo,opciones:[CFG.fijo,{id:'',nombre:'X'}]}}).actaTestigosCfg(),null,'sin opciones válidas distintas del fijo no hay lista');
 eq(contexto({cfg:null}).actaTestigosCfg(),null,'sin configuración');

 /* ---------- Formulario: testigo fijo y testigo a elegir ---------- */
 const vivos=[{id:'t-fijo',primer_apellido:'FIJO',segundo_apellido:'ACTUAL',nombres:'TESTIGO',estatus:'ACTIVO',eliminado:false},
  {id:'t-a',primer_apellido:'OPCION',segundo_apellido:'',nombres:'ALFA',estatus:'BAJA',eliminado:false},
  {id:'t-b',primer_apellido:'OPCION',segundo_apellido:'RENOMBRADA',nombres:'BETA',estatus:'ACTIVO',eliminado:false}];
 const c=contexto({vivos}),$=id=>c.document.getElementById(id);
 await c.openActaForm();
 const t1=$('ac-t1'),t2=$('ac-t2');
 ok(t1.hasAttribute('readonly')&&t1.getAttribute('data-id')==='t-fijo','testigo 1 fijo, sin edición');
 eq(t1.value,'FIJO ACTUAL TESTIGO','el testigo fijo toma el nombre vigente de su ficha');
 eq(t2.tagName,'SELECT','testigo 2 con seleccionador');
 eq([...t2.querySelectorAll('option')].map(o=>[o.value,o.textContent]),[['t-b','OPCION RENOMBRADA BETA'],['t-c','OPCION GAMA']],'quien ya no está activo sale de la lista; nombres vigentes; sin ficha legible se conserva el configurado');
 eq(c.consultas[0].ids,['t-fijo','t-a','t-b','t-c'],'sólo se leen las fichas de los testigos');
 ok(/Testigo 1 \(fijo\)/.test($('modals').textContent)&&/firmas \(trabajador y 2 testigos\)/.test($('modals').textContent)&&!/empresa/i.test($('modals').querySelector('.m-body p:last-child').textContent),'aviso sin la firma de la empresa');

 /* ---------- Guardar ---------- */
 llenar(c);elegir(c,'t-c');await c.saveActa();
 eq(c.insertados.length,1,'se guarda el acta');
 eq([c.insertados[0].testigo1,c.insertados[0].testigo2],['FIJO ACTUAL TESTIGO','OPCION GAMA'],'testigos guardados por nombre');
 eq(c.ventanas.length,1,'se genera el documento');
 const html=c.ventanas[0].html;
 const firmas=[...html.matchAll(/<div><b>([^<]+)<\/b>/g)].map(m=>m[1]);
 eq(firmas,['EL TRABAJADOR','TESTIGO','TESTIGO'],'tres firmas: trabajador y dos testigos');
 ok(!/POR LA EMPRESA/.test(html),'sin firma de la empresa');
 ok(!/DECLARACIÓN DEL TRABAJADOR|uso exclusivo del trabajador|class="campo"/.test(html),'sin apartado para la declaración del trabajador');
 ok(!/Documento generado|Base de Trabajadores|folio/i.test(html),'sin leyenda al pie');
 ok(/DESCRIPCIÓN DE LOS HECHOS:<\/b> No se presentó el lunes\./.test(html)&&/MOTIVO:<\/b> FALTAS INJUSTIFICADAS/.test(html),'hechos redactados y motivo');
 ok(/fue escuchado en relación con los hechos/.test(html)&&/artículo 134 de la Ley Federal del Trabajo/.test(html),'el resto del texto se conserva');
 ok(/class="firmas uno">\s*<div><b>EL TRABAJADOR<\/b><br><br><br>PRUEBA JUAN<\/div>/.test(html),'firma del trabajador sola y centrada');
 ok(/<b>TESTIGO<\/b><br><br><br>FIJO ACTUAL TESTIGO<\/div>\s*<div><b>TESTIGO<\/b><br><br><br>OPCION GAMA<\/div>/.test(html),'nombres de los testigos bajo su firma');

 /* ---------- El trabajador no puede ser su propio testigo ---------- */
 await c.openActaForm();llenar(c,{trab:'OPCION BETA'});elegir(c,'t-b');await c.saveActa();
 eq(c.insertados.length,1,'no se guarda');
 ok(c.avisos.some(([m,t])=>/no puede ser testigo de su propia acta/.test(m)&&t==='err'),'aviso claro');

 /* ---------- Sin lectura de fichas: nombres configurados ---------- */
 const s=contexto({vivos:null}),$s=id=>s.document.getElementById(id);
 await s.openActaForm();
 eq([$s('ac-t1').value,[...$s('ac-t2').querySelectorAll('option')].map(o=>o.textContent)],['FIJO TESTIGO',['OPCION ALFA','OPCION BETA','OPCION GAMA']],'si la lectura falla quedan los nombres configurados');

 /* ---------- Sin configuración: captura libre como antes ---------- */
 const l=contexto({cfg:null}),$l=id=>l.document.getElementById(id);
 await l.openActaForm();
 eq([$l('ac-t1').tagName,$l('ac-t2').tagName,$l('ac-t1').hasAttribute('readonly')],['INPUT','INPUT',false],'testigos a mano');
 llenar(l);$l('ac-t1').value='testigo uno';$l('ac-t2').value='testigo dos';await l.saveActa();
 eq([l.insertados[0].testigo1,l.insertados[0].testigo2],['TESTIGO UNO','TESTIGO DOS'],'se guardan como se escribieron');
 eq(l.consultas.length,0,'sin lista no se consultan fichas');

 /* ---------- Acta anterior sin testigos: líneas en blanco ---------- */
 l.ACTAS.push({id:'vieja',trabajador_id:'w1',tipo:'AMONESTACION ESCRITA',fecha:'2026-11-02',motivo:'RETARDOS',descripcion:'',sancion:'',testigo1:'',testigo2:''});
 l.generarActaDoc('vieja');const vieja=l.ventanas.at(-1).html;
 eq([...vieja.matchAll(/<div><b>([^<]+)<\/b>/g)].map(m=>m[1]),['EL TRABAJADOR','TESTIGO','TESTIGO'],'las actas ya guardadas salen con el formato nuevo');
 ok((vieja.match(/____________/g)||[]).length===2,'testigos vacíos con línea para llenar a mano');

 console.log(`PASS actas: ${comprobaciones} comprobaciones (trabajador y 2 testigos sin empresa, testigo fijo y a elegir, sin declaración ni leyenda al pie, respaldo sin configuración).`);
})().catch(e=>{console.error(e);process.exit(1);});
