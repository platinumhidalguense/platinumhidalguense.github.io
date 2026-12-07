// La reposición sólo nace de la RPC atómica de cancelación (86); el alta desde recibos pasa por el asistente controlado (89).
const fs=require('fs'),vm=require('vm'),acorn=require('acorn'),assert=require('node:assert/strict');
const src=fs.readFileSync('frontend/modulos/19-cheques.js','utf8'),tree=acorn.parse(src,{ecmaVersion:'latest'}).body;
const extracted=tree.filter(n=>n.type==='FunctionDeclaration'&&['crAnalizar','crCrearFaltantes'].includes(n.id.name)).map(n=>src.slice(n.start,n.end)).join('\n');
(async()=>{
 const ui={'cr-sem':{value:'S17'},'cr-out':{},'cr-btn':{classList:{add(){},toggle(){}}}},docs=[{id:'a',trabajador_id:'w',nomina_tipo:'NOMINA'},{id:'b',trabajador_id:'w2',nomina_tipo:'FINIQUITO'},{id:'c',trabajador_id:'w3',nomina_tipo:'NOMINA'}].map(d=>({...d,semana:'S17'}));let downloads=0,analysisError=false,asistente=[],closed=0;
 const a={window:{PLATINUM_CHEQUES_PRERREGISTRO:{crear:o=>asistente.push(o)}},OBRA:{id:'o'},USER:{email:'prueba@example.invalid'},DOCSX:docs,CHEQUES:[],WORKERS:['w','w2','w3'].map(id=>({id,obra_id:'o'})),_RECCACHE:{},$:id=>ui[id],normSem:x=>String(x).replace(/\D/g,''),esRecibo:()=>true,skeletonRows:()=>'',esc:x=>String(x),money:x=>Number(x).toFixed(2),fullName:w=>w.id,finTransDe:()=>false,toast(){},confirm:()=>true,markWrite(){},closeModal:()=>closed++,loadObraData:async()=>{},periodoCorto:()=>'',leerReciboArchivado:async()=>{downloads++;return{neto:300,tipo:null};},chqResolverNeto:async()=>({neto:300}),
  sb:{rpc:async()=>analysisError?{error:{message:'Consulta denegada'}}:{data:{obra_id:'o',filas:docs.map((d,i)=>({...d,archivo:d.id,hash:'hash',confiable:i<2,tipo:i===0?'FINIQUITO':i===1?'NOMINA':null,neto:300}))}},from:()=>{throw Error('Sin inserciones directas de cheques');}}};
 vm.createContext(a);vm.runInContext(extracted,a);await a.crAnalizar();assert.equal(downloads,1,'Reutiliza la lectura canónica verificada');assert.equal(a.window._CR.rows[0].tp,'FINIQUITO','Corrige la etiqueta NOMINA antigua');assert.equal(a.window._CR.rows[2].estado,'REVISION_CONCEPTO','No hereda una etiqueta por defecto en lectura ambigua');
 await a.crCrearFaltantes();assert.equal(closed,1);assert.equal(asistente.length,1,'Abre el asistente controlado');
 assert.deepEqual(JSON.parse(JSON.stringify(asistente[0].candidatos)).map(c=>[c.obra_id,c.semana,c.trabajador_id,c.concepto]),[['o',17,'w','FINIQUITO']],'Sólo finiquitos faltantes; el servidor fija importe y obligación');
 analysisError=true;await a.crAnalizar();assert.match(ui['cr-out'].textContent,/Consulta denegada/);
 // Sin restos de la creación directa con reposición: la reposición la crea control_cancelar_reponer_cheque.
 assert(!/reemplaza_cheque_id:reemplaza|from\('cheques'\)\.insert/.test(src),'Sin inserción directa de reposiciones');
 const r86=fs.readFileSync('frontend/modulos/86-cancelacion-reposicion-cheques.js','utf8');assert(r86.includes("'CANCELAR Y CREAR REPOSICION'")&&r86.includes("'CANCELAR_SIN_REPOSICION'"),'Reposición y cancelación sin reponer por RPC');
 console.log('PASS reposición UI: análisis de recibos, concepto ambiguo, faltantes al asistente sin inserciones y reposición sólo por la RPC atómica.');
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
