// Arma en una carpeta sólo lo que el sitio necesita (página, avisos legales, estilos, programas sueltos, librerías y paquetes
// vigentes). Uso: node scripts/armar_publicacion.cjs <carpeta>. No publica nada por sí mismo.
'use strict';
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const raiz=path.resolve(__dirname,'..'),destino=process.argv[2];if(!destino){console.error('Indica la carpeta de salida');process.exit(1);}
const salida=path.resolve(destino);if(fs.existsSync(salida)&&fs.readdirSync(salida).length){console.error('La carpeta de salida debe estar vacía');process.exit(1);}
const build=JSON.parse(fs.readFileSync(path.join(raiz,'frontend/build.json'),'utf8'));
// Quien tenga la página anterior en la memoria del navegador todavía pide su paquete: se incluyen los de las últimas publicaciones.
const paquetes=new Set([build.entry]);
try{for(const c of execFileSync('git',['log','-n','6','--format=%H','--','frontend/build.json'],{cwd:raiz,encoding:'utf8'}).split('\n').filter(Boolean))
 try{paquetes.add(JSON.parse(execFileSync('git',['show',c+':frontend/build.json'],{cwd:raiz,encoding:'utf8'})).entry);}catch{}}catch{}
const lista=dir=>fs.readdirSync(path.join(raiz,dir),{withFileTypes:true}).flatMap(e=>e.isDirectory()?lista(path.join(dir,e.name)):[path.join(dir,e.name)]);
const archivos=['index.html','frontend/build.json',...fs.readdirSync(raiz).filter(f=>/\.(html|css)$/.test(f)&&f!=='index.html'),...Object.keys(build.sueltos||{}),
 ...lista('assets').filter(f=>!/^assets[\\/]platinum-app\./.test(f)),...[...paquetes].filter(f=>/^assets\/platinum-app\.[0-9a-f]+\.js$/.test(f)&&fs.existsSync(path.join(raiz,f)))];
// Todo lo que la página pide tiene que ir en la carpeta.
for(const m of fs.readFileSync(path.join(raiz,'index.html'),'utf8').matchAll(/<(?:script|link)[^>]*\s(?:src|href)="(?!https?:|data:|#)([^"?]+)/g))if(!archivos.map(f=>f.replaceAll('\\','/')).includes(m[1]))throw Error('Falta en la publicación: '+m[1]);
let bytes=0;for(const f of archivos){const d=path.join(salida,f);fs.mkdirSync(path.dirname(d),{recursive:true});fs.copyFileSync(path.join(raiz,f),d);bytes+=fs.statSync(d).size;}
fs.writeFileSync(path.join(salida,'.nojekyll'),'');
console.log(`Publicación lista: ${archivos.length} archivos, ${(bytes/1048576).toFixed(1)} MB, ${archivos.filter(f=>/^assets.platinum-app\./.test(f)).length} paquete(s), versión ${build.version}`);
