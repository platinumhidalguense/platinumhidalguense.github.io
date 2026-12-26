// Empaquetado determinista de scripts clásicos: conserva ámbito global, orden y hoisting.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),manifest=JSON.parse(fs.readFileSync(path.join(root,'frontend/modulos.json'),'utf8'));
const data=manifest.modules.map(p=>({path:p,source:fs.readFileSync(path.join(root,p),'utf8')}));
const source=data.map(x=>x.source).join('');new vm.Script(source);
// No generar una publicación cuyo aviso se considere antiguo a sí mismo.
const versions=[...source.matchAll(/const APP_VERSION='([^']+)';/g)];
if(versions.length!==1||versions[0][1]!==manifest.version)throw Error('APP_VERSION debe coincidir con frontend/modulos.json antes de publicar');
const sha=crypto.createHash('sha256').update(source).digest('hex'),sri=crypto.createHash('sha384').update(source).digest('base64');
const entry='assets/platinum-app.'+sha.slice(0,16)+'.js';fs.mkdirSync(path.join(root,'assets'),{recursive:true});fs.writeFileSync(path.join(root,entry),source);
const template=fs.readFileSync(path.join(root,'frontend/index.template.html'),'utf8');if(!template.includes('<!-- PLATINUM_APP -->'))throw Error('Plantilla sin punto de entrada');
// Librerías de assets/vendor: cada archivo debe coincidir con el sello registrado y la plantilla no debe pedir programas a otros sitios.
const vendor=Object.assign({},...JSON.parse(fs.readFileSync(path.join(root,'assets/vendor/versiones.json'),'utf8')).librerias.map(l=>l.archivos));
for(const [f,sello] of Object.entries(vendor))if('sha384-'+crypto.createHash('sha384').update(fs.readFileSync(path.join(root,'assets/vendor',f))).digest('base64')!==sello)throw Error('La librería '+f+' no coincide con su sello');
for(const [t,src] of template.matchAll(/<script[^>]*\ssrc="([^"]+)"[^>]*>/g)){if(/^https?:/.test(src))throw Error('La plantilla pide un programa externo: '+src);const f=/^assets\/vendor\/(.+)$/.exec(src)?.[1];if(f&&!t.includes('integrity="'+vendor[f]+'"'))throw Error('Sello ausente o distinto en la plantilla: '+f);}
const tag=`<script src="${entry}" integrity="sha384-${sri}" crossorigin="anonymous"></script>`;
// Los programas sueltos (platinum-*.js, concentrado-contratistas.js) llevan ?v= calculado de su contenido: cambia sólo si cambian.
const sueltos={},pagina=template.replace(/(<script[^>]*\ssrc=")(?!https?:|assets\/)([^"?]+\.js)(?:\?[^"]*)?"/g,(_,a,f)=>{sueltos[f]=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex');return a+f+'?v='+sueltos[f].slice(0,12)+'"';});
fs.writeFileSync(path.join(root,'index.html'),pagina.replace('<!-- PLATINUM_APP -->',tag));
const build={version:manifest.version,entry,sha256:sha,integrity:'sha384-'+sri,sueltos,modules:data.map(x=>({path:x.path,sha256:crypto.createHash('sha256').update(x.source).digest('hex')}))};
fs.writeFileSync(path.join(root,'frontend/build.json'),JSON.stringify(build,null,2)+'\n');console.log(JSON.stringify({entry,modules:data.length,sha256:sha}));
