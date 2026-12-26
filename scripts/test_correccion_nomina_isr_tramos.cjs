// ISR en todos los límites de la tarifa, semanal, quincenal y mensual: ningún ingreso puede quedar entre dos tramos.
// Código real de 27 (isrTarifa) y del motor quincenal (53). Sin red ni datos personales.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn');
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const DIR=path.join(__dirname,'../frontend/modulos/');
const tomar=(archivo,nombres)=>{const src=fs.readFileSync(DIR+archivo,'utf8'),r={};
 for(const nd of acorn.parse(src,{ecmaVersion:'latest'}).body){const id=nd.id?.name||nd.declarations?.[0]?.id?.name;if(nombres.includes(id))r[id]=src.slice(nd.start,nd.end).replace(/^(const|let) /,'var ');}
 for(const k of nombres)assert(r[k],'falta '+k);return nombres.map(k=>r[k]).join('\n');};
const src27=fs.readFileSync(DIR+'27-fiscal-costos.js','utf8');
const box=vm.createContext({console,Math,Number});
vm.runInContext(tomar('27-fiscal-costos.js',['ISR_M','isrTarifa'])+'\nfunction FISC(){return {tarifa:ISR_M};}',box);
const T=JSON.parse(vm.runInContext('JSON.stringify(ISR_M)',box)),cent=x=>Math.round((x+Number.EPSILON)*100)/100;
const isr=(base,factor,raw)=>{box.b=base;box.f=factor;box.r=!!raw;return vm.runInContext('isrTarifa(b,f,undefined,r)',box);};
const firma=src27.match(/function isrTarifa\(([^)]*)\)/)[1].split(',').map(x=>x.trim().split('=')[0]);
ok(firma.length>=2,'isrTarifa recibe base y factor: '+firma);
// Los dos ingresos semanales que salían en cero.
const factorSemanal=7*12/365;
eq(isr(1649.74,factorSemanal),96.88,'$1,649.74 a la semana: 96.88 de ISR, no 0');
eq(isr(4035.14,factorSemanal),427.33,'$4,035.14 a la semana: 427.33 de ISR, no 0');
// Barrido: alrededor de cada límite, en las tres periodicidades, el impuesto es del tramo correcto y no salta (las cuotas fijas
// oficiales vienen redondeadas: entre tramos se admite un centavo).
for(const [nombre,factor] of [['semanal',factorSemanal],['quincenal 15',15/30.4],['quincenal 15.2083',15.2083/30.4],['quincenal 365/24',(365/24)/30.4],['mensual',1]]){
 for(const [i,t] of T.entries()){
  if(!(t[0]*factor>0.02))continue;
  const limite=cent(t[0]*factor);let previo=null;
  for(let k=-4;k<=4;k++){
   const base=cent(limite+k/100),v=isr(base,factor),tramo=[...T].reverse().find(x=>base>=x[0]*factor);
   eq(v,Math.round((tramo[2]*factor+(base-tramo[0]*factor)*tramo[3]/100)*100)/100,`${nombre}, tramo ${i+1}, $${base}`);
   if(i>0)ok(v>0,`${nombre}: $${base} no queda sin impuesto`);
   if(previo!==null)ok(v>=previo-0.011&&v-previo<0.05,`${nombre}: el ISR no baja ni brinca en $${base} (${previo} → ${v})`);
   previo=v;
  }
 }
 // Fuera de los huecos nada cambia: igual que la comparación por ambos límites cuando el ingreso sí cabía en un tramo.
 for(let base=1;base<=60000*factor;base+=37.37*factor){const b=cent(base),v=T.find(x=>b>=x[0]*factor&&b<=x[1]*factor);
  if(v)eq(isr(b,factor),Math.round((v[2]*factor+(b-v[0]*factor)*v[3]/100)*100)/100,`${nombre}: $${b} sin cambio`);}
}
eq(isr(0,factorSemanal),0,'sin ingreso no hay impuesto');
eq(cent(isr(1649.74,factorSemanal,true)),96.88,'la versión sin redondear usa el mismo tramo');
// El motor quincenal ya elegía el último tramo alcanzado: queda igual de cubierto.
{const q=fs.readFileSync(DIR+'53-motor-nomina-quincenal.js','utf8');ok(!/<=\s*(LS|ls|t\[1\])/.test(q),'el motor quincenal no compara contra el límite superior');}
console.log('PASS ISR en los límites de la tarifa: '+n+' comprobaciones; semanal, quincenal y mensual sin huecos.');
