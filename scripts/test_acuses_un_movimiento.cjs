// Importar acuses IMSS: constancia de IDSE con uno o varios movimientos, del PDF a la fila que se archiva. Código real de los
// módulos 04 y 14, DOM mínimo y lectores de PDF simulados. Texto, nombres, NSS y registro patronal ficticios. Sin red ni escrituras.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{webcrypto}=require('node:crypto');
let n=0;const plano=x=>x===undefined?null:JSON.parse(JSON.stringify(x)),eq=(a,b,m)=>{assert.deepEqual(plano(a),plano(b),m);n++;},ok=(c,m)=>{assert(c,m);n++;};
const padron=fs.readFileSync('frontend/modulos/04-padron-expedientes.js','utf8'),fuente=fs.readFileSync('frontend/modulos/14-importacion-documental.js','utf8');
const HOY='2026-12-23'; // el formulario propone la fecha de hoy y ALTA
const nss=i=>'9900000000'+i,persona=(i,nombre,mas={})=>({id:'w'+i,obra_id:'obra',nombres:nombre,primer_apellido:'FICTICIA',segundo_apellido:'PRUEBA',nss:nss(i),curp:'',estatus:'ACTIVO',fecha_alta:'2026-12-01',...mas});
const UNO=persona(1,'UNO'),DOS=persona(2,'DOS'),TRES=persona(3,'TRES');
/* Renglón en el orden en que pdf.js lo entrega: $ tipo nombre salario tipoSal UMF ext fecha NSS tipoTrab causa */
const renglon=(tipo,quien,fecha,o={})=>`$ ${tipo} ${o.nombre||'FICTICIA PRUEBA '+quien.nombres} 100.00 0 001 0 ${fecha} ${o.nss||quien.nss} 1 ${tipo==='2'?'2':'0'}`;
const constancia=(...renglones)=>'Constancia de presentación de movimientos afiliatorios Información General EMPRESA FICTICIA En términos de ley X0000000000 2026-12-15 10:00 lote 000001 '
 +'Relación de movimientos operados '+renglones.join(' ')+' Para efectos de lo anterior se expide la presente';

function crear(workers){
 const s={insertados:[],cambios:[],avisos:[],confirmado:'',ia:0,previos:[],respuestaIA:null};
 const el={'pdf-cat':{value:'ACUSE_IMSS'},'pdf-sub':{value:'ALTA'},'pdf-sem':{value:''},'pdf-fecha':{value:HOY},'pdf-prev':{innerHTML:''},'pdf-btn':{innerHTML:'',classList:{remove(){}}}};
 const consulta=()=>{const q={select:()=>q,eq:()=>q,in:async()=>({data:s.previos,error:null})};return q;};
 const c={console,Date,Math,Number,String,Array,Object,Set,Map,JSON,Promise,Error,RegExp,Uint8Array,Blob,crypto:webcrypto,
  WORKERS:workers.map(w=>({...w})),DOCSX:[],OBRA:{id:'obra'},USER:{email:'prueba@example.test',id:'u'},IA_BANNER:'[IA]',
  $:id=>el[id],esc:x=>String(x??''),money:x=>Number(x).toFixed(2),fmtD:x=>String(x),today:()=>HOY,skeletonRows:()=>'',toast:m=>s.avisos.push(m),closeModal(){},markWrite(){},loadObraData:async()=>{},
  fullName:w=>[w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' '),isoADMY:v=>v.split('-').reverse().join('/'),isoWeekDe:()=>0,
  confirm:t=>{s.confirmado=t;return true;},extraerConIA:async()=>{s.ia++;return s.respuestaIA;},
  sb:{storage:{from:()=>({upload:async()=>({error:null})})},from:t=>({...consulta(),insert:async f=>{assert.equal(t,'documentos');s.insertados.push(f);return {error:null};},update:v=>({eq:async(_,id)=>{s.cambios.push({id,...v});return {error:null};}})})},
  // Un «PDF» es el arreglo de textos de sus páginas, en JSON.
  pdfjsLib:{getDocument:({data})=>{const p=JSON.parse(Buffer.from(data).toString());return {promise:Promise.resolve({numPages:p.length,getPage:async i=>({getTextContent:async()=>({items:p[i-1].split(' ').map(str=>({str}))})})})};}},
  PDFLib:{PDFDocument:{load:async b=>JSON.parse(Buffer.from(b).toString()),create:async()=>{const p=[];return {copyPages:async(src,ix)=>ix.map(i=>src[i]),addPage:x=>p.push(x),save:async()=>new Uint8Array(Buffer.from(JSON.stringify(p)))};}}}};
 c.window=c;c.globalThis=c;vm.createContext(c);
 for(const f of ['fechaAcuseISO','indiceAcusesIMSS','estadoAcuseIMSS'])vm.runInContext(new RegExp('function '+f+'\\([\\s\\S]*?\\n\\}').exec(padron)[0],c);
 vm.runInContext(fuente,c);
 const filas=()=>vm.runInContext('PDFIMP',c);
 return {s,el,c,filas,
  leer:async(...pdfs)=>{await c.parsePdfs({files:pdfs.map((p,i)=>({name:'archivo'+(i+1)+'.pdf',arrayBuffer:async()=>{const b=Buffer.from(JSON.stringify([].concat(p)));return b.buffer.slice(b.byteOffset,b.byteOffset+b.length);}}))});return filas();},
  archivar:async()=>{await c.applyPdfImport();return s.insertados.map(d=>[d.trabajador_id,d.subtipo,d.fecha_doc]);}};
}
const lectura=xs=>xs.map(x=>[x.ownerId,x.sel,x.mov?.tipo??null,x.mov?.fecha_mov??null]);

(async()=>{
 /* ---------- Un movimiento: tipo y fecha del renglón, aunque el formulario diga ALTA y hoy ---------- */
 for(const [codigo,tipo,subtipo,mov] of [['1','ALTA','ALTA','ALTA CON ACUSE'],['8','REINGRESO','ALTA','ALTA CON ACUSE'],['2','BAJA','BAJA','BAJA CON ACUSE'],['7','MODIFICACION SALARIAL','MODIFICACION SALARIAL','MODIFICACION CON ACUSE']]){
  const p=crear([{...UNO,...(codigo==='2'?{estatus:'BAJA',fecha_baja:'2026-12-10'}:{})},DOS]),x=await p.leer(constancia(renglon(codigo,UNO,'10/12/2026')));
  eq(lectura(x),[['w1',true,tipo,'10/12/2026']],tipo+': una fila, con su persona, tipo y fecha');
  eq(await p.archivar(),[['w1',subtipo,'2026-12-10']],tipo+': se archiva con los datos del acuse');
  eq(p.s.cambios,[{id:'w1',movimiento_imss:mov,fecha_mov_imss:'2026-12-10'}],tipo+': la ficha recibe el movimiento y la fecha del acuse');
  ok(p.el['pdf-prev'].innerHTML.includes('1 movimiento(s)')&&!p.el['pdf-prev'].innerHTML.includes('ampara a todos')&&!p.el['pdf-prev'].innerHTML.includes('No se leyó')&&p.s.confirmado.includes('1 '+tipo)&&p.s.ia===0,tipo+': vista previa y confirmación');
 }
 {const p=crear([UNO,DOS]);p.el['pdf-sub'].value='BAJA';p.el['pdf-fecha'].value='2026-01-01';await p.leer(constancia(renglon('8',UNO,'10/12/2026')));eq(await p.archivar(),[['w1','ALTA','2026-12-10']],'el formulario no cambia lo leído en el acuse');}

 /* ---------- Dos movimientos: alta y baja en la misma constancia ---------- */
 {const p=crear([UNO,{...DOS,estatus:'BAJA',fecha_baja:'2026-12-11'},TRES]),x=await p.leer(constancia(renglon('8',UNO,'10/12/2026'),renglon('2',DOS,'11/12/2026')));
  eq(lectura(x),[['w1',true,'REINGRESO','10/12/2026'],['w2',true,'BAJA','11/12/2026']],'dos movimientos: una fila por persona');
  eq(await p.archivar(),[['w1','ALTA','2026-12-10'],['w2','BAJA','2026-12-11']],'dos movimientos: cada quien con lo suyo');
  ok(p.s.insertados[0].hash===p.s.insertados[1].hash&&p.el['pdf-prev'].innerHTML.includes('ampara a todos'),'la misma constancia en los dos expedientes');}
 {const p=crear([UNO,DOS]);eq(lectura(await p.leer([constancia(renglon('8',UNO,'10/12/2026')).replace(/ Para efectos.*/,''),renglon('2',DOS,'11/12/2026')])),[['w1',true,'REINGRESO','10/12/2026'],['w2',true,'BAJA','11/12/2026']],'tabla que sigue en la segunda página');}

 /* ---------- La persona: nunca peor que la búsqueda por NSS o CURP en el texto ---------- */
 const quien=async(workers,texto)=>lectura(await crear(workers).leer(texto)).map(x=>x.slice(0,2));
 eq(await quien([DOS,{...UNO,nss:'9900-00-0000-1'}],constancia(renglon('2',UNO,'10/12/2026'))),[['w1',true]],'NSS de la ficha con guiones');
 eq(await quien([DOS,{...UNO,nss:''}],constancia(renglon('2',UNO,'10/12/2026'))),[['w1',true]],'ficha sin NSS: por nombre completo');
 eq(await quien([DOS,{...UNO,nss:'',nombres:'OTRO',curp:'XXXX000000XXXXXX00'}],constancia(renglon('2',UNO,'10/12/2026'))+' XXXX000000XXXXXX00'),[['w1',true]],'sin NSS ni nombre iguales: se conserva la persona hallada por CURP');
 eq(await quien([DOS,UNO],constancia(renglon('2',UNO,'10/12/2026',{nss:'9900000000',nombre:'NOMBRE DISTINTO'}))+' '+UNO.nss),[['w1',true]],'NSS incompleto en el renglón: se conserva la persona hallada en el texto');
 eq(await quien([{...DOS,nombres:'UNO',nss:''},{...UNO,nombres:'OTRO'}],constancia(renglon('2',UNO,'10/12/2026'))),[['w1',true]],'el NSS manda sobre un homónimo');
 eq(await quien([{...DOS,nombres:'UNO',nss:''},{...UNO,nombres:'OTRO',nss:'',curp:'XXXX000000XXXXXX00'}],constancia(renglon('2',UNO,'10/12/2026'))+' XXXX000000XXXXXX00'),[['w1',true]],'la CURP del texto manda sobre un homónimo');
 eq(await quien([{...DOS,nombres:'UNO'}],constancia(renglon('2',UNO,'10/12/2026'))),[[null,false]],'homónimo con otro NSS: queda por identificar, sin marcar');
 eq(await quien([DOS,TRES],constancia(renglon('2',UNO,'10/12/2026'))),[[null,false]],'persona de otro centro: queda por identificar');

 /* ---------- Varias constancias de un movimiento ---------- */
 {const p=crear([UNO,{...DOS,estatus:'BAJA',fecha_baja:'2026-12-11'}]),x=await p.leer([constancia(renglon('8',UNO,'10/12/2026')),constancia(renglon('2',DOS,'11/12/2026'))]);
  eq(x.map(y=>[y.name,y.pages]),[['archivo1_p1-1.pdf',1],['archivo1_p2-2.pdf',1]],'un PDF con dos constancias se sigue separando por trabajador');
  eq(await p.archivar(),[['w1','ALTA','2026-12-10'],['w2','BAJA','2026-12-11']],'y cada parte se archiva con su tipo y su fecha');}
 {const p=crear([UNO,DOS,TRES]),x=await p.leer(constancia(renglon('8',UNO,'10/12/2026')),constancia(renglon('8',DOS,'11/12/2026')),'Documento escaneado sin tabla '+TRES.nss);
  eq(lectura(x),[['w1',true,'REINGRESO','10/12/2026'],['w2',true,'REINGRESO','11/12/2026'],['w3',true,null,null]],'tres archivos: dos constancias y uno sin tabla');
  ok(p.el['pdf-prev'].innerHTML.includes('2 constancias IMSS con 2 movimiento(s)'),'el resumen no atribuye todo al primer lote');
  eq(await p.archivar(),[['w1','ALTA','2026-12-10'],['w2','ALTA','2026-12-11'],['w3','ALTA',HOY]],'lo que no se puede leer usa el formulario, como antes');
  ok(/2 constancias IMSS/.test(p.s.confirmado)&&/1 documento\(s\) más con el tipo y la fecha del formulario/.test(p.s.confirmado),'la confirmación distingue lo leído de lo capturado');}
 {const t=constancia(renglon('8',UNO,'10/12/2026')),p=crear([UNO,DOS]);eq((await p.leer(t,t)).map(x=>[x.sel,!!x.dup]),[[true,false],[false,true]],'el mismo archivo dos veces: duplicado');
  const q=crear([UNO,DOS]),h=(await q.leer(t))[0].hash;q.s.previos=[{hash:h,trabajador_id:'w2',created_at:'2026-12-20'}];const [x]=await q.leer(t);ok(!x.sel&&/YA ARCHIVADO/.test(x.dup),'ya archivado, aunque haya sido con otra persona: avisa');}

 /* ---------- Lo que el renglón no trae se toma del formulario, con aviso ---------- */
 {const p=crear([UNO,DOS]);p.el['pdf-sub'].value='BAJA';await p.leer(constancia(renglon('5',UNO,'10/12/2026')));ok(p.el['pdf-prev'].innerHTML.includes('No se leyó el tipo:'),'tipo no reconocido: avisa');eq(await p.archivar(),[['w1','BAJA','2026-12-10']],'tipo no reconocido: el elegido, no ALTA');}
 {const p=crear([UNO,DOS]);await p.leer(constancia(`$ 2 FICTICIA PRUEBA UNO 100.00 ${UNO.nss}`));ok(p.el['pdf-prev'].innerHTML.includes('No se leyó la fecha:'),'renglón sin fecha: avisa');eq(await p.archivar(),[['w1','BAJA',HOY]],'renglón sin fecha: tipo del acuse y fecha del formulario');}
 {const p=crear([UNO,DOS]);p.s.respuestaIA={registros:[{tipo_mov:'2',nombre:'FICTICIA PRUEBA UNO',nss:'',fecha_mov:'2026-12-10'}]};const x=await p.leer('Formato nuevo sin tabla reconocible '.repeat(8));
  eq([lectura(x),p.s.ia,p.el['pdf-prev'].innerHTML.includes('[IA]')],[[['w1',true,'BAJA','10/12/2026']],1,true],'un movimiento leído con IA: se usa y se avisa');}
 console.log('PASS acuses IMSS de uno y varios movimientos: '+n+' comprobaciones (tipo y fecha del renglón, persona, PDF combinado, duplicados y lo no leído). Datos ficticios, sin red ni escrituras.');
})().catch(e=>{console.error(e);process.exitCode=1;});
