// Certificados y acuses que no dejan copias sueltas ni afirman lo que no pasó; cuadrillas de un PDF con dos personas del mismo nombre; y el aviso de quien sólo consulta.
'use strict';
const {pantallas,settle,assert}=require('./soporte_imss.cjs');
(async()=>{let n=0;
 const archivo=(texto='CERTIFICADO')=>Object.assign(new Blob([texto],{type:'application/pdf'}),{name:'prueba.pdf'});
 // El archivo sube, la liga falla: lo dice como es, y elegir el mismo archivo usa el que ya está.
 {const p=pantallas({control_casos_imss:[{id:'k1',obra_id:'A',trabajador_id:'w101',updated_at:'v0'}]}),f=p.db.t.control_casos_imss[0],subir=()=>{p.c.__f=archivo();return p.correr("ctrlSubirArchivoIMSS('k1','w101',__f)");};
  p.db.fallas=[{que:'update:control_casos_imss',modo:'red'}];await assert.rejects(subir(),/ya se subió, pero falta ligarlo.*no se duplica/);assert.equal(f.certificado_archivo||null,null);
  await subir();assert.equal(p.db.archivos.size,1,'una sola copia');assert(p.db.archivos.has(f.certificado_archivo));assert.match(f.certificado_archivo,/^A\/w101\/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.pdf$/);
  await subir();assert.equal(p.db.archivos.size,1,'repetirlo no crea otra');
  p.c.__f=archivo('OTRO');await assert.rejects(p.correr("ctrlSubirArchivoIMSS('k1','w101',__f)"),/Otra persona ya archivó/,'no se cambia el que ya está');n++;}
 // La respuesta de la liga se pierde, pero sí quedó: no se da por fallida.
 {const p=pantallas({control_casos_imss:[{id:'k1',obra_id:'A',trabajador_id:'w101',updated_at:'v0'}]});p.db.fallas=[{que:'update:control_casos_imss',modo:'perdida'}];p.c.__f=archivo();await p.correr("ctrlSubirArchivoIMSS('k1','w101',__f)");assert(p.db.archivos.has(p.db.t.control_casos_imss[0].certificado_archivo));
  // Se corta al subir y después de subir: el reintento termina con una sola copia.
  const q=pantallas({control_casos_imss:[{id:'k1',obra_id:'A',trabajador_id:'w101',updated_at:'v0'}]});q.db.fallas=[{que:'subir',modo:'perdida'}];q.c.__f=archivo();await assert.rejects(q.correr("ctrlSubirArchivoIMSS('k1','w101',__f)"),/Se cortó la conexión al subir/);
  await q.correr("ctrlSubirArchivoIMSS('k1','w101',__f)");assert.equal(q.db.archivos.size,1);n++;}
 // Cuadrillas de un PDF.
 const importar=async(contratista,personas,nombres)=>{const p=pantallas({cuadrillas:[]});p.c.WORKERS=personas.map(([no,nombre,contr])=>p.persona(no,nombre,{contratista:contr}));p.db.t.trabajadores=p.c.WORKERS.map(w=>({...w}));p.c.skeletonTabla=()=>'';
  p.c.pdfjsLib={getDocument:()=>({promise:Promise.resolve({numPages:1,getPage:async()=>({getTextContent:async()=>({items:['ALBAÑILES - RICARDO',...nombres].map((s,i)=>({str:s,transform:[1,0,0,1,10,700-20*i]}))})})})})};
  p.correr('openImportCuadrillas()');p.c.$('ic-contr').value=contratista;p.c.$('ic-contr').dataset.tocado='1';await p.correr("icLeer({target:{files:[{arrayBuffer:async()=>new ArrayBuffer(1)}]}})");return p;},filas=p=>p.correr('IMPCU.grupos[0].filas.map(f=>[f.w&&f.w.no_trab,!!f.aceptar])'),plano=x=>JSON.parse(JSON.stringify(x));
 const DOS=[[110,'LOPEZ PRUEBA MARIO','EMPRESA'],[125,'LOPEZ PRUEBA MARIO','CONTRATISTA UNO'],[126,'RUIZ EJEMPLO PEDRO','CONTRATISTA UNO']];
 // Mismo nombre, uno solo del contratista del PDF: se propone ése y se avisa que hay otro.
 {const p=await importar('CONTRATISTA UNO',DOS,['LOPEZ PRUEBA MARIO','RUIZ EJEMPLO PEDRO']);assert.deepEqual(plano(filas(p)),[[125,true],[126,true]]);assert.match(p.ventana(),/hay 2 personas con este nombre: #110, #125/);assert.match(p.ventana(),/Se propone la de CONTRATISTA UNO/);n++;}
 // Nadie, o más de uno, del contratista: no se marca a nadie hasta que la persona elige; y la misma no puede ir dos veces.
 {const p=await importar('OTRO CONTRATISTA',DOS,['LOPEZ PRUEBA MARIO','LOPEZ PRUEBA MARIO']);assert.deepEqual(plano(filas(p)),[[null,false],[null,false]]);assert.match(p.ventana(),/Elige cuál es/);
  p.correr("icElegir(0,0,'w110')");assert.deepEqual(plano(filas(p)),[[110,true],[null,false]]);p.textos();p.correr("icElegir(0,1,'w110')");assert.deepEqual(plano(filas(p)),[[110,true],[null,false]]);assert.match(p.textos().join(),/#110 ya está elegido en otro renglón/);p.correr("icElegir(0,1,'w125')");
  p.db.fallas=[{que:'insert:cuadrillas',modo:'perdida'},{que:'update:trabajadores',modo:'perdida'}];await p.pulsar('Aplicar lo seleccionado');await settle(4);assert.equal(p.db.t.cuadrillas.length,1);assert.match(p.textos().join(),/2 trabajador\(es\) asignados/);assert.equal(p.db.t.trabajadores.filter(x=>x.id_cuadrilla===p.db.t.cuadrillas[0].id).length,2);n++;}
 // Quien sólo consulta no lee que puede registrar.
 {const p=pantallas({});p.db.sb.rpc=async()=>({data:{salud:false,usuario_id:'u'},error:null});p.c.edita=false;await p.correr('openCtrlIncidentes()');assert.match(p.ventana(),/sólo de consulta: puedes ver los incidentes/);assert.doesNotMatch(p.ventana(),/Puedes registrar incidentes/);
  p.c.edita=true;await p.correr('openCtrlIncidentes()');assert.match(p.ventana(),/Puedes registrar incidentes/);n++;}
 console.log(`OK archivos, homónimos y aviso de consulta: ${n} contratos`);
})().catch(e=>{console.error(e);process.exit(1);});
