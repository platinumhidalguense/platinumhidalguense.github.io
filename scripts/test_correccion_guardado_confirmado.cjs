/* Guardar sin repetir: respuesta perdida, reintento con otros datos, cambio de otra persona y ventana ocupada.
   Contexto de un archivo NOI: sólo avisa cuando lo que dice el archivo contradice el periodo o centro abiertos. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const lee=n=>fs.readFileSync(path.join(__dirname,'../frontend/modulos',n),'utf8');
function mundo({perder=[],fuera=[]}={}){
  const filas=new Map(),registro=[];let n=0,reloj=1;
  const tabla=()=>{const o={op:null,datos:null,filtros:[],insert(d){o.op='insert';o.datos=d;return o;},update(d){o.op='update';o.datos=d;return o;},select(){o.op||(o.op='select');return o;},eq(k,v){o.filtros.push([k,v]);return o;},maybeSingle(){o.uno=true;return o;},
    then(si,no){return Promise.resolve().then(()=>{
      const i=++n;registro.push(o.op);if(fuera.includes(i))return {data:null,error:{message:'TypeError: Failed to fetch',code:''}};
      let r;const cumple=f=>o.filtros.every(([k,v])=>f[k]===v);
      if(o.op==='insert'){if(filas.has(o.datos.id))r={data:null,error:{code:'23505',message:'duplicate key value'}};else{const f={...o.datos,updated_at:'v'+reloj++};filas.set(f.id,f);r={data:[f],error:null};}}
      else if(o.op==='update'){const m=[...filas.values()].filter(cumple);for(const f of m)Object.assign(f,o.datos,{updated_at:'v'+reloj++});r={data:m.map(f=>({...f})),error:null};}
      else {const f=[...filas.values()].find(cumple);r={data:f?{...f}:null,error:null};}
      return perder.includes(i)?{data:null,error:{message:'TypeError: Failed to fetch',code:''}}:r;
    }).then(si,no);}};return o;};
  let k=0;const c={console:{warn(){}},sb:{from:tabla},_uuid:()=>'id-'+(++k),textoError:e=>String(e?.message??e)};vm.createContext(c);vm.runInContext(lee('114-guardado-confirmado.js'),c);
  return {c,filas,registro};
}
(async()=>{
  // La respuesta se pierde después de guardar: se reconoce lo guardado y queda uno solo, también al reintentar.
  {const {c,filas}=mundo({perder:[1]}),op=c.nuevaOperacion(),r=await c.guardarNuevo('t',{monto:150.55,nota:''},op);assert.equal(r.error,undefined);assert.equal(r.repetido,true);assert.equal(filas.size,1);
   const s=await c.guardarNuevo('t',{monto:'150.550',nota:null},op);assert.equal(s.repetido,true);assert.equal(filas.size,1);}
  // Tampoco se puede releer: no se afirma nada y el reintento no duplica; si el dato se corrigió, queda el nuevo.
  {const {c,filas}=mundo({perder:[1],fuera:[2]}),op=c.nuevaOperacion(),r=await c.guardarNuevo('t',{dias:2},op,{que:'el permiso'});assert.equal(r.dudoso,true);assert.match(r.error.message,/no sabemos si el permiso quedó guardado/);
   const s=await c.guardarNuevo('t',{dias:5},op);assert.equal(s.corregido,true);assert.equal(filas.size,1);assert.equal([...filas.values()][0].dias,5);}
  // Sin conexión y sin registro: se dice que no se guardó, y el siguiente intento sí entra.
  {const {c,filas}=mundo({fuera:[1]}),op=c.nuevaOperacion(),r=await c.guardarNuevo('t',{a:1},op);assert.match(r.error.message,/^No se guardó/);assert.equal(filas.size,0);assert.equal((await c.guardarNuevo('t',{a:1},op)).error,undefined);assert.equal(filas.size,1);}
  // Entre el intento y el reintento otra persona lo corrigió: no se pisa.
  {const {c,filas}=mundo({perder:[1],fuera:[2]}),op=c.nuevaOperacion();await c.guardarNuevo('t',{a:1},op);[...filas.values()][0].a=9;const r=await c.guardarNuevo('t',{a:2},op);assert.equal(r.ajeno,true);assert.equal([...filas.values()][0].a,9);}
  // Cambios: lo propio que sí llegó no se le atribuye a otra persona; lo ajeno no se pisa.
  {const {c,filas}=mundo({perder:[1]});filas.set('x',{id:'x',a:1,b:1,updated_at:'v0'});const r=await c.guardarCambio('t','x',{a:2},'v0');assert.equal(r.repetido,true);assert.equal(r.data[0].a,2);
   assert.equal((await c.guardarCambio('t','x',{a:2},'v0')).repetido,true);const o=await c.guardarCambio('t','x',{b:7},'v0');assert.equal(o.ajeno,true);assert.match(o.error.message,/Otra persona/);assert.equal(filas.get('x').b,1);
   assert.equal((await c.guardarCambio('t','no',{b:7},'v0')).ajeno,true);}
  // Un error con respuesta del servidor se conserva tal cual y no se relee.
  {const {c,registro}=mundo();c.sb.from=()=>({insert:()=>({select:async()=>({error:{code:'23514',message:'violates check'}})})});assert.equal((await c.guardarNuevo('t',{},c.nuevaOperacion())).error.code,'23514');assert.equal(registro.length,0);
   assert.equal(c.sinRespuesta({code:'57014',message:'canceling statement due to statement timeout'}),false);assert.equal(c.sinRespuesta({message:'Failed to fetch',code:''}),true);
   assert.equal(c.textoNoGuardado({code:'42501',message:'permiso'}),'No se guardó: permiso');}
  // Mientras guarda: botón apagado, ventana marcada, segundo clic sin efecto; al terminar, también con error, se libera.
  {const {c}=mundo(),capa={dataset:{},classList:{contains:()=>true}},b={disabled:false,textContent:'Guardar',closest:()=>capa};let soltar,veces=0;const p=c.ocupado(b,()=>{veces++;return new Promise(r=>soltar=r);});
   assert.equal(b.disabled,true);assert.equal(b.textContent,'Guardando…');assert.equal(c.capaGuardando(capa),capa);await c.ocupado(b,()=>veces++);assert.equal(veces,1);soltar();await p;assert.equal(b.disabled,false);assert.equal(b.textContent,'Guardar');assert.equal(c.capaGuardando(capa),null);
   await assert.rejects(c.ocupado(b,async()=>{throw Error('x');}));assert.equal(b.disabled,false);assert.equal(c.capaGuardando(capa),null);}
  // Los cierres del usuario respetan la ventana ocupada; el código que guarda sigue cerrando.
  {const f=lee('00-configuracion-utilidades.js'),cv=f.slice(f.indexOf('async function cerrarVentana('),f.indexOf('function cerrarFondo('));assert.match(cv,/capaGuardando\(raiz\)/);assert.match(f,/guardando=capaGuardando\(raiz\);\s*if\(guardando\)\{\s*e\.preventDefault\(\);e\.stopImmediatePropagation\(\);/);
   // «← Volver» también espera mientras se guarda, y no agrega preguntas cuando no hay nada guardándose.
   assert.match(f,/if\(!cierra&&!\/\^\(←\\s\*\)\?volver\$\/i\.test\(texto\)\)return;/);assert.match(f,/const pregunta=cierra&&aviso\(raiz\);/);
   assert.doesNotMatch(f.slice(f.indexOf('function closeModal('),f.indexOf('/* CAPTURA SIN GUARDAR')),/capaGuardando/);}
  // Archivo NOI.
  {const c={};vm.createContext(c);vm.runInContext(lee('115-contexto-archivo-noi.js'),c);
   const obras=[{id:1,nombre:'SAN CRISTÓBAL'},{id:2,nombre:'JARDINES DE SAN CRISTÓBAL'},{id:3,nombre:'VILLAS DE LAS TORRES'}],bien={desde:'2026-12-21',hasta:'2026-12-27',numeros:[39,53],obraId:1,obraNombre:'SAN CRISTÓBAL'};
   const ver=(filas,nombre,e=bien)=>[...c.contradiccionesNOI(c.contextoArchivoNOI({filas,nombre,obras}),e)];
   const otra=ver([['NOMINA SEMANA 38 DEL 14/12/2026 AL 20/12/2026'],['CENTRO DE TRABAJO: JARDINES DE SAN CRISTOBAL']],'REPORTE NOI SEMANA 38 JARDINES.xlsx');assert.equal(otra.length,2);assert.match(otra[0],/14\/12\/2026 al 20\/12\/2026/);assert.match(otra[1],/JARDINES/);
   assert.deepEqual(ver([['NÓMINA DEL 21 AL 27 DE DICIEMBRE DE 2026'],['Centro','San Cristóbal']],'noi.xlsx'),[]);
   assert.deepEqual(ver([['DEL 28 DE DICIEMBRE AL 03 DE ENERO DE 2027']],'a.xls',{desde:'2026-12-28',hasta:'2027-01-03',numeros:[40,54]}),[]);
   assert.deepEqual(ver([['Nómina']],'NOI SEMANA 53.xlsx'),[]);assert.equal(ver([['Nómina']],'sem_38.xlsx').length,1);assert.deepEqual(ver([['Clave','Nombre']],'reporte.xlsx'),[]);assert.deepEqual(ver([['Salario semanal 2400.26','SEMANAL']],'x.xlsx'),[]);
   assert.equal(ver([['AGUINALDO 2025']],'AGUINALDO 2025.xlsx',{ejercicio:2026}).length,1);assert.deepEqual(ver([['AGUINALDO 2026'],['Emitido 18/12/2026']],'x.xlsx',{ejercicio:2026}),[]);
   const r=c.contextoArchivoNOI({filas:'PERIODO DEL 03/11/2025 AL 09/11/2025'});assert.equal(r.desde,'2025-11-03');assert.equal(r.hasta,'2025-11-09');assert.equal(c.contextoArchivoNOI({filas:'DEL 40/13/2025 AL 09/11/2025'}).desde,'');
   // NOI escribe el mes abreviado; el día que sigue a «SEMANA» no es el número de la semana, ni el año de una tarifa el del periodo.
   const v=c.contextoArchivoNOI({filas:[['Del 03/Nov/25 al 09/Nov/25']]});assert.deepEqual([v.desde,v.hasta],['2025-11-03','2025-11-09']);assert.equal(ver([['Del 03/Nov/25 al 09/Nov/25']],'lista.xlsx').length,1);
   assert.deepEqual(ver([['Periodo del: 21/dic./2026 al 27/dic./2026']],'lista.xlsx'),[]);
   for(const n of ['SEMANA 21 AL 27 DE DICIEMBRE','SEMANA 21 AL 27 DIC 2026','SEMANA 21 - 27 DIC','SEMANA 21-27 DIC','SEMANA 39 DEL 21 AL 27 DE DICIEMBRE','SEM 39 DIC 2026'])assert.deepEqual(ver([['Nómina']],n+'.xlsx'),[],n);
   for(const n of ['SEMANA 14 AL 20 DE DICIEMBRE 2026','SEMANA 38 - 2026','SEMANA 38 MARTES','SEMANA 38 (2)','SEM. 38 DICIEMBRE','SEM 38 MARTIN PEREZ'])assert.equal(ver([['Nómina']],n+'.xlsx').length,1,n);
   assert.deepEqual(ver([['TARIFA ISR 2025'],['Versión 2024'],['Nómina']],'noi.xlsx'),[]);assert.equal(ver([['Ejercicio 2025']],'noi.xlsx').length,1);}
  // El aviso tras un corte concuerda con lo que se guardaba.
  {const {c}=mundo(),d=q=>/no sabemos si (.*?)\. /.exec(c.avisoDudoso(q))[1];assert.deepEqual(['el préstamo','la entrega','los folios','las personas','esa semana'].map(d),['el préstamo quedó guardado','la entrega quedó guardada','los folios quedaron guardados','las personas quedaron guardadas','esa semana quedó guardada']);}
  console.log('OK guardado confirmado y contexto de archivo NOI');
})().catch(e=>{console.error(e);process.exit(1);});
