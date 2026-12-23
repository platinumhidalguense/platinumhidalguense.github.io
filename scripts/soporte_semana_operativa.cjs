// Funciones reales de numeración semanal (módulo 00) para pruebas que cargan un módulo aislado.
// Uso: vm.createContext(Object.assign(box,require('./soporte_semana_operativa.cjs')))
'use strict';const fs=require('fs'),path=require('path'),vm=require('vm');
const src=fs.readFileSync(path.join(__dirname,'../frontend/modulos/00-configuracion-utilidades.js'),'utf8'),nombres=['semanaMaxima','esClaveQuincenal','semanaValida','semanaBaseObra','ejercicioSemana'];
const linea=n=>{const i=src.indexOf('function '+n+'(');if(i<0)throw Error('Falta '+n+' en el módulo 00');let j=src.indexOf('{',i),k=0;for(;j<src.length;j++){if(src[j]==='{')k++;else if(src[j]==='}'&&!--k)break;}return src.slice(i,j+1);};
const caja=vm.createContext({Date,Number,String});
vm.runInContext("const SEMANA1='2026-03-30';"+nombres.map(linea).join('\n'),caja);
vm.runInContext(src.match(/^const fechaMexico=.*$/m)[0]+';globalThis.fechaMexico=fechaMexico;',Object.assign(caja,{Intl}));
module.exports=Object.fromEntries([...nombres,'fechaMexico'].map(n=>[n,caja[n]]));
