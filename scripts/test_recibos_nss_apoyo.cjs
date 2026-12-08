// Flujo documental 08/12/2026 (cliente): el NSS es identificador de apoyo. Caso real CPH221209K10_NOM_NOMINA7513_876.pdf:
// el CFDI timbrado imprime un NSS de 9 dígitos; antes el lector lo dejaba «ilegible o fuera del formato», Gemini lo
// rechazaba («Formato visual inválido en nss») y un solo campo pendiente invalidaba la lectura (neto=null ⇒ «Identidad
// por revisar»). Ahora: el lector conserva lo impreso (normaliza separadores), un NSS/CURP ilegible con RFC leído no
// bloquea, Gemini se reintenta sin el campo rechazado y la recuperación revalida o relee lo detenido. Datos ficticios.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
let n=0;const ok=(c,m)=>{assert(c,m);n++;};
// A) Lector contextual (68) con el diseño de recibo de las pruebas existentes.
const box=vm.createContext({window:{}});
for(const file of ['44-respaldo-recibos','68-lectura-contextual-recibos'])vm.runInContext(fs.readFileSync(__dirname+'/../frontend/modulos/'+file+'.js','utf8'),box);
const {PLATINUM_CAMPOS_RECIBO:campos,PLATINUM_RESPALDO_RECIBO:lector}=box.window;
const uuid='AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE';
const filas=(nss,etq='R. IM SS:')=>[[760,[[30,'EMPRESA FICTICIA DE PRUEBA']]],[745,[[30,'RFC: FIC221209AA1']]],[650,[[32,'Nombre:'],[119,'PERSONA DE PRUEBA']]],
 [629,[[32,'CURP:'],[119,'PRUP900101HHGXXX01'],[369,'No. Nóm ina:'],[446,'43']]],[607,[[32,etq],[119,nss],[369,'Días trabajados:'],[446,'0']]],
 [617,[[32,'RFC:'],[119,'PRUP900101AA1'],[369,'Periodo del:'],[446,'30/nov./2026 al 06/dic./2026']]],[576,[[92,'PERCEPCIONES'],[377,'DEDUCCIONES']]],
 [560,[[32,'P001 001 SUELDO'],[265,'2,400.26'],[311,'D001 002 ISR'],[551,'0.00']]],[432,[[32,'Total Percepciones'],[265,'2,400.26'],[311,'Total Deducciones'],[551,'0.00']]],
 [422,[[32,'Neto Pagado'],[265,'2,400.26']]],[354,[[35,'Folio Fiscal:'],[88,uuid]]]];
const leer=(nss,extra=[],sinNss=false,etq)=>{const items=[...filas(nss,etq).filter(([y])=>!(sinNss&&y===607)),...extra].flatMap(([y,p])=>p.map(([x,str])=>({str,width:str.length*4.5,transform:[9,0,0,9,x,y]})));
 return campos.leer([{pagina:1,texto:items.map(x=>x.str).join(' '),lineas:campos.lineas(items,1)}],lector);};
let d=leer('12345678901');
ok(d.datos.nss==='12345678901'&&!(d.pendientes||[]).some(p=>p.campo==='nss'),'NSS de 11 dígitos: igual que antes');
d=leer('123456789');
ok(d.datos.nss==='123456789'&&d.datos.nss_formato_invalido===true&&!(d.pendientes||[]).some(p=>p.campo==='nss'),'NSS impreso de 9 dígitos: se conserva lo leído (no «ilegible») y se marca fuera de formato');
ok(d.datos.rfc==='PRUP900101AA1'&&d.datos.curp==='PRUP900101HHGXXX01'&&d.datos.neto===2400.26,'RFC, CURP y neto se leen igual');
d=leer('12-34-56-7890-1');
ok(d.datos.nss==='12345678901'&&!d.datos.nss_formato_invalido,'NSS con guiones: se normaliza a 11 dígitos');
// Revisión independiente (A2/N7b): «SEGURIDAD SOCIAL» también rotula la deducción de cuotas IMSS.
const ded=[[550,[[311,'D002 SEGURIDAD SOCIAL'],[551,'345.67']]]],cuotas=[[540,[[311,'Cuotas de Seguridad Social'],[551,'1,234.56']]]];
d=leer('12345678901',ded);
ok(d.datos.nss==='12345678901'&&!d.errores.some(e=>/nss/i.test(e))&&!(d.pendientes||[]).some(p=>p.campo==='nss'),'NSS de 11 dígitos con deducción «SEGURIDAD SOCIAL»: se lee el NSS y la deducción no exige cotejo');
d=leer('',ded,true);
ok(d.datos.nss==null&&!d.datos.nss_formato_invalido&&!d.errores.some(e=>/nss/i.test(e)),'Sin NSS impreso: el importe de la deducción «SEGURIDAD SOCIAL 345.67» no se toma como NSS');
d=leer('',cuotas,true);
ok(d.datos.nss==null&&!d.datos.nss_formato_invalido,'«Cuotas de Seguridad Social 1,234.56» tampoco se toma como NSS');
d=leer('123456789',ded);
ok(d.datos.nss==='123456789'&&d.datos.nss_formato_invalido===true,'NSS de 9 dígitos con deducción «SEGURIDAD SOCIAL»: se conserva el NSS impreso');
// Revisión independiente ronda 2 (G1, G2, variantes de N7b).
for(const txt of ['Cuotas seguridad social (IMSS) 345.67','SEGURIDAD SOCIAL 001 345.67']){
 d=leer('12345678901',[[530,[[311,txt]]]]);
 ok(d.datos.nss==='12345678901'&&!d.errores.some(e=>/nss/i.test(e)),'NSS de 11 con deducción «'+txt+'»: sin cotejo pendiente');
}
d=leer('123456789.01');ok(d.datos.nss==='12345678901','G1: «R. IMSS: 123456789.01» con etiqueta explícita se sigue leyendo (no se descarta como importe)');
d=leer('1,234.56');ok(d.datos.nss==null&&(d.pendientes||[]).some(p=>p.campo==='nss'),'G1: un importe bajo etiqueta explícita de NSS queda pendiente de cotejo (no se ignora en silencio)');
d=leer('123456789',[],false,'No. Seguridad Social:');ok(d.datos.nss==='123456789'&&d.datos.nss_formato_invalido===true,'G2: «No. Seguridad Social:» es etiqueta explícita y conserva el NSS de 9 dígitos');
d=leer('12345678901',[],false,'No. Seguridad Social:');ok(d.datos.nss==='12345678901'&&!d.datos.nss_formato_invalido,'«No. Seguridad Social:» con 11 dígitos');
d=leer('12.34.56.7890.1',[],false,'Seguridad Social:');ok(d.datos.nss==='12345678901','NSS con puntos bajo etiqueta genérica no se confunde con un importe');
// L15 (previo): dos columnas con la etiqueta de la derecha sin «:» («R. IMSS: 12345678901 | Salario base 345.67»).
const dosCol=(celdas)=>{const items=[...filas('x').filter(([y])=>y!==607),[607,celdas]].flatMap(([y,p])=>p.map(([x,str])=>({str,width:str.length*4.5,transform:[9,0,0,9,x,y]})));
 return campos.leer([{pagina:1,texto:items.map(x=>x.str).join(' '),lineas:campos.lineas(items,1)}],lector);};
d=dosCol([[32,'R. IM SS:'],[119,'12345678901'],[369,'Salario base'],[446,'345.67']]);ok(d.datos.nss==='12345678901'&&!(d.pendientes||[]).some(p=>p.campo==='nss'),'L15: celda contigua a la etiqueta');
d=dosCol([[32,'R. IM SS: 12345678901'],[369,'Salario base'],[446,'345.67']]);ok(d.datos.nss==='12345678901','L15: etiqueta y valor en la misma celda, seguidos de otra etiqueta sin «:»');
d=dosCol([[32,'R. IM SS:'],[119,'ILEGIBLE'],[369,'Salario base'],[446,'345.67']]);ok(d.datos.nss==null&&(d.pendientes||[]).some(p=>p.campo==='nss'),'L15: un valor ilegible sigue pendiente');
// Ronda 3 (H2, H3).
d=dosCol([[32,'Seguridad Social:'],[119,'12345678901'],[369,'Salario base'],[446,'345.67']]);ok(d.datos.nss==='12345678901','H2: etiqueta genérica con NSS real e importe en la misma fila: se lee el NSS (no se descarta)');
d=dosCol([[32,'R. IM SS: 12345678901 7'],[369,'Días trabajados']]);ok(d.datos.nss==='12345678901'&&!d.datos.nss_formato_invalido,'H3: «12345678901 7» toma el bloque de 11 dígitos, no 12 dígitos');
d=dosCol([[32,'R. IM SS:'],[369,'1234567']]);ok(d.datos.nss==null&&!d.datos.nss_formato_invalido,'H3: un número de 7 dígitos en la celda vecina no se toma como NSS');
d=leer('1234.56');ok(d.datos.nss==null&&!d.datos.nss_formato_invalido,'Un importe bajo etiqueta explícita no se toma como NSS fuera de formato');
// B) Servicio (83): un NSS/CURP pendiente con RFC leído no bloquea; recuperación de históricos detenidos por NSS.
const win={},box2=vm.createContext({window:win,Uint8Array,Date,AbortController,setTimeout,clearTimeout});
for(const m of ['85-lectura-asistida','83-recibos-contexto-servicio'])vm.runInContext(fs.readFileSync(__dirname+'/../frontend/modulos/'+m+'.js','utf8'),box2);
const ctx={empresa_codigo:'PLATINUM',anio:2026,periodicidad:'SEMANAL',semana:36,desde:'2026-11-30',hasta:'2026-12-06'};
function entorno({archivos=[],pendientes=[{campo:'nss',causa:'Valor ilegible o fuera del formato'}],rfc='PRUP900101AA1',curp='PRUP900101HHGXXX01',hibrida}={}){
 const t={lecturas:[],llamadas:[],s:null};
 const dep={vigente:()=>true,cambio:e=>{t.s=e;},hash:async()=>'c'.repeat(64),espera:async()=>{},archivo:(x,name)=>({name,size:3,arrayBuffer:async()=>new Uint8Array([1,2,3]).buffer}),
  rpc:async(name,{p_accion:a,p_datos:j})=>{t.llamadas.push(a);
   if(a==='CONTEXTO')return{data:{contexto:j.contexto,archivos:JSON.parse(JSON.stringify(archivos)),cierres:[],escritura:true}};
   if(a==='INICIAR')return{data:{id:'p1',datos:j.archivo,huella:j.archivo.huella,ruta:'r/p1',estado:'RECIBIENDO',ya_subido:true}};
   if(a==='RECIBIDO')return{data:{estado:'PENDIENTE'}};
   if(a==='ABRIR'){const f=archivos.find(x=>x.id===j.archivo_id);return{data:{...f,ruta:'r/'+f.id,huella:'c'.repeat(64),ya_subido:true}};}
   if(a==='LECTURA'){t.lecturas.push(j.lectura);
    if(j.lectura.neto==null)return{data:{estado:'REVISAR',motivo:'Neto pendiente de lectura'}};
    const corto=String(j.lectura.nss||'').replace(/\D/g,'').length;
    return{data:{estado:'VALIDO',trabajador_id:'w876',trabajador:'PERSONA DE PRUEBA',...(corto&&corto!==11?{aviso_nss:'El documento trae un NSS inválido ('+corto+' dígitos)'}:{})}};}
   return{data:{}};},
  storage:{from:()=>({upload:async()=>({}),download:async()=>({data:new Uint8Array([1,2,3])})})},
  leer:async f=>{f.datos={rfc,curp:'PRUP900101HHGXXX01',neto:'2400.26',desde:'2026-11-30',hasta:'2026-12-06',uuid,concepto:'NOMINA'};
   f.lectura={datos:{rfc,curp,neto:2400.26,recibos:1,percepciones:2400.26,deducciones:0},errores:[],pendientes:JSON.parse(JSON.stringify(pendientes)),...(hibrida?{evidencia_hibrida:hibrida}:{})};},
  verificar:async()=>({}),incorporar:()=>{}};
 t.svc=win.PLATINUM_RECIBOS_CONTEXTO.crear(dep);return t;}
const pdf={name:'CPH221209K10_NOM_NOMINA7513_876.pdf',size:3,arrayBuffer:async()=>new Uint8Array([1,2,3]).buffer};
(async()=>{
 let t=entorno();await t.svc.abrir('o',ctx);await t.svc.subir([pdf]);let f=t.s.archivos[0];
 ok(f.estado==='VALIDO'&&f.trabajador_id==='w876','NSS ilegible con RFC leído: la lectura no se invalida y queda lista con identidad');
 ok(t.lecturas[0].neto==='2400.26'&&!t.lecturas[0].errores&&/NSS ilegible.*por RFC y CURP\.$/.test(t.lecturas[0].avisos_lectura?.[0]||''),'Se envía el neto y un aviso (no un error) del NSS');
 ok(/NSS ilegible/.test(f.datos?.avisos_lectura?.[0]||''),'El aviso de lectura se ve en la fila recién leída (sin reabrir el periodo)');
 // Revisión independiente (A1): un RFC que sólo propuso la lectura visual u OCR no basta para dejar pasar CURP y NSS ilegibles.
 const ambos=[{campo:'curp',causa:'Valor ilegible o fuera del formato'},{campo:'nss',causa:'Valor ilegible o fuera del formato'}];
 for(const metodo of ['VISION','OCR_PROPUESTA']){
  t=entorno({pendientes:ambos,curp:null,hibrida:[{campo:'rfc',metodo,valor_normalizado:'PRUP900101AA1'}]});await t.svc.abrir('o',ctx);await t.svc.subir([pdf]);
  ok(t.lecturas[0].neto==null&&t.lecturas[0].errores.some(e=>/^curp:/.test(e))&&t.lecturas[0].errores.some(e=>/^nss:/.test(e))&&t.s.archivos[0].estado!=='VALIDO','RFC propuesto por '+metodo+' con CURP y NSS ilegibles: sigue bloqueado, sin identidad');
 }
 t=entorno({pendientes:ambos,curp:null,hibrida:[{campo:'rfc',metodo:'TRANSCRIPCION_CONFIRMADA',valor_normalizado:'PRUP900101AA1'}]});await t.svc.abrir('o',ctx);await t.svc.subir([pdf]);
 ok(t.lecturas[0].neto==='2400.26'&&/por RFC\.$/.test(t.lecturas[0].avisos_lectura?.[0]||''),'RFC transcrito y confirmado por una persona: no bloquea y el aviso dice que se cotejó sólo por RFC');
 t=entorno({pendientes:ambos,curp:null});await t.svc.abrir('o',ctx);await t.svc.subir([pdf]);
 ok(t.lecturas[0].avisos_lectura?.length===2&&t.lecturas[0].avisos_lectura.every(x=>/por RFC\.$/.test(x)),'RFC de la capa de texto con CURP y NSS ilegibles: avisos exactos («por RFC», no «y CURP»)');
 // Ronda 2 (N11, previo): RFC visual sin CURP ni NSS en el documento (sin pendientes) ⇒ no basta para identificar.
 t=entorno({pendientes:[],curp:null,hibrida:[{campo:'rfc',metodo:'VISION',resultado:'PENDIENTE_COTEJO'}]});await t.svc.abrir('o',ctx);await t.svc.subir([pdf]);
 ok(t.lecturas[0].neto==null&&t.lecturas[0].errores.some(e=>/^rfc: propuesto sólo por la lectura visual/.test(e)),'N11: RFC sólo visual, sin CURP ni NSS ⇒ bloqueado');
 t=entorno({pendientes:[],hibrida:[{campo:'rfc',metodo:'VISION',resultado:'PENDIENTE_COTEJO'}]});await t.svc.abrir('o',ctx);await t.svc.subir([pdf]);
 ok(t.lecturas[0].neto==='2400.26'&&!t.lecturas[0].errores,'RFC visual respaldado por la CURP (que el servidor coteja) ⇒ no se bloquea');
 t=entorno({pendientes:ambos,curp:null,hibrida:[{campo:'rfc',metodo:'VISION',confirmado:true,resultado:'CONFIRMADO_POR_USUARIO'}]});await t.svc.abrir('o',ctx);await t.svc.subir([pdf]);
 ok(t.lecturas[0].neto==='2400.26'&&/por RFC\.$/.test(t.lecturas[0].avisos_lectura?.[0]||''),'RFC de Gemini confirmado por una persona cuenta como leído');
 t=entorno({rfc:''});await t.svc.abrir('o',ctx);await t.svc.subir([pdf]);
 ok(t.lecturas[0].neto==null&&/nss:/.test(t.lecturas[0].errores?.[0]||''),'Sin RFC leído, el NSS pendiente sigue bloqueando (no se identifica sólo por apoyo)');
 t=entorno({pendientes:[{campo:'neto',causa:'Campo no localizado'}]});await t.svc.abrir('o',ctx);await t.svc.subir([pdf]);
 ok(t.lecturas[0].neto==null&&/neto:/.test(t.lecturas[0].errores?.[0]||''),'Un campo esencial (neto) pendiente sigue bloqueando');
 // Históricos de producción (07/12): PDF detenido sólo por el NSS y XML marcado contradictorio por NSS de 9 dígitos.
 const pdfH={id:'h1',formato:'PDF',estado:'CONFLICTO',documento_id:null,contexto:ctx,datos:{nombre:'CPH221209K10_NOM_NOMINA7513_876.pdf',rfc:'PRUP900101AA1',nss:null,errores:['nss: Valor ilegible o fuera del formato'],resultado:{estado:'REVISAR',motivo:'Neto pendiente de lectura'}}};
 const xmlH={id:'h2',formato:'XML',estado:'CONFLICTO',documento_id:null,contexto:ctx,datos:{nombre:'CPH221209K10_NOM_NOMINA7513_876.XML',rfc:'PRUP900101AA1',curp:'PRUP900101HHGXXX01',nss:'123456789',neto:'2400.26',desde:'2026-11-30',hasta:'2026-12-06',uuid,concepto:'NOMINA',formato:'XML',resultado:{estado:'REVISAR',motivo:'Identificadores contradictorios; revisar el original'}}};
 t=entorno({archivos:[pdfH,xmlH]});await t.svc.abrir('o',ctx);
 ok(t.svc.pendientesRecuperacion()===2,'La recuperación detecta el PDF detenido por NSS y el XML contradictorio por NSS incompleto');
 const r=await t.svc.recuperar();const [a,b]=t.s.archivos;
 ok(r.releidos===1&&r.revalidados===1&&r.pendientes.length===0,'PDF releído y XML revalidado automáticamente');
 ok(a.estado==='VALIDO'&&a.trabajador_id==='w876'&&b.datos.resultado.estado==='VALIDO'&&/9 dígitos/.test(b.datos.resultado.aviso_nss||''),'Ambos quedan con identidad; el XML conserva el aviso del NSS inválido para corregir en NOI');
 ok(!t.llamadas.includes('INICIAR'),'Sin volver a subir originales');
 // C) Gemini (99): un campo rechazado por formato no descarta los demás; se reintenta sin él.
 const box3=vm.createContext({window:{},Uint8Array,Date,setTimeout,clearTimeout,btoa:s=>Buffer.from(s,'binary').toString('base64')});
 for(const m of ['44-respaldo-recibos','68-lectura-contextual-recibos','99-recibos-lectura-hibrida'])vm.runInContext(fs.readFileSync(__dirname+'/../frontend/modulos/'+m+'.js','utf8'),box3);
 const H=box3.window.PLATINUM_LECTURA_HIBRIDA,pedidos=[];
 const fx={id:'v1',formato:'PDF',huella:'d'.repeat(64),file:{},lectura:{datos:{rfc:'PRUP900101AA1',rfc_emisor:'FIC221209AA1',cfdi_uuid:uuid,periodo_inicio:'2026-11-30',periodo_fin:'2026-12-06',neto:2400.26,recibos:1},errores:[],pendientes:[{campo:'nss',causa:'x',region:{pagina:1,x:1,y:1,ancho:5,alto:5}},{campo:'curp',causa:'x',region:{pagina:1,x:1,y:1,ancho:5,alto:5}}]}};
 await H.recuperar(fx,{archivos:[],vigente:()=>true,progreso:()=>{},renderizar:async()=>({blob:{},bytes:new Uint8Array([1]),huella:'e'.repeat(64),region:{x:0,y:0,ancho:5,alto:5},ancho_pagina:10,alto_pagina:10,escala:1}),
  ocr:async()=>{throw Error('sin OCR en la prueba');},
  vision:async body=>{pedidos.push(body.campos.slice());return body.campos.includes('nss')?{error:{context:{status:422}},data:{ok:false,error:'Formato visual inválido en nss'}}:{data:{ok:true,id:'rg',propuesta:{datos:{curp:'PRUP900101HHGXXX01'},evidencia:[{campo:'curp',literal:'PRUP900101HHGXXX01',valor_normalizado:'PRUP900101HHGXXX01',evidencia:'CURP: PRUP900101HHGXXX01'}]}}};}}).catch(()=>{});
 ok(pedidos.length===2&&pedidos[0].join()==='curp,nss'&&pedidos[1].join()==='curp','Gemini: tras rechazar nss por formato se pide de nuevo sólo curp');
 ok((fx.lectura.avisos_hibridos||[]).some(x=>/nss fuera de formato/.test(x)),'Queda el aviso del campo rechazado');
 // Ronda 3 (H1): confirmar o transcribir el mismo RFC que propuso la visión deja constancia de la confirmación.
 const lec=()=>({datos:{rfc:'PRUP900101AA1',neto:1,recibos:1},errores:[],pendientes:[],evidencia_hibrida:[{campo:'rfc',metodo:'VISION',resultado:'PENDIENTE_COTEJO',valor_normalizado:'PRUP900101AA1'}]});
 for(const metodo of ['VISION','TRANSCRIPCION_CONFIRMADA']){
  const l=lec();const r=H.aplicarVisual(l,{datos:{rfc:'PRUP900101AA1'}},{metodo,confirmado:true,resultado:'CONFIRMADO_POR_USUARIO'},box3.window.PLATINUM_RESPALDO_RECIBO);
  const e=l.evidencia_hibrida.filter(x=>x.campo==='rfc').at(-1);
  ok(!r.conflicto&&e.confirmado===true&&e.resultado==='CONFIRMADO_POR_USUARIO'&&e.metodo===metodo&&l.datos.rfc==='PRUP900101AA1','H1: confirmar el mismo RFC ('+metodo+') registra la confirmación');
 }
 const l2=lec();H.aplicarVisual(l2,{datos:{rfc:'PRUP900101AA1'}},{metodo:'VISION',resultado:'PENDIENTE_COTEJO'},box3.window.PLATINUM_RESPALDO_RECIBO);
 ok(l2.evidencia_hibrida.length===1,'Sin confirmación humana, repetir la propuesta visual no agrega evidencia confirmada');
 console.log(`PASS NSS de apoyo (cliente): ${n} comprobaciones (lector 68, servicio 83, recuperación de históricos, Gemini por campo).`);
})().catch(e=>{console.error('FAIL NSS de apoyo:',e.message);process.exit(1);});
