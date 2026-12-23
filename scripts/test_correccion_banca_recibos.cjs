// Recibos: un PDF con varios recibos dice qué trae; una hoja grande baja su escala en vez de fallar; el recibo archivado se lee
// también por posición; un dato dañado no se ofrece para confirmar; marcar una casilla no redibuja la tabla. Datos ficticios.
'use strict';const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');const {parseHTML}=require('linkedom');
const lee=n=>fs.readFileSync(path.join(__dirname,'../frontend/modulos',n),'utf8');
(async()=>{let n=0;
 // 1 · Hoja oficio o escaneo pesado.
 {const lienzos=[];let peso=()=>1000;const hoja={w:612,h:1008};
  const c={console,Uint8Array,Error,Math,Number,Object,Promise,AbortController,setTimeout,clearTimeout,Date,URL,window:{},sha256Hex:async()=>'h',
   document:{createElement:()=>{const k={getContext:()=>({getImageData:(x,y,w,h)=>({data:new Uint8Array(4)}),putImageData(){k.gris=true;}}),toBlob(f){lienzos.push({w:k.width,h:k.height,gris:!!k.gris});f({size:peso(k),arrayBuffer:async()=>new ArrayBuffer(1)});}};return k;}},
   pdfjsLib:{getDocument:()=>({promise:Promise.resolve({numPages:1,destroy:async()=>{},getPage:async()=>({getViewport:({scale})=>({width:hoja.w*scale,height:hoja.h*scale}),render:()=>({promise:Promise.resolve()})})})})}};
  c.globalThis=c;vm.createContext(c);vm.runInContext(lee('99-recibos-lectura-hibrida.js'),c);const api=(c.window.PLATINUM_LECTURA_HIBRIDA||c.PLATINUM_LECTURA_HIBRIDA),f={arrayBuffer:async()=>new ArrayBuffer(1)};
  let r=await api.renderizar(f);assert(r.region.ancho*r.region.alto<=5000000&&r.escala>2.5,'La hoja oficio cabe con buena nitidez');
  hoja.w=842;hoja.h=1191;r=await api.renderizar(f);assert(r.region.ancho*r.region.alto<=5000000);
  hoja.w=612;hoja.h=792;r=await api.renderizar(f);assert.equal(r.escala,3,'La hoja carta no cambia');
  lienzos.length=0;peso=k=>k.gris?1500000:3000000;r=await api.renderizar(f);assert.equal(r.escala,3);assert.deepEqual(lienzos.map(x=>x.gris),[false,true],'Primero se aligera en grises con la misma nitidez');
  peso=()=>3000000;await assert.rejects(()=>api.renderizar(f),/blanco y negro o sube el XML/);
  await assert.rejects(()=>api.renderizar(f,1,{x:0,y:0,ancho:9000,alto:9000}),/inválida/,'Los límites siguen vigentes');n++;}
 // 2 · Texto dañado no se ofrece para confirmar.
 {const c={window:{},console};c.globalThis=c;vm.createContext(c);vm.runInContext(lee('68-lectura-contextual-recibos.js'),c);const L=c.window.PLATINUM_CAMPOS_RECIBO||c.PLATINUM_CAMPOS_RECIBO,lector={rfcValido:x=>/^[A-Z&Ñ]{3,4}\d{6}[A-Z0-9]{3}$/.test(x),nssValido:x=>/^\d{11}$/.test(x),importe:x=>/^\d+(\.\d\d)$/.test(x)?Number(x):null};
  assert.equal(L.utilizable(null,lector),false);assert.equal(L.utilizable({campo:'rfc',valor:'AAAA9O0101AAA',texto:'AAAA9O0101AAA'},lector),false,'RFC con letra en la fecha');n++;}
 // 3 · Recibo archivado: si el texto corrido no alcanza se lee por posición, con las mismas comprobaciones.
 {const s=lee('38-adaptadores-arranque.js'),i=s.indexOf('async function leerReciboArchivado('),j=s.indexOf('\n}\n',i)+2;assert(i>0);const lectura={errores:['SIN_NETO'],datos:{rfc:'X'},neto:null},datos={recibos:1,neto:2000,periodo_inicio:'2026-12-14',periodo_fin:'2026-12-20',identificadores:['X'],percepciones:2500,deducciones:500};let posicion={errores:[],pendientes:[],datos};
  const c={console,Uint8Array,Number,Error,window:{PLATINUM_RESPALDO_RECIBO:{parsear:()=>({...lectura})},PLATINUM_CAMPOS_RECIBO:{paginasPDF:async()=>[],leer:()=>posicion}},pdfBytesToText:async()=>'',sha256Hex:async()=>'h',pdfjsLib:{getDocument:()=>({promise:Promise.resolve({destroy:async()=>{}})})}};
  c.globalThis=c;vm.createContext(c);vm.runInContext(s.slice(i,j)+';window.leer=leerReciboArchivado;',c);const doc={hash:'h',archivo:'a'},b=new Uint8Array([1]);
  const intenta=async()=>{try{return {ok:await c.window.leer(doc,b)};}catch(e){return {error:e.message};}};
  const bueno=await intenta();assert(bueno.ok,'Se lee por posición: '+bueno.error);posicion={errores:[],pendientes:[{campo:'neto'}],datos};assert.match((await intenta()).error,/SIN_NETO/,'Con datos pendientes no se da por bueno');
  posicion={errores:[],pendientes:[],datos:{...datos,recibos:2}};assert.match((await intenta()).error,/SIN_NETO/);posicion={errores:[],pendientes:[],datos:{...datos,percepciones:null}};assert.match((await intenta()).error,/percepciones/,'Las comprobaciones posteriores siguen');n++;}
 // 4 · Varios recibos en un PDF.
 {const s=lee('83-recibos-contexto-servicio.js'),i=s.indexOf('const textoCombinado='),j=s.indexOf('\n',i);const c={Number};vm.createContext(c);vm.runInContext(s.slice(i,j).replace('const textoCombinado','globalThis.t'),c);
  const t=c.t([{pagina:1,datos:{rfc:'AAAA900101AAA',neto:2000}},{pagina:2,datos:{neto:1500.5}}]);assert.match(t,/trae 2 recibos \(página 1: AAAA900101AAA, \$2,000\.00; página 2: sin RFC, \$1,500\.50\)/);assert.match(t,/Guarda cada recibo en su propio archivo/);
  assert.doesNotMatch(s,/errores\.push\('PDF_COMBINADO'\)/);n++;}
 // 5 · Casillas del lote: cambian los contadores, no la tabla.
 {const {document,window}=parseHTML('<div id="modals"></div>'),$=id=>document.getElementById(id);let estado;const o={id:'o',empresa_codigo:'PLATINUM',nombre:'CENTRO'},volver=[];
  const arch=['a','b'].map(id=>({id,ruta:'r',estado:'VALIDO',datos:{nombre:id+'.xml',neto:'10.00',desde:'2026-12-14',hasta:'2026-12-20'},trabajador:'PERSONA'}));
  window.PLATINUM_RECIBOS_CONTEXTO={crear:dep=>({ocupado:()=>false,cerrar(){},estado:()=>estado,resumen:x=>({listos:arch.map(f=>f.id).filter(i=>!x.includes(i)),cfdi:2,omitidos:x.length,registrados:0,excluidos:new Proxy({},{get:()=>[],ownKeys:()=>[]})}),abrir:async(obra,c)=>{estado={obra_id:obra,contexto:{...c,desde:'2026-12-14',hasta:'2026-12-20'},archivos:arch,cierres:[],escritura:true};dep.cambio(estado,false);}})};
  window.PLATINUM_ARCHIVO_RECIBOS={leerArchivo(){}};
  const c={window,document,$,USER:{id:'u'},OBRA:o,OBRAS:[o],EMPRESAS:{},empresaDeObra:x=>x.empresa_codigo,modal:h=>{$('modals').innerHTML=h;},closeModal(){$('modals').innerHTML='';},semObra:()=>38,sha256Hex(){},sb:{rpc:async()=>({})},Date,File:class{},toast(m){volver.push(m);},confirm:()=>true,esc:x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')};
  vm.createContext(Object.assign(c,require('./soporte_semana_operativa.cjs')));let html=lee('84-recibos-contexto-interfaz.js');vm.runInContext(html,c);
  await window.PLATINUM_ARCHIVO_LIBRE.abrir({semana:38,anio:2026});const host=$('modals').firstElementChild,q=x=>host.querySelector(x),tabla=q('[data-rl-lista] table');assert(tabla&&q('[data-rl-incluir="a"]'));
  assert.match(q('[data-rl="lote"]').textContent,/\(2\)/);const casilla=q('[data-rl-incluir="a"]');casilla.checked=false;await host.onchange({target:casilla});
  assert.match(q('[data-rl="lote"]').textContent,/\(1\)/);assert.equal(q('[data-rl-lista] table'),tabla,'La tabla es la misma: no perdió su lugar');assert(q('[data-rl="verificacion"]'),'Desde aquí se llega a verificar pendientes');n++;}
 console.log(`PASS ${n} contratos de lectura y registro de recibos.`);
})().catch(e=>{console.error(e);process.exitCode=1;});
