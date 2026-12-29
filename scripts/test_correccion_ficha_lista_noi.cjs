/* Lista NOI (29): dice de qué fechas es el reporte, no marca nada de uno viejo, avisa a quién no pudo leer y nunca baja un sueldo
   sin preguntarlo aparte. Código real; el PDF se sustituye por su texto. Personas ficticias, sin red. */
'use strict';
const assert=require('node:assert/strict'),{pagina,modulo,partes}=require('./soporte_interfaz.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a??null)),b,m);n++;},ok=(v,m)=>{assert(v,m);n++;};
const P=[['UNO','AAAA900101HHGBCD01','AAAA900101AB1','11907500011',101],['DOS','BBBB910202MHGBCD02','BBBB910202AB2','11917500022',102],['TRES','CCCC920303HHGBCD03','CCCC920303AB3','11927500033',103]]
 .map(([nombres,curp,rfc,nss,no])=>({id:'w'+no,obra_id:'A',no_trab:no,primer_apellido:'EJEMPLO',nombres,curp,rfc,nss,sd:362,sdi:379.85,sal_semanal:2400.26,periodo_pago:'SEMANAL',estatus:'ACTIVO',updated_at:'v1'}));
const fila=(w,x={})=>{const y={...w,...x};return `${y.no_trab} EJEMPLO ${y.nombres} ${y.rfc} ${y.curp} 01/01/2026 ${y.nss} ${Number(y.sd).toFixed(2)} ${Number(y.sdi).toFixed(2)}`;};
(async()=>{
 const p=pagina('<div id="vn-out"></div>'),$=id=>p.document.getElementById(id),enviado=[];
 p.usar(partes('00',['esc','money','fmtD','fullName','ERRORES_CLAROS','textoError'])+modulo('122')+partes('29',['verificarNOI','centroDeNOI','fichaDeNOI','vnFicha','vnNeto','vnSinLeer','vnRiesgos','vnOpciones','aplicarVN','exigeEdicion']));
 p.usar("var avisos=[];function toast(m,c){avisos.push([c||'',String(m)]);} function markWrite(){} function refreshCounts(){} async function loadObraData(){} function puedeEditarTrabajador(){return true;} function skeletonRows(){return '';} function today(){return '2026-12-29';} function minimoVigente(){return {sm:315.04};} function sueldoNetoPeriodo(sd){return {neto:Number(sd)*7-133.74,periodo:'SEMANAL'};} async function leerPorEmpresa(){return {data:PADRON};} var PADRON=[],TEXTO='';");
 Object.assign(p,{$});p.fijar({PADRON:P,OBRA:{id:'A',nombre:'CENTRO A'},OBRAS:[{id:'A',nombre:'CENTRO A'}],USER:{id:'u',email:'x@prueba.local'},sb:{rpc:async(f,a)=>{enviado.push(a.p.personas);return {data:{ok:a.p.personas.length,fallas:0,personas:a.p.personas.map(x=>({id:x.id,ok:true,hecho:['salario']}))},error:null};}},
  pdfjsLib:{getDocument:()=>({promise:Promise.resolve({numPages:1,getPage:async()=>({getTextContent:async()=>({items:[{str:p.correr('TEXTO')}]})})})})}});
 const leer=async(t,nombre='reporte.pdf')=>{p.fijar({TEXTO:t});await p.verificarNOI({files:[{name:nombre,arrayBuffer:async()=>new ArrayBuffer(1)}]});return $('vn-out').textContent.replace(/\s+/g,' ');},marcadas=()=>[...p.document.querySelectorAll('#vn-out input:checked')].map(x=>x.id);
 // Todos leídos y vigente.
 let t=await leer('NOMINA DEL 21/12/2026 AL 27/12/2026 '+P.map(w=>fila(w)).join(' '));ok(/Reporte del 21\/12\/2026 al 27\/12\/2026/.test(t)&&/Todo cuadra con NOI/.test(t)&&!/no se pud/.test(t),t);
 // Un NSS o una CURP incompletos: se nombra a la persona y no se dice que todo cuadra. El RFC de la empresa no cuenta.
 for(const x of [{nss:'9275033'},{curp:'CCCC920303HHGBCD'}]){t=await leer('EMPRESA EJ1010101AA1 EJE010101AA1 NOMINA DEL 21/12/2026 AL 27/12/2026 '+[fila(P[0]),fila(P[1]),fila(P[2],x)].join(' '));ok(/1 persona del PDF no se pudo leer y no se comparó: EJEMPLO TRES \(CCCC920303AB3\)/.test(t)&&!/Todo cuadra/.test(t),t);}
 // Sin fechas: se dice, y no se da por viejo.
 t=await leer(P.map(w=>fila(w,{sd:380,sdi:398.74})).join(' '));ok(/No se encontró en el archivo de qué fechas es/.test(t),t);eq(marcadas().length,9,'aumentos de un reporte sin fecha: marcados (SD, SDI y neto)');
 // Reporte de otro año: nada marcado y sin guardar.
 t=await leer('NOMINA DEL 03/11/2025 AL 09/11/2025 '+P.map(w=>fila(w,{sd:302,sdi:319.85})).join(' '));ok(/Terminó hace 415 días/.test(t)&&/No se marcó ningún cambio/.test(t),t.slice(0,220));eq(marcadas(),[]);await p.aplicarVN();eq([enviado.length,p.correr('avisos').at(-1)[1]],[0,'No hay cambios marcados.']);
 // Vigente con una baja de sueldo entre aumentos: sólo la baja viene sin marcar; si se marca, se pregunta con nombre y cifras.
 t=await leer('NOMINA DEL 21/12/2026 AL 27/12/2026 '+[fila(P[0],{sd:380,sdi:398.74}),fila(P[1],{sd:302,sdi:319.85})].join(' '));
 eq(marcadas(),['vn-s-0','vn-sdi-0','vn-ne-0']);ok(/baja de \$362\.00 a \$302\.00.*menor al salario mínimo \(\$315\.04\)/.test(t),t);
 p.preguntas.length=0;await p.aplicarVN();eq([enviado.length,p.preguntas.filter(x=>/REVISA/.test(x)).length],[1,0],'los aumentos no piden la pregunta extra');
 await leer('NOMINA DEL 21/12/2026 AL 27/12/2026 '+fila(P[1],{sd:302,sdi:319.85}));$('vn-s-0').checked=true;p.preguntas.length=0;p.respuesta=false;await p.aplicarVN();
 eq(enviado.length,1,'si dice que no, no se guarda');ok(/REVISA ESTOS SALARIOS.*EJEMPLO DOS: el salario diario baja de \$362\.00 a \$302\.00/s.test(p.preguntas[0]),p.preguntas[0]);
 p.respuesta=true;await p.aplicarVN();eq(enviado.length,2);eq(enviado[1][0].sd,302,'si lo confirma, sí se guarda');
 console.log('PASS Lista NOI: '+n+' comprobaciones.');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
