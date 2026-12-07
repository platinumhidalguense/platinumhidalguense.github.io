const fs=require('node:fs'),vm=require('node:vm'),acorn=require('acorn'),assert=require('node:assert/strict');
const src=fs.readFileSync('frontend/modulos/19-cheques.js','utf8'),names=['chqTrabajadorCaptura','chqCapturaExistente','chqMostrarRespaldo','saveCheque'];
const code=acorn.parse(src,{ecmaVersion:'latest'}).body.filter(n=>n.type==='FunctionDeclaration'&&names.includes(n.id.name)).map(n=>src.slice(n.start,n.end)).join('\n');
const aviso={textContent:'',children:[],appendChild(x){this.children.push(x);}},elements={'c-neto-fuente':aviso,'c-save':{textContent:'Guardar',disabled:false,innerHTML:''}};
for(const [k,value] of Object.entries({'f-c-num':'1234','f-c-consec':'007'}))elements[k]={value};
let messages=[],opened=null,confirmed=false,writes=0,saved=[],resolved=0;
const r={neto:2000,origen:'NOI S1',desde:'2026-01-05',hasta:'2026-01-11',semana:1,advertencias:['PDF pendiente de lectura.'],expedicion:{cierre_id:'c',estado_cierre:'REVISADO',requisitos_cierre_cumplidos:false,pendiente:'Cierre S1 en REVISADO. Solicita autorización.'}};
const existing={id:'q',estatus:'PENDIENTE',obra_id:'o',trabajador_id:'w',semana:'S1',tipo_pago:'FINIQUITO',importe:2000,num_cheque:'',consecutivo:'',updated_at:'v0'};
const gestion={guardarFolios:async(id,num,con)=>{saved.push({id,num,con});return {...existing,num_cheque:num,consecutivo:con};},refrescar(){}};
const box={window:{PLATINUM_FLOWS:{abrirCierre:id=>{opened=id;}},PLATINUM_GESTION_CHEQUES:gestion},USER:{id:'u',email:'prueba@example.test'},OBRA:{id:'o'},WORKERS:[{id:'w'}],CHEQUES:[existing],normSem:x=>String(x).replace(/\D/g,''),Number,
 $:id=>elements[id]||null,money:x=>Number(x).toFixed(2),fullName:()=> 'PERSONA PRUEBA',document:{createElement:()=>({})},confirm:()=>confirmed,toast:m=>messages.push(m),chqResolverNeto:async()=>{resolved++;return r;},markWrite:()=>{writes++;},closeModal(){},loadObraData:async()=>{},console,
 sb:{from:()=>{throw Error('Sin escrituras directas');}}};
vm.createContext(box);vm.runInContext(code,box);
const ficha=(puede=true)=>{box.window._CHQ_FORM={id:'q',obra:'o',version:existing.updated_at,permisos:{puede:{capturar:puede},motivo:{capturar:puede?'':'Cheque ENTREGADO: sus folios no se modifican.'}},ocupado:false};elements['c-save'].disabled=false;};
(async()=>{box.chqMostrarRespaldo(r);assert(aviso.textContent.includes('Importe verificado'));assert(aviso.children.some(x=>x.textContent.includes('Expedición pendiente')));
 const button=aviso.children.find(x=>x.textContent==='Revisar cierre S1');assert(button);button.onclick();assert.equal(opened,null);confirmed=true;button.onclick();assert.equal(opened,'c');
 aviso.children=[];box.chqMostrarRespaldo(r,true);assert(aviso.children.some(x=>x.textContent.includes('Cheque existente')));assert(!aviso.children.some(x=>x.textContent==='Revisar cierre S1'));
 // Captura de folios en cualquier semana: ruta de folios con versión, sin expedir, sin revalidar neto ni tocar cierre.
 for(const sem of [1,25,26,27,30,31,53]){existing.semana='S'+sem;elements['f-c-num'].value=String(1000+sem);ficha();await box.saveCheque('q');const s=saved.at(-1);assert.equal(s.num,String(1000+sem));assert.equal(s.con,'007');}
 assert.equal(saved.length,7);assert.equal(writes,7,'Folios de todas las semanas sin depender del cierre');assert.equal(resolved,0,'Capturar folios no revalida importe ni expide');assert.equal(existing.estatus,'PENDIENTE');
 assert(messages.at(-1).includes('sigue PENDIENTE'),'El mensaje aclara que el estatus no cambió');
 ficha();elements['f-c-consec'].value='';await box.saveCheque('q');assert.equal(saved.length,7);assert(messages.at(-1).includes('juntos'),'Número y consecutivo juntos');elements['f-c-consec'].value='007';
 ficha(false);elements['f-c-num'].value='5555';await box.saveCheque('q');assert.equal(saved.length,7);assert(messages.at(-1).includes('ENTREGADO'),'Sin permiso del servidor muestra su motivo');
 ficha();box.OBRA={id:'otra'};await box.saveCheque('q');assert.equal(saved.length,7,'Cambio de centro no escribe');box.OBRA={id:'o'};
 ficha();await box.saveCheque(null).catch(()=>{});assert.equal(saved.length,7,'Sin id no inserta');
 assert(!box.chqCapturaExistente({...existing,eliminado:true},{id:'w'},existing.semana,'FINIQUITO',2000));
 assert(!box.chqCapturaExistente(existing,{id:'otro'},existing.semana,'FINIQUITO',2000));
 assert(!box.chqCapturaExistente(existing,{id:'w'},existing.semana,'CHEQUE',2000));
 console.log('PASS captura de cheques existentes: folios en todas las semanas sin expedir ni revalidar, cierre separado, permisos del servidor, contexto y creación nueva fuera de esta ruta.');
})().catch(e=>{console.error(e);process.exitCode=1;});
