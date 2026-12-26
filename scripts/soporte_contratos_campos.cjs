// Carga el contrato de presentación real en entornos sintéticos parciales.
const fs=require('node:fs'),vm=require('node:vm'),acorn=require('acorn');
const tomar=(archivo,nombres)=>{const s=fs.readFileSync('frontend/modulos/'+archivo,'utf8');return acorn.parse(s,{ecmaVersion:'latest'}).body.filter(n=>n.type==='FunctionDeclaration'&&nombres.includes(n.id.name)).map(n=>s.slice(n.start,n.end)).join('\n');};
exports.instalar=c=>{c.CFGEMP||={};c.CFGEMP.contrato_empresa_PLATINUM||={tipo_contrato:'TIEMPO DETERMINADO',fecha_fin_contrato:'2026-12-31'};vm.runInContext(tomar('31-documentos-laborales.js',['datosEmpresaContrato','camposContratoTrabajador']),c);exports.instalarMinimo(c);};
// Valores fiscales y mínimo vigente reales: los muestra el formulario y los usan las alertas. No sustituye un FISC que la prueba ya defina.
exports.instalarMinimo=c=>{c.money||=v=>Number(v).toFixed(2);c.esc||=v=>String(v??'');vm.runInContext(tomar('27-fiscal-costos.js',['FISC','valoresFiscalesDe','vigenciaFiscal','valoresFiscalesFaltantes'].filter(n=>typeof c[n]!=='function'))+'\n'+tomar('29-bajas-creditos-motor.js',['minimoVigente']),c);};
