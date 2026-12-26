// Salario mínimo por fecha: el botón de ayuda del alta, la alerta de sueldo bajo y el aviso de valores por capturar leen el
// vigente; sin textos fijos de un año. Importes de 2027 ficticios.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn');
const lee=m=>fs.readFileSync('frontend/modulos/'+m+'.js','utf8');let n=0;
const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),b,m);n++;},ok=(c,m)=>{assert(c,m);n++;};
const pick=(m,xs)=>{const s=lee(m);return acorn.parse(s,{ecmaVersion:'latest'}).body.filter(x=>x.type==='FunctionDeclaration'&&xs.includes(x.id.name)||x.type==='VariableDeclaration'&&x.declarations.some(d=>xs.includes(d.id.name))).map(x=>s.slice(x.start,x.end)).join('\n');};
let hoy='2026-12-23';const campos={};const el=id=>campos[id]||={value:'',innerHTML:'',textContent:''};
const c={console,Date,Math,Number,String,Array,Object,Set,Map,JSON,Error,today:()=>hoy,$:el,esc:v=>String(v??''),money:v=>Number(v).toFixed(2),fmtD:f=>String(f).split('-').reverse().join('/'),
 sdiInicialSugerido:sd=>Math.round(sd*1.0493*100)/100,sueldoNetoPeriodo:sd=>({neto:sd*6,bruto:sd*7,isr:0,imss:0,sub:0,periodo:'SEMANAL'}),trabajadorNominaFormulario:()=>({}),aplicarNominaFormulario(){},syncSueldo(){}};
c.window=c;vm.createContext(c);vm.runInContext(pick('27-fiscal-costos',['FISC','ISR_M','valoresFiscalesDe','vigenciaFiscal','valoresFiscalesFaltantes','redondearCentavos'])+'\n'+pick('29-bajas-creditos-motor',['minimoVigente','smAssist']),c);
const diciembre=c.minimoVigente('2026-12-23');eq(diciembre.sm,315.04);ok(diciembre.texto.includes('mínimo general vigente $315.04'));
const enero=c.minimoVigente('2027-01-05');eq(enero.sm,315.04);ok(/último mínimo registrado \$315\.04.*falta capturar el de 2027/.test(enero.texto),'un ingreso de enero avisa que falta el nuevo');
el('f-fecha_alta').value='2026-12-23';c.smAssist(10);eq(Number(el('f-sd').value),325.04);
c.FISC.valores=[...c.FISC.base,{clave:'SM_GENERAL',desde:'2027-01-01',hasta:'2027-12-31',valor:330.79,fuente:'FICTICIA'}];
eq(c.minimoVigente('2026-12-23').sm,315.04,'en diciembre sigue el de 2026');eq(c.minimoVigente('2027-01-05').sm,330.79);
el('f-fecha_alta').value='2027-01-05';c.smAssist(20);eq(Number(el('f-sd').value),350.79,'alta futura capturada en diciembre');ok(/330\.79/.test(el('h-sd').innerHTML)&&!/2026/.test(el('h-sd').innerHTML));
// La alerta compara contra el mínimo de hoy.
const alerta=lee('30-contratistas-alertas');ok(/k:'SM'[^\n]*minimo\.sm\)/.test(alerta)&&/minimo=minimoVigente\(\)/.test(alerta));ok(/k:'FISCAL'[^\n]*valoresFiscalesFaltantes\(/.test(alerta));
hoy='2027-01-05';eq([{sd:320},{sd:331}].filter(w=>w.sd<c.minimoVigente().sm).length,1);
// Sin textos ni importes fijos de 2026 junto al salario mínimo.
for(const m of ['05-alta-edicion','29-bajas-creditos-motor','30-contratistas-alertas'])ok(!/SM 2026|mínimo 2026|315\.04/i.test(lee(m)),m);
console.log(`PASS salario mínimo por fecha: ${n} comprobaciones; ayuda del alta, alerta y aviso anticipado.`);
