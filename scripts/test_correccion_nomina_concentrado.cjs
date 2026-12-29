/* Concentrado por contratista: el reporte de NOI de otra semana se avisa, los renglones que no se leen se dicen, sólo se comparan
   importes y una carga equivocada se reemplaza con motivo. Código real de concentrado-contratistas.js, 35 y 117; base simulada. */
'use strict';
const assert=require('node:assert/strict'),XLSX=require('xlsx-js-style'),{modulo,leer,pagina}=require('./soporte_interfaz.cjs');
const plano=x=>JSON.parse(JSON.stringify(x)),ENC=['Clave','Nombre del trabajador','RFC','Total percepciones','Total ISR','Total IMSS','Total deducciones','Neto pagado'];
const P=(n,per,isr=10,imss=5)=>[n,'PERSONA '+n,`PEPX90010${n}AB1`,per,isr,imss,Number(isr||0)+Number(imss||0),per-Number(isr||0)-Number(imss||0)];
const libro=(nombre,...hojas)=>{const wb=XLSX.utils.book_new();hojas.forEach((h,i)=>XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(h),'HOJA'+(i+1)));const b=XLSX.write(wb,{type:'array',bookType:'xlsx'});return {name:nombre,arrayBuffer:async()=>b,huella:nombre+JSON.stringify(hojas)};};
function caja({guardado=[],responde=true,rpc=()=>({data:{reemplazadas:1},error:null})}={}){
 const filas=guardado.map((x,i)=>({id:'r'+i,obra_id:'o',anio:2026,semana:39,tipo_calculo:'NOMINA',fuente_documental:'NOI',subsidio:0,...x})),rpcs=[],bitacora=[];
 const trab=[1,2,3,4].map(n=>({id:'w'+n,obra_id:'o',no_trab:n,contratista:'CONTRATISTA '+(n%2?'A':'B'),nombres:'PERSONA '+n,rfc:`PEPX90010${n}AB1`}));
 const c=pagina('<input id="cc-archivo"><select id="cc-imp-periodo"></select>',{XLSX,EMPRESA_ACTIVA:'E',OBRA:{id:'o'},OBRAS:[{id:'o',nombre:'OBRA NORTE'},{id:'x',nombre:'OBRA SUR'}],USER:{email:'prueba@ficticio.test'},WORKERS:[],avisos:[],rpcs,filas,bitacora,
  esc:x=>String(x??''),money:x=>Number(x).toFixed(2),redondearCentavos:x=>Math.round(Number(x)*100)/100,textoError:e=>String(e?.message??e),empresaDeObra:()=>'E',exigeEdicion:()=>true,puedeEditarTrabajador:()=>true,markWrite(){},semanaValida:n=>n>0,retSumarDias:(d,n)=>new Date(Date.parse(d+'T12:00Z')+n*864e5).toISOString().slice(0,10),
  fetchAllRows:async f=>f(),sb:{rpc:async(n,p)=>{rpcs.push([n,plano(p)]);return rpc(n,p);},from:t=>{const f=[];const q={select:()=>q,in:()=>q,gte:()=>q,eq:(k,v)=>{f.push([k,v]);return q;},insert:v=>{(t==='control_bitacora'?bitacora:filas).push(...[].concat(v).map(plano));return Promise.resolve({error:null});},
   then:(a,b)=>Promise.resolve({data:t==='trabajadores'?trab:t==='control_desglose_noi'?plano(filas.filter(x=>f.every(([k,v])=>x[k]===v))):[],error:null}).then(a,b)};return q;}}});
 c.$=id=>c.document.getElementById(id);c.toast=(m,t)=>c.avisos.push([m,t]);c.modal2=h=>{c.$('modals').innerHTML=h;};c.closeModal2=()=>{c.$('modals').innerHTML='';};c.respuesta=responde;
 c.usar(modulo('122'),modulo('35'),leer('concentrado-contratistas.js'));c.ctrlSha=async()=>'huella-'+c.archivo;c.ccObra=()=>c.OBRAS[0];c.ccGenerar=async()=>{};
 Object.defineProperty(c.$('cc-imp-periodo'),'value',{value:'39|SEMANAL|2026|2026-12-21|2026-12-27'});
 c.importar=async f=>{c.archivo=f.huella;await c.ccImportar({files:[f],disabled:false,isConnected:true,closest:()=>null,setAttribute(){},removeAttribute(){},textContent:'',value:'x'});};return c;
}
const de=(n,per,isr=10,imss=5,q={})=>({trabajador_numero:n,trabajador_nombre:'PERSONA '+n,percepciones:per,isr,imss,total_deducciones:isr+imss,neto:per-isr-imss,archivo_sha256:'anterior',archivo_nombre:'viejo.xlsx',...q});
(async()=>{
 // 1. Normal: pregunta sin advertencias e importa. Lee todas las hojas.
 {const c=caja();await c.importar(libro('NOI.xlsx',[ENC,P(1,1000),P(2,2000)],[ENC,P(3,3000)]));assert.equal(c.preguntas.length,1);assert(!/ATENCIÓN|no se pud/.test(c.preguntas[0]));assert.deepEqual(plano(c.filas.map(x=>[x.trabajador_numero,x.neto])),[[1,985],[2,1985],[3,2985]]);assert.match(c.avisos.at(-1)[0],/3 filas NOI importadas/);}
 // 2. El archivo dice otra semana, un renglón no se lee y un ISR viene en blanco: se dice antes de guardar; decir que no, no guarda.
 {const raro=libro('NOI.xlsx',[['NOMINA DEL 14/12/2026 AL 20/12/2026'],ENC,P(1,1000,''),['2-A',...P(2,2000).slice(1)]]);
  for(const responde of [false,true]){const c=caja({responde});await c.importar(raro);const q=c.preguntas[0];assert.match(q,/ATENCIÓN: Este archivo parece de otro periodo/);assert.match(q,/del 14\/12\/2026 al 20\/12\/2026/);assert.match(q,/1 renglón no se pudo leer[\s\S]*clave 2-A/);assert.match(q,/en blanco[\s\S]*#1/);
   assert.equal(c.filas.length,responde?1:0);if(responde)assert(c.bitacora[0].detalle.advertencias.length===3,'la advertencia queda en la bitácora');}}
 // 3. El mismo archivo ya guardado en otra semana.
 {const f=libro('NOI.xlsx',[ENC,P(1,1000)]),c=caja({guardado:[de(1,1000,10,5,{semana:38,archivo_sha256:'huella-'+f.huella})]});await c.importar(f);assert.match(c.preguntas[0],/este mismo archivo ya está guardado en S38/);}
 // 4. Mismo importe en un archivo corregido no es un dato distinto: sólo entra quien faltaba.
 {const c=caja({guardado:[de(1,1000),de(2,2000)]});await c.importar(libro('NOI corregido.xlsx',[ENC,P(1,1000),P(2,2000),P(3,3000)]));assert.match(c.preguntas[0],/¿Importar 1 fila[\s\S]*2 ya estaban con los mismos importes/);assert.equal(c.filas.length,3);assert.equal(c.rpcs.length,0);}
 // 5. Importes distintos: enseña qué cambia, exige motivo y pide el reemplazo de una vez; lo que no viene en el archivo se puede retirar.
 {const c=caja({guardado:[de(1,900),de(2,2000),de(4,400)]});await c.importar(libro('NOI bueno.xlsx',[ENC,P(1,1000),P(2,2000),P(3,3000)]));const h=c.$('modals').innerHTML;
  assert.equal(c.preguntas.length,0);assert.match(h,/Cambia 1 persona/);assert.match(h,/\$885\.00 → <strong>\$985\.00/);assert.match(h,/Quitar también a 1 persona guardada que no viene[\s\S]*#4 PERSONA 4/);
  c.$('cc-r-motivo').value='corto';await c.ccGuardarReemplazo();assert.equal(c.rpcs.length,0);assert.match(c.avisos.at(-1)[0],/Escribe el motivo/);
  c.$('cc-r-motivo').value='Se cargó el archivo de otra semana';await c.ccGuardarReemplazo();const [n,p]=c.rpcs[0];assert.equal(n,'concentrado_reemplazar_noi');assert.deepEqual([p.p_obra,p.p_anio,p.p_semana],['o',2026,39]);
  assert.deepEqual(p.p_filas.map(x=>x.trabajador_numero),[1,3]);assert.deepEqual(p.p_retirar.sort(),['r0','r2']);assert.match(c.avisos.at(-1)[0],/Lo anterior quedó en la bitácora/);assert.equal(c.filas.length,3,'la pantalla no borra ni inserta por su cuenta');}
 // 6. Respuesta perdida: no afirma que falló y deja la ventana para repetir.
 {const c=caja({guardado:[de(1,900)],rpc:()=>({data:null,error:{message:'TypeError: Failed to fetch',code:''}})});await c.importar(libro('NOI.xlsx',[ENC,P(1,1000)]));c.$('cc-r-motivo').value='Corrección del importe';await c.ccGuardarReemplazo();assert.match(c.avisos.at(-1)[0],/no sabemos si se reemplazó/);assert(c.$('cc-r-motivo'));}
 // 7. Un importe capturado a mano no se reemplaza desde un archivo; la semana repetida igual sólo se informa.
 {const c=caja({guardado:[de(1,900,10,5,{fuente_documental:'HISTORICO_MANUAL'})]});await c.importar(libro('NOI.xlsx',[ENC,P(1,1000)]));assert.match(c.avisos.at(-1)[0],/capturado a mano/);assert.equal(c.$('modals').innerHTML,'');
  const d=caja({guardado:[de(1,1000)]});await d.importar(libro('NOI.xlsx',[ENC,P(1,1000)]));assert.match(d.avisos.at(-1)[0],/ya estaban importados/);assert.equal(d.preguntas.length,0);}
 // 8. Segundo archivo de la semana, sólo con personas nuevas y sin quitar a nadie: se guarda y la tabla se vuelve a generar.
 {const c=caja({guardado:[de(1,1000)]});let generado=0;c.ccGenerar=async()=>{generado++;};c.document.body.insertAdjacentHTML('beforeend','<input id="cc-d1"><input id="cc-d2"><input id="cc-periodo">');await c.importar(libro('NOI parte 2.xlsx',[ENC,P(2,2000)]));
  assert.match(c.$('modals').innerHTML,/ya tiene otro archivo/);assert.equal(generado,0);await c.ccGuardarReemplazo();assert.equal(c.rpcs.length,0);assert.equal(c.filas.length,2);assert.equal(c.$('modals').innerHTML,'');assert.equal(generado,1,'la pantalla muestra lo recién guardado');assert.equal(c.$('cc-d1').value,'2026-12-21');}
 // 9. Una clave de NOI ligada a mano a una persona: el mismo archivo no la repite y el corregido la reemplaza sin perder la liga.
 {const ext=per=>[9001,'NOMBRE DE NOI','',per,10,5,15,per-15],liga=de(4,1000,10,5,{trabajador_id:'w4',contratista:'CONTRATISTA C',nota_origen:'Contratista corregido el 27/12/2026 (antes: SIN VINCULAR) · clave NOI 9001'});
  const c=caja({guardado:[de(1,1000),liga]});await c.importar(libro('NOI.xlsx',[ENC,P(1,1000),ext(1000)]));assert.match(c.avisos.at(-1)[0],/ya estaban importados/);assert.equal(c.filas.length,2,'no se repite a la persona');
  await c.importar(libro('NOI corregido.xlsx',[ENC,P(1,1000),ext(1100)]));c.$('cc-r-motivo').value='Corrección del importe en NOI';await c.ccGuardarReemplazo();const p=c.rpcs[0][1];
  assert.deepEqual(p.p_filas.map(x=>[x.trabajador_id,x.trabajador_numero,x.contratista,x.neto]),[['w4',4,'CONTRATISTA C',1085]]);assert.deepEqual(p.p_retirar,['r1']);
  // Si la persona ya viene en el archivo con su propio número, la clave suelta sigue SIN VINCULAR.
  const d=caja({guardado:[liga]});await d.importar(libro('NOI.xlsx',[ENC,P(4,1000),ext(700)]));assert.deepEqual(plano(d.filas.map(x=>[x.trabajador_numero,x.contratista])),[[4,'CONTRATISTA C'],[9001,'SIN VINCULAR']]);}
 console.log('OK concentrado: archivo de otra semana, renglones sin leer, sólo importes y reemplazo con motivo');
})().catch(e=>{console.error(e);process.exit(1);});
