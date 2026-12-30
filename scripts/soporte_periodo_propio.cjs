// Funciones reales de «días propios» (módulo 54) para pruebas que cargan un módulo aislado. Sin calendario cargado responden que la
// persona sigue a su centro. Sólo agrega lo que la prueba no definió. Uso, después de vm.createContext(box): soporte(box).
'use strict';const fs=require('fs'),path=require('path'),vm=require('vm');
const dir=path.join(__dirname,'../frontend/modulos/'),fn=(archivo,n)=>{const s=fs.readFileSync(dir+archivo,'utf8'),i=s.indexOf('function '+n+'(');if(i<0)throw Error('Falta '+n+' en '+archivo);return s.slice(i,s.indexOf('\n}',i)+2);};
const propias=['periodoPropioDe','semanaNominaDe','rangoPropioDe'].map(n=>[n,fn('54-asignacion-motores-nomina.js',n)]);
const base={periodoPago:"w=>String(w?.periodo_pago||'SEMANAL').toUpperCase()==='QUINCENAL'?'QUINCENAL':'SEMANAL'",calendarioConParametros:'()=>null',isoWeekDe:"()=>0",normSem:"s=>String(s||'').replace(/\\D/g,'')"};
module.exports=box=>{
 const falta=n=>vm.runInContext(`typeof ${n}==='undefined'`,box);
 for(const [n,s] of propias)if(falta(n))box[n]=vm.runInContext('('+s+')',box);
 for(const n in base)if(falta(n))box[n]=vm.runInContext('('+base[n]+')',box);
 return box;
};
