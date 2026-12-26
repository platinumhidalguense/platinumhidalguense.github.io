// El informe de la verificación separa ejecutadas, parciales, omitidas y con falla; la carpeta de publicación lleva sólo lo necesario.
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process'),assert=require('node:assert/strict'),{raiz}=require('./soporte_correccion_servidor.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;},si=(v,m)=>{assert(v,m);n++;};
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'plt-ver-'));
try{
 // Mismo archivo de verificación con pruebas de mentira: sólo se comprueba cómo las cuenta.
 const S=path.join(tmp,'scripts');fs.mkdirSync(S);fs.mkdirSync(path.join(tmp,'supabase/migrations'),{recursive:true});fs.copyFileSync(path.join(__dirname,'verificar_integracion.cjs'),path.join(S,'verificar_integracion.cjs'));
 const reales=fs.readdirSync(__dirname).filter(f=>/^test_.*\.cjs$/.test(f)),texto=fs.readFileSync(path.join(S,'verificar_integracion.cjs'),'utf8');
 const listadas=[...new Set([...texto.matchAll(/'(test_[a-z0-9_]+)'/g)].map(m=>m[1]))];for(const t of listadas)fs.writeFileSync(path.join(S,t+'.cjs'),"console.log('PASS');");
 const especial=(t,js)=>{si(listadas.includes(t),t+' está en la lista');fs.writeFileSync(path.join(S,t+'.cjs'),js);};
 especial('test_calendario_imss',"console.log('ALCANCE PÚBLICO: falta la definición privada; se omite.');");
 especial('test_cuenta_ficha_alta',"console.log('ALCANCE PÚBLICO: comparación omitida.');console.log('PASS 10 comprobaciones');");
 fs.writeFileSync(path.join(S,'test_no_listada.cjs'),"process.exit(9)");
 const resumen=path.join(tmp,'resumen.md'),correr=()=>spawnSync(process.execPath,['scripts/verificar_integracion.cjs'],{cwd:tmp,encoding:'utf8',env:{...process.env,GITHUB_STEP_SUMMARY:resumen}});
 let r=correr();eq(r.status,0,r.stderr);const cifra=(s,t)=>Number(new RegExp(t+': (\\d+)').exec(s)?.[1]);
 si(/Omitidas: 1 · test_calendario_imss/.test(r.stdout),'la omitida se nombra');si(/sin ejecutar: 1 · test_cuenta_ficha_alta/.test(r.stdout),'la parcial se nombra');si(/Con falla: 0/.test(r.stdout),'sin fallas');
 si(/Fuera de la lista[^\n]*test_no_listada/.test(r.stdout),'la que nadie agregó se nombra');const ejecutadas=cifra(r.stdout,'Ejecutadas');si(r.stdout.includes('PASS '+ejecutadas+' suites ejecutadas y 1 omitidas'),'la última línea no cuenta omitidas como aprobadas');
 si(/### Resumen de la verificación/.test(fs.readFileSync(resumen,'utf8')),'GitHub recibe el resumen');
 especial('test_calendario_imss',"console.error('mal');process.exit(1);");especial('test_proyeccion_frescura',"process.exit(1);");r=correr();
 eq(r.status,1,'una falla hace fallar la verificación');si(/Con falla: 2 · [^\n]*test_calendario_imss/.test(r.stdout)&&/test_proyeccion_frescura/.test(r.stdout),'se informan todas las fallas, no sólo la primera');
 especial('test_calendario_imss',"console.error(new (require('node:assert').AssertionError)({message:'comprobación que falla'}));console.log('PASS');");especial('test_proyeccion_frescura',"");r=correr();
 eq(r.status,1,'terminar con código 0 no basta');si(/Con falla: 2 · [^\n]*test_calendario_imss/.test(r.stdout)&&/Con falla:[^\n]*test_proyeccion_frescura/.test(r.stdout),'cuentan como falla la que deja un error de comprobación y la que no imprime nada');
 si(reales.length>200,'pruebas del repositorio');
 // Carpeta de publicación.
 const sal=path.join(tmp,'sitio');r=spawnSync(process.execPath,[path.join(__dirname,'armar_publicacion.cjs'),sal],{cwd:raiz,encoding:'utf8'});eq(r.status,0,r.stderr);
 const lista=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?lista(path.join(d,e.name)):[path.relative(sal,path.join(d,e.name)).replaceAll('\\','/')]),pub=lista(sal);
 for(const f of ['index.html','frontend/build.json','privacidad.html','legal.css','platinum-sync.js','concentrado-contratistas.js',JSON.parse(fs.readFileSync(path.join(raiz,'frontend/build.json'),'utf8')).entry])si(pub.includes(f),'incluye '+f);
 eq(pub.filter(f=>/^(?:docs|scripts|supabase|\.github)\/|\.sql$|\.md$|\.cjs$|frontend\/modulos/.test(f)),[],'sin documentos, pruebas ni SQL');
 si(spawnSync(process.execPath,[path.join(__dirname,'armar_publicacion.cjs'),sal],{encoding:'utf8'}).status!==0,'no escribe sobre una carpeta con contenido');
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
console.log('PASS verificación y publicación: '+n+' comprobaciones.');
