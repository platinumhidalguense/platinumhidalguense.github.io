// Genera supabase/functions/drive-lectura/lectores.generado.js a partir de los lectores existentes del navegador
// (módulo 44: CFDI/recibo; módulo 68: regiones con coordenadas). Así la función de Drive usa exactamente las mismas
// reglas que PLATINUM, sin una copia que pueda quedar desfasada.  Uso: node construir_drive_lectura.cjs [--comprobar]
const fs=require('node:fs'),path=require('node:path');
const raiz=path.join(__dirname,'..'),destino=path.join(raiz,'supabase/functions/drive-lectura/lectores.generado.js');
const fuentes=['frontend/modulos/44-respaldo-recibos.js','frontend/modulos/68-lectura-contextual-recibos.js'];
function generar(){
 return ['// GENERADO por scripts/construir_drive_lectura.cjs a partir de '+fuentes.join(' y ')+'. No editar a mano.',
  '/* eslint-disable */','const window={};',
  ...fuentes.map(f=>'// ── '+f+'\n'+fs.readFileSync(path.join(raiz,f),'utf8').trim()),
  'export const lector=window.PLATINUM_RESPALDO_RECIBO;','export const contexto=window.PLATINUM_CAMPOS_RECIBO;',''].join('\n');
}
const nuevo=require.main===module?generar():null;
if(!nuevo){/* importado por las pruebas */}
else if(process.argv.includes('--comprobar')){
 const actual=fs.existsSync(destino)?fs.readFileSync(destino,'utf8'):'';
 if(actual!==nuevo){console.error('lectores.generado.js está desfasado: ejecuta node scripts/construir_drive_lectura.cjs');process.exit(1);}
 console.log('lectores.generado.js al día con los módulos 44 y 68.');
}else{fs.writeFileSync(destino,nuevo);console.log('Generado '+path.relative(raiz,destino));}
module.exports={generar,destino};
