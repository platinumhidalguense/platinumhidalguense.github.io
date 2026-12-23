// Carga en el contexto de una prueba las funciones reales de datos legales de la empresa (31-documentos-laborales.js).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),acorn=require('acorn');
const NOMBRES=['PATRON_DATOS','datosPatron','avisoPatron','avisoPatronHTML','avisoPatronModal','CONTRATO_PATRON','patronContrato','datosEmpresaContrato','RAZON_CON_TIPO','cartaCfg','cartaCfgCon'];
exports.fuente=(nombres=NOMBRES)=>{const t=fs.readFileSync(path.join(__dirname,'../frontend/modulos/31-documentos-laborales.js'),'utf8');
 return acorn.parse(t,{ecmaVersion:'latest'}).body.filter(n=>nombres.includes(n.type==='FunctionDeclaration'?n.id.name:n.declarations?.[0].id.name)).map(n=>t.slice(n.start,n.end)).join('\n');};
exports.instalar=(c,{carta=true}={})=>{vm.runInContext(exports.fuente(NOMBRES.filter(n=>carta||!n.startsWith('cartaCfg'))),c);return c;};
