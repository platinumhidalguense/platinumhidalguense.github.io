/* Reporte de NOI que no corresponde o que no se lee completo: se avisa en rojo si dice ser de otro periodo o centro, se pide
   confirmación expresa, la advertencia queda en lo guardado y los renglones que no se pudieron leer se listan. Código real de 35 y 117. */
'use strict';
const assert=require('node:assert/strict'),XLSX=require('xlsx-js-style'),{modulo,pagina}=require('./soporte_interfaz.cjs');
const plano=x=>JSON.parse(JSON.stringify(x)),ENC=['Clave','Nombre del trabajador','RFC','NSS','Neto pagado'];
const W=[[1,'PRUEBA UNO','PRUU900101AB1',1000],[2,'PRUEBA DOS','PRUD900101AB2',2000.5]].map(([n,nombre,rfc,m])=>({id:'w'+n,obra_id:'o',no_trab:n,nombre,rfc,nss:'',m}));
const personas=W.map(w=>[w.no_trab,w.nombre,w.rfc,'',w.m]);
function caja({cierre={},responde=true}={}){
 const c=pagina('<div id="noi-preview"></div>',{XLSX,OBRA:{id:'o',nombre:'OBRA NORTE'},OBRAS:[{id:'o',nombre:'OBRA NORTE'},{id:'x',nombre:'OBRA SUR'}],WORKERS:W,USER:{email:'prueba@ficticio.test'},IA_BANNER:'',avisos:[],guardados:0,
  esc:x=>String(x??'').replace(/</g,'&lt;'),money:x=>Number(x).toFixed(2),redondearCentavos:x=>Math.round(Number(x)*100)/100,finTransDe:()=>false,textoError:e=>e.message,proyCargarHistoricos:async()=>[],proyFiniquitosSemana:()=>[],
  sb:{rpc:async()=>({data:[],error:null})},crypto:require('node:crypto').webcrypto,TextEncoder,fullName:w=>w.nombre});
 c.$=id=>c.document.getElementById(id);c.toast=(m,t)=>c.avisos.push([m,t]);c.usar(modulo('117'),modulo('35'));c.ctrlSha=async()=>'a'.repeat(64);c.respuesta=responde;
 c._CTRL_CIERRE={id:'c',semana:39,periodo:'SEMANAL',estado:'BORRADOR',snapshot:{desde:'2026-12-21',hasta:'2026-12-27',items:W.map(w=>({trabajador_id:w.id,numero:w.no_trab,nombre:w.nombre,monto:w.m,tipo:'NOMINA'}))},...cierre};
 c.PLATINUM_CONCILIADOR={guardarNOI:async()=>{c.guardados++;}};return c;
}
const libro=(nombre,filas)=>{const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(filas),'NOMINA');const b=XLSX.write(wb,{type:'array',bookType:'xlsx'});return {name:nombre,arrayBuffer:async()=>b};};
const leer=async(c,f)=>{await c.ctrlLeerArchivoNOI({files:[f]});return c._CTRLNOI;};
(async()=>{
 // 1. Renglones que no se leen: mismo arreglo de siempre con la propiedad extra; totales, encabezados repetidos y títulos no se listan.
 {const c=caja(),m=[ENC,...personas,['E-777','CLAVE CON LETRA','','',500],[8,'NETO ESCRITO','','','1,200 MXN'],[9,'SIN NETO','','',''],ENC,['DEPARTAMENTO 5','','','',''],['','','','',''],['TOTAL','','','',3000.5],['','','','',3000.5]],
   filas=c.ctrlExtraerFilasNOI(m,c.ctrlDetectarLayoutNOI(m),'NOMINA');
  assert(Array.isArray(filas));assert.deepEqual(plano(filas.map(x=>x.no)),[1,2]);
  assert.deepEqual(plano(filas.descartadas),[{hoja:'NOMINA',fila:4,texto:'CLAVE CON LETRA · clave E-777 · $500.00'},{hoja:'NOMINA',fila:5,texto:'NETO ESCRITO · clave 8 · neto «1,200 MXN»'},{hoja:'NOMINA',fila:6,texto:'SIN NETO · clave 9 · sin neto'}]);
  const st=await leer(c,libro('REPORTE.xlsx',m)),h=c.$('noi-preview').innerHTML;assert.equal(st.rows.length,2);assert.match(h,/data-noi-descartadas/);assert.match(h,/3 renglones del archivo no se pudieron leer/);assert.match(h,/clave E-777/);assert(!/data-noi-contexto/.test(h));}
 // 2. Un archivo sin encabezado no se acusa de nada, y se guarda sin preguntar.
 {const c=caja();await leer(c,libro('REPORTE.xlsx',[ENC,...personas]));assert(!/data-noi-(contexto|descartadas)/.test(c.$('noi-preview').innerHTML));await c.ctrlGuardarNOI();assert.equal(c.preguntas.length,0);assert.equal(c.guardados,1);}
 // 3. Otro periodo y otro centro: rojo, confirmación expresa y advertencia en cada renglón que se guarda.
 const ajeno=libro('NOI SEMANA 38.xlsx',[['NOMINA DEL 14/12/2026 AL 20/12/2026'],['CENTRO: OBRA SUR'],ENC,...personas]);
 for(const responde of [false,true]){const c=caja({responde}),st=await leer(c,ajeno),h=c.$('noi-preview').innerHTML;
  assert.match(h,/role="alert" data-noi-contexto/);assert.match(h,/del 14\/12\/2026 al 20\/12\/2026/);assert.match(h,/OBRA SUR/);assert(st.rows.every(r=>r.detalle.aviso_archivo.length===2));
  await c.ctrlGuardarNOI();assert.equal(c.preguntas.length,1);assert.match(c.preguntas[0],/ATENCIÓN[\s\S]*¿Guardarlo de todos modos/);assert.equal(c.guardados,responde?1:0);}
 // 4. El correcto no avisa aunque traiga encabezado, tampoco si usa el número de semana del año.
 for(const n of ['39','52']){const c=caja();await leer(c,libro('NOI SEMANA '+n+'.xlsx',[['NOMINA DEL 21/12/2026 AL 27/12/2026'],['CENTRO: OBRA NORTE'],ENC,...personas]));assert.deepEqual(plano(c._CTRLNOI.contradicciones),[],'semana '+n);}
 // 5. Quincena guardada con número de semana: se compara con las fechas de su quincena.
 {const c=caja({cierre:{semana:40,periodo:'QUINCENAL',snapshot:{desde:'2026-12-28',hasta:'2027-01-03',items:[]}}});c.PLATINUM_PERIODOS={resolver:()=>({desde:'2026-12-16',hasta:'2026-12-31',semana:24,numero_noi:24})};
  const p=c.ctrlPeriodoEsperadoNOI(c._CTRL_CIERRE);assert.deepEqual([p.desde,p.hasta],['2026-12-16','2026-12-31']);assert(p.numeros.includes(24)&&p.numeros.includes(40));}
 // 6. Quien autoriza ve la advertencia del reporte guardado, sólo de ése.
 {const c=caja(),arch=[{etapa:1,sha256:'x',propuesta:{aviso_archivo:['el archivo dice otra semana']}},{etapa:1,sha256:'y',propuesta:{}}];
  assert.match(c.ctrlNotaArchivoNOI(arch,{archivo_noi_sha256:'x'}),/parece de otro periodo o de otro centro[\s\S]*el archivo dice otra semana[\s\S]*antes de autorizar/);assert.equal(c.ctrlNotaArchivoNOI(arch,{archivo_noi_sha256:'y'}),'');assert.equal(c.ctrlNotaArchivoNOI(arch,{archivo_noi_sha256:null}),'');
  assert(/ctrlNotaArchivoNOI\(u\.estado\.archivos,c\)/.test(modulo('60'))&&/aviso_archivo:lectura\.contradicciones/.test(modulo('60')),'el conciliador la guarda y la muestra');}
 // 7. El aviso nombra el periodo con el número NOI que se ve en pantalla, no con la clave interna, y ambos números sirven.
 {const c=caja({cierre:{semana:24,periodo:'TODOS',snapshot:{desde:'2027-01-04',hasta:'2027-01-10',items:[]}}});c.PLATINUM_PERIODOS={resolver:()=>({desde:'2027-01-04',hasta:'2027-01-10',semana:24,numero_noi:55})};
  const p=c.ctrlPeriodoEsperadoNOI(c._CTRL_CIERRE),dice=n=>plano(c.contradiccionesNOI(c.contextoArchivoNOI({nombre:'NOI SEMANA '+n+'.xlsx'}),p));
  assert.deepEqual(dice(54),['el archivo dice semana 54, y aquí se trabaja la 55']);assert.deepEqual([dice(55),dice(24)],[[],[]]);
  c._CTRL_CIERRE={...c._CTRL_CIERRE,semana:2701,periodo:'QUINCENAL'};c.PLATINUM_PERIODOS={resolver:()=>({desde:'2027-01-01',hasta:'2027-01-15',semana:2701,numero_noi:1})};assert.equal(c.ctrlPeriodoEsperadoNOI(c._CTRL_CIERRE).numeros[0],1);}
 // 8. Costo real de obra: mientras se guarda el botón sigue apagado (un segundo clic no lo repite) y, tras dos cortes seguidos
 //    con importes distintos, lo que sí quedó de uno propio no se toma por el guardado de otra persona.
 {const c=caja();c.document.body.insertAdjacentHTML('beforeend','<div class="overlay"><input id="co-sem" value="39"><span id="co-aviso"></span>'+['pn','pp','pf','pc','po','rc','ro','obs'].map(k=>`<input id="co-${k}" value="1">`).join('')+'<button id="co-guardar">Guardar</button></div>');
  let guardado=null,modo='',envios=0,soltar;c.ctrlAuditar=async()=>{};c.markWrite=()=>{};c.exigeEdicion=()=>true;c.puedeEditarTrabajador=()=>true;c.openCtrlCostos=()=>{c.abierta=true;};
  c.sb={from:()=>{let v=null;const q={select:()=>q,eq:()=>q,upsert:x=>{v=x;return q;},maybeSingle:async()=>({data:guardado,error:null}),single:async()=>{envios++;if(modo==='lento')await new Promise(r=>soltar=r);
   if(modo==='sin llegar')return {data:null,error:{message:'TypeError: Failed to fetch'}};guardado={...v,id:'z',updated_at:'v'+envios};return modo==='perdida'?{data:null,error:{message:'TypeError: Failed to fetch'}}:{data:{id:'z'},error:null};}};return q;}};
  c.correr("var _CTRLCOST={obra:'o',sem:39,b:null}");const b=c.$('co-guardar'),pulsa=()=>c.ocupado(b,()=>c.ctrlGuardarCosto());
  modo='lento';const primero=pulsa();await new Promise(r=>setTimeout(r,5));assert.equal(b.disabled,true,'sigue apagado mientras guarda');soltar();await primero;assert.equal(envios,1);assert.equal(b.disabled,false);
  c.correr("_CTRLCOST={obra:'o',sem:39,b:{updated_at:'v1'}}");c.$('co-pn').value='110';modo='perdida';await pulsa();c.$('co-pn').value='120';modo='sin llegar';await pulsa();assert.equal(Number(guardado.presupuesto_nomina),110);
  modo='';c.avisos.length=0;await pulsa();assert.equal(Number(guardado.presupuesto_nomina),120);assert(!c.avisos.some(a=>/Otra persona/.test(a[0])));
  c.correr("_CTRLCOST={obra:'o',sem:39,b:{updated_at:guardadoAntes}}".replace('guardadoAntes',JSON.stringify(guardado.updated_at)));guardado={...guardado,presupuesto_nomina:5,updated_at:'ajeno'};const antes=envios;await pulsa();assert.equal(envios,antes,'lo de otra persona no se reemplaza');assert(/Otra persona guardó/.test(c.avisos.at(-1)[0]));}
 // 9. El encabezado del programa no es el periodo, y «SEMANA: 38» o «DEL 1° AL 15» sí lo dicen.
 {const c=caja(),lee=f=>plano(c.contextoArchivoNOI({filas:f}));assert.deepEqual(lee([['ASPEL-NOI 11.0 2025 (c)']]).anios,[]);assert.deepEqual(lee([['Aspel NOI (C) 2025 Todos los derechos']]).anios,[]);assert.deepEqual(lee([['EJERCICIO 2025']]).anios,[2025]);
  assert.deepEqual(lee([['SEMANA: 38']]).semanas,[38]);const q=lee([['NOMINA DEL 1° AL 15 DE ENERO DE 2027']]);assert.deepEqual([q.desde,q.hasta],['2027-01-01','2027-01-15']);}
 console.log('OK archivo NOI: renglones sin leer, otro periodo o centro, confirmación y advertencia guardada; costo real sin duplicar');
})().catch(e=>{console.error(e);process.exit(1);});
