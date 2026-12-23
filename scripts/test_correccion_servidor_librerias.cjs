// Librerías de terceros: versión exacta, sello de integridad y servidas por el propio sitio; la construcción lo exige.
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process'),assert=require('node:assert/strict'),{raiz,leer,modulos}=require('./soporte_correccion_servidor.cjs');
let n=0;const si=(v,m)=>{assert(v,m);n++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const sello=f=>'sha384-'+crypto.createHash('sha384').update(fs.readFileSync(f)).digest('base64');
const plantilla=leer('frontend/index.template.html'),reg=JSON.parse(leer('assets/vendor/versiones.json')).librerias;
const externas=[...plantilla.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map(m=>m[1]).filter(s=>/^(?:https?:)?\/\//.test(s));
eq(externas,[],'la página no pide programas a otros sitios');
for(const l of reg){si(/^\d+\.\d+\.\d+(?:[ -]\S.*)?$/.test(l.version),l.paquete+' con versión exacta');for(const [f,s] of Object.entries(l.archivos)){const p=path.join(raiz,'assets/vendor',f);eq(sello(p),s,f+' coincide con su sello');}}
const vendor=Object.assign({},...reg.map(l=>l.archivos)),locales=[...plantilla.matchAll(/<script[^>]*\ssrc="assets\/vendor\/([^"]+)"[^>]*>/g)];
si(locales.length>=5,'sesión, Excel, PDF y ZIP cargan de assets/vendor');for(const m of locales)si(m[0].includes('integrity="'+vendor[m[1]]+'"'),m[1]+' lleva su sello en la página');
// Ningún módulo carga programas de otro sitio.
eq(modulos().filter(f=>/https?:\/\/[^\s'"`]+\.js\b/.test(leer('frontend/modulos/'+f).replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm,''))),[],'módulos sin programas externos');
const ocr=leer('frontend/modulos/99-recibos-lectura-hibrida.js');si(ocr.includes(vendor['tesseract-5.1.1/tesseract.min.js']),'el lector de imágenes se carga con su sello');
// Política de la página: programas sólo propios y sin evaluar texto como programa.
const csp=/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i.exec(plantilla)[1],dir=Object.fromEntries(csp.split(';').map(x=>x.trim().split(/\s+/)).filter(x=>x[0]).map(([k,...v])=>[k,v]));
eq((dir['script-src']||[]).filter(x=>/\./.test(x)||x==="'unsafe-eval'"||x==='*'),[],'script-src sólo del propio sitio');
eq(/jsdelivr|cdnjs|unpkg/.test(csp),false,'sin redes de distribución de terceros');
// La construcción se detiene si un archivo no corresponde a su sello o si alguien agrega un programa externo.
const dirt=fs.mkdtempSync(path.join(os.tmpdir(),'plt-lib-'));
try{
 for(const d of ['frontend','assets/vendor'])fs.cpSync(path.join(raiz,d),path.join(dirt,d),{recursive:true});
 fs.mkdirSync(path.join(dirt,'scripts'));fs.copyFileSync(path.join(__dirname,'construir_frontend.cjs'),path.join(dirt,'scripts/construir_frontend.cjs'));fs.symlinkSync(path.join(__dirname,'node_modules'),path.join(dirt,'scripts/node_modules'),'junction');
 for(const f of fs.readdirSync(raiz).filter(f=>f.endsWith('.js')))fs.copyFileSync(path.join(raiz,f),path.join(dirt,f));
 const construir=()=>spawnSync(process.execPath,['scripts/construir_frontend.cjs'],{cwd:dirt,encoding:'utf8'});
 let r=construir();eq(r.status,0,'construye: '+r.stderr);
 const pagina=fs.readFileSync(path.join(dirt,'index.html'),'utf8'),build=JSON.parse(fs.readFileSync(path.join(dirt,'frontend/build.json'),'utf8'));
 for(const [f,h] of Object.entries(build.sueltos)){eq(h,crypto.createHash('sha256').update(fs.readFileSync(path.join(raiz,f))).digest('hex'),f+' con su huella');si(pagina.includes('src="'+f+'?v='+h.slice(0,12)+'"'),f+' se publica con número según su contenido');}
 si(Object.keys(build.sueltos).includes('concentrado-contratistas.js'),'incluye el concentrado de contratistas');
 const v=path.join(dirt,'assets/vendor/jszip-3.10.1.min.js'),bien=fs.readFileSync(v);fs.appendFileSync(v,'\n//');r=construir();si(r.status!==0&&/no coincide con su sello/.test(r.stderr),'archivo alterado: no construye');fs.writeFileSync(v,bien);
 const t=path.join(dirt,'frontend/index.template.html');fs.writeFileSync(t,plantilla.replace('<!-- PLATINUM_APP -->','<script src="https://ejemplo.test/x.js"></script><!-- PLATINUM_APP -->'));r=construir();si(r.status!==0&&/programa externo/.test(r.stderr),'programa externo: no construye');
}finally{fs.rmSync(dirt,{recursive:true,force:true});}
console.log('PASS librerías con versión y sello: '+n+' comprobaciones.');
