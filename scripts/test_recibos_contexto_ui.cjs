const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),{parseHTML}=require('linkedom');
const {document,window}=parseHTML('<div id="modals"></div>'),$=id=>document.getElementById(id);let acciones=[],estado,consulta=false,servicio;
const w={id:'o',empresa_codigo:'PLATINUM',nombre:'Centro ficticio'},obras=[w,{id:'j',empresa_codigo:'JIRE',nombre:'JIRE ficticio'}];
let depUI;window.PLATINUM_RECIBOS_CONTEXTO={crear:dep=>(depUI=dep,servicio={ocupado:()=>false,cerrar:()=>acciones.push('cerrar'),estado:()=>estado,
 abrir:async(o,c)=>{acciones.push(['contexto',o,c]);estado={obra_id:o,contexto:{...c,desde:'2026-05-25',hasta:'2026-05-31'},archivos:[],cierres:[],escritura:!consulta};dep.cambio(estado,false);},
 subir:async f=>{acciones.push('subir');estado.archivos=[{id:'f',ruta:'privado',estado:'VALIDO',datos:{nombre:f[0].name,neto:'2000.00'},trabajador:'Persona ficticia'}];dep.cambio(estado,false);},confirmar:async()=>acciones.push('confirmar'),
 reubicar:async id=>{acciones.push(['reubicar',id]);return{estado:'REUBICADO',id,contexto:{empresa_codigo:'JIRE',anio:2026,periodicidad:'SEMANAL',semana:12,mes:null,quincena:null,desde:'2026-10-12',hasta:'2026-10-18'}};},reanudar:async id=>acciones.push(['releer',id])})};
window.PLATINUM_ARCHIVO_RECIBOS={leerArchivo:()=>{},abrirPorCierre:()=>acciones.push('fotografia')};window.PLATINUM_IMPORTACION_BANCARIA={abrir:c=>acciones.push(['bancos',c])};
const s={window,document,$,USER:{id:'u'},OBRA:w,OBRAS:obras,EMPRESAS:{},empresaDeObra:o=>o.empresa_codigo,modal:h=>{$('modals').innerHTML=h;},closeModal:()=>{$('modals').innerHTML='';},semObra:()=>9,sha256Hex:()=>{},sb:{rpc:async()=>({})},Date,File:class{},toast:assert.fail,confirm:()=>true,
 esc:x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')};
vm.createContext(Object.assign(s,require('./soporte_semana_operativa.cjs')));vm.runInContext(fs.readFileSync('frontend/modulos/84-recibos-contexto-interfaz.js','utf8'),s);
const host=()=>$('modals').firstElementChild,q=x=>host().querySelector(x),click=async a=>host().onclick({target:q('[data-rl="'+a+'"]')});
(async()=>{
 await window.PLATINUM_ARCHIVO_LIBRE.abrir({semana:9,anio:2026});assert.match(host().textContent,/Sin cierre · archivo independiente/);assert(q('[data-rl-files]'));assert.equal(acciones[0][2].semana,9);
 const f=q('[data-rl-files]');Object.defineProperty(f,'files',{value:[{name:'historico.xml'}]});await host().onchange({target:f});assert.match(host().textContent,/historico.xml/);assert(q('[data-rl="confirmar"]'));await click('confirmar');assert(acciones.includes('confirmar'));
 q('[data-rl-semana]').value=10;await host().onchange({target:q('[data-rl-semana]')});assert(q('[data-rl-files]').disabled);assert.match(q('[data-rl-mensaje]').textContent,/Cambiaste el periodo/);
 await click('contexto');assert.equal(estado.contexto.semana,10);assert.equal(q('[data-rl-lista]').textContent.includes('historico.xml'),false);
 for(const o of q('[data-rl-per]').querySelectorAll('option'))o.selected=o.value==='QUINCENAL';await host().onchange({target:q('[data-rl-per]')});assert(q('[data-rl-semana-label]').hidden);assert(!q('[data-rl-mes-label]').hidden);
 await click('contexto');assert.equal(estado.contexto.periodicidad,'QUINCENAL');assert.equal(estado.contexto.semana,null);
 await click('bancos');assert.equal(acciones.at(-1)[0],'bancos');assert.equal(acciones.at(-1)[1].periodicidad,'QUINCENAL');
 // Original subido en un periodo que no contiene sus fechas (nómina impresa 43 ≠ semana 43).
 await window.PLATINUM_ARCHIVO_LIBRE.abrir({semana:43,anio:2026});assert.equal(estado.contexto.semana,43);
 estado.archivos=[{id:'x',ruta:'privado',estado:'CONFLICTO',datos:{nombre:'jire.xml',desde:'2026-10-12',hasta:'2026-10-18',neto:'778.52',resultado:{estado:'REVISAR',motivo:'El periodo leído no corresponde al contexto elegido',contexto_sugerido:{periodicidad:'SEMANAL',semana:12,desde:'2026-10-12',hasta:'2026-10-18'}}}}];depUI.cambio(estado,false);
 assert(q('[data-rl="reubicar"]'),'acción para mover al periodo de sus fechas');assert.match(q('[data-rl-fuera="x"]').textContent,/corresponden a S12 \(2026-10-12 al 2026-10-18\)/);assert.match(q('[data-rl-fuera="x"]').textContent,/número de nómina impreso no define la semana/);
 await host().onclick({target:q('[data-rl="reubicar"]')});const ultimo=acciones.filter(a=>Array.isArray(a)&&a[0]==='contexto').at(-1);
 assert.deepEqual(acciones.find(a=>Array.isArray(a)&&a[0]==='reubicar'),['reubicar','x']);assert.equal(ultimo[2].semana,12,'recarga el periodo del comprobante');assert.equal(q('[data-rl-semana]').value,'12');
 estado.archivos=[{id:'r',documento_id:'d',ruta:'privado',estado:'ARCHIVADO',datos:{nombre:'registrado.xml',desde:'2026-10-12',hasta:'2026-10-18'}}];estado.contexto={...estado.contexto,desde:'2026-05-25',hasta:'2026-05-31'};depUI.cambio(estado,false);
 assert.equal(q('[data-rl="reubicar"]'),null,'un original registrado no se mueve de periodo');
 consulta=true;await window.PLATINUM_ARCHIVO_LIBRE.abrir();assert(q('[data-rl-files]').disabled);await click('cerrar');assert.equal($('modals').childElementCount,0);
 // Abierto desde la ficha: al cerrar regresa a su expediente (que vuelve a consultar la fuente canónica); otra persona no.
 s.WORKERS=[{id:'t1',obra_id:'o'}];s.openDetail=(...a)=>acciones.push(['ficha',...a]);consulta=false;
 await window.PLATINUM_ARCHIVO_LIBRE.abrir({semana:9,volver:'ficha',trabajador_id:'t1'});assert([...host().querySelectorAll('[data-rl="cerrar"]')].some(b=>/Volver/.test(b.textContent)));await click('cerrar');
 assert.equal(JSON.stringify(acciones.at(-1)),JSON.stringify(['ficha','t1',null,{seccion:'expediente'}]));
 await window.PLATINUM_ARCHIVO_LIBRE.abrir({semana:9,volver:'ficha',trabajador_id:'otro'});await click('cerrar');assert.equal(acciones.at(-1),'cerrar');
 console.log('PASS archivo contexto DOM sintético: 25 comprobaciones (incluye mover un original al periodo de sus fechas), sin navegador');
})().catch(e=>{console.error(e);process.exitCode=1;});
