// Baja/finiquito con crédito INFONAVIT activo (10/12/2026): el formulario REAL de prestaciones (33 prFormulario) se abre sin
// «numeroCredito is not defined» (regresión de 2026-11-10.3: toda baja con INFONAVIT activo fallaba). Datos ficticios.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn');
const funcs=[],vars=[];for(const p of JSON.parse(fs.readFileSync('frontend/modulos.json')).modules){const s=fs.readFileSync(p,'utf8');for(const n of acorn.parse(s,{ecmaVersion:'latest'}).body){if(n.type==='FunctionDeclaration')funcs.push(s.slice(n.start,n.end));else if(n.type==='VariableDeclaration')vars.push(s.slice(n.start,n.end).replace(/^(const|let) /,'var '));}}
const box={esc:s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),money:v=>Number(v).toFixed(2),window:{},CFGEMP:{fiscal:{anio:2026,uma:117.31,sm:315.04}},DESC:[],WORKERS:[],OBRA:{id:'o'}};vm.createContext(box);
vm.runInContext(funcs.join('\n'),box);for(const v of vars){try{vm.runInContext(v,box);}catch{}} // declaraciones con efectos de DOM se omiten
box.esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');box.money=v=>Number(v).toFixed(2);
let n=0;const ok=(c,m)=>{assert(c,m);n++;};
const w={id:'w1',obra_id:'o',no_trab:7,sd:300,sdi:315,fecha_alta:'2026-04-06',estatus:'ACTIVO',periodo_pago:'SEMANAL'};
for(const [credito,esperado] of [[{id:'c1',tipo:'INFONAVIT',activo:true,numero_credito:'1234567890',modalidad:'CUOTA_FIJA',cuota_mensual:762.23},'No. 1234567890'],
  [{id:'c2',tipo:'INFONAVIT',activo:true,numero_credito:null,modalidad:'CUOTA_FIJA',cuota_mensual:500},'Falta el número de 10 dígitos']]){
 box.creditoInfonavitActivo=()=>credito;
 let html;assert.doesNotThrow(()=>{html=box.prFormulario(w,'2026-12-10',true);},'prFormulario con INFONAVIT activo no debe lanzar');n++;
 ok(html.includes('Crédito INFONAVIT activo')&&html.includes(esperado),'muestra el crédito: '+esperado);
 ok(html.includes('id="pr-info-dias"')||html.includes('pr-info-dias'),'campo de días INFONAVIT presente');
}
box.creditoInfonavitActivo=()=>null;
ok(!box.prFormulario(w,'2026-12-10',true).includes('Crédito INFONAVIT activo'),'sin crédito: sin bloque INFONAVIT');n++;
console.log(`PASS formulario de baja con créditos: ${n} comprobaciones (INFONAVIT con y sin número; sin crédito).`);
