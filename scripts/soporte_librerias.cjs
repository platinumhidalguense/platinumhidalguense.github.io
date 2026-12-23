// Las pruebas de navegador sustituyen supabase-js por un doble (y sirven xlsx, jszip y pdf-lib de node_modules). La plantilla
// publicada las trae de assets/vendor con sello de integridad: aquí se retira el sello SÓLO de la página de prueba y se
// reconoce la petición local, para que el doble siga ocupando su lugar.
'use strict';
const LOCAL=/\/assets\/vendor\//;
const sinSello=html=>html.replace(/(<script[^>]*\ssrc="assets\/vendor\/[^"]+")\s+integrity="[^"]+"/g,'$1');
// pdfjs-3.11.174/… → «pdf.js», la clave que usan los soportes.
const clave=url=>String(url).replace('/pdfjs-','/pdf.js-');
// Chromium de Playwright para las pruebas visuales; sin él la prueba se declara omitida (verificar_integracion la cuenta aparte).
function chromiumOmitible(nombre){
 const omitir=motivo=>{console.log('ALCANCE PÚBLICO '+nombre+': '+motivo+'; se omite.');process.exit(0);};
 let chromium;for(const p of [__dirname,'/opt/node-tools/node_modules',process.cwd()])try{chromium??=require(require.resolve('playwright',{paths:[p]})).chromium;}catch{}
 if(!chromium)omitir('falta Playwright');
 return {launch:async o=>{try{return await chromium.launch(o);}catch(e){if(/Executable doesn't exist|playwright install/i.test(e.message))omitir('falta el navegador Chromium');throw e;}}};
}
// Página publicada (index.html) en 127.0.0.1: el paquete lleva sello de integridad y no carga desde file://. Lo externo se aborta.
let local=null;
async function abrirIndex(page){
 local??=await require('./soporte_rendimiento.cjs').servidorEstatico({empaquetado:true});
 await page.route(u=>!String(u).startsWith(local.base+'/'),r=>r.abort());
 await page.goto(local.base+'/index.html',{waitUntil:'load'});
}
function cerrarLocal(){local?.s.closeAllConnections?.();local?.s.close();local=null;}
module.exports={LOCAL,sinSello,clave,chromiumOmitible,abrirIndex,cerrarLocal};
