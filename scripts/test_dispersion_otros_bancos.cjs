// «Dispersión a otros bancos» (102-dispersion-otros-bancos.js): código real del módulo con la regla real de la proyección
// (proyTransferenciaOtroBanco) y los catálogos reales de bancos; DOM sintético (linkedom) y padrón ficticio. Sin red ni escrituras.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{parseHTML}=require('linkedom');
const fuente=fs.readFileSync('frontend/modulos/102-dispersion-otros-bancos.js','utf8');
const proy=fs.readFileSync('frontend/modulos/10-proyeccion-nomina.js','utf8'),util=fs.readFileSync('frontend/modulos/00-configuracion-utilidades.js','utf8');
let comprobaciones=0;const ok=(c,m)=>{assert(c,m);comprobaciones++;};const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)),m);comprobaciones++;};

/* ---------- Piezas reales de la plataforma ---------- */
const linea=(src,re)=>{const m=src.match(re);assert(m,'no se encontró '+re);return m[0];};
const regla=(()=>{const i=proy.indexOf('function proyTransferenciaOtroBanco(w){');assert(i>=0);return proy.slice(i,proy.indexOf('\n}\n',i)+3);})();
const catalogos=[linea(util,/^const BANCOS = .*$/m),linea(util,/^const RX = .*$/m),linea(util,/^const fullName=.*$/m),linea(util,/^const bankFromClabe=.*$/m)].join('\n');

/* ---------- Padrón ficticio ---------- */
const A='OBRA-A',B='OBRA-B',C='OBRA-C';
const OBRAS=[{id:A,nombre:'CENTRO PRUEBA A'},{id:B,nombre:'CENTRO PRUEBA B'},{id:C,nombre:'CENTRO SOLO BBVA'}];
let n=0;const t=(obra,datos)=>({id:'w'+(++n),obra_id:obra,no_trab:n,nombres:'NOMBRE'+n,primer_apellido:'APELLIDO',segundo_apellido:'',contratista:'ZETA',
 banco:'BBVA',cuenta:'',clabe:'',forma_pago:'TRANSFERENCIA',estatus:'ACTIVO',eliminado:false,...datos});
const PADRON=[
 t(A,{primer_apellido:'BBVA',banco:'BBVA',clabe:'012180001234567891'}),                                            // w1 BBVA por CLABE: fuera
 t(A,{primer_apellido:'RUIZ',forma_pago:null,banco:'AZTECA',cuenta:'1234567890',clabe:'127180001234567891'}),        // w2 dentro (forma por omisión)
 t(A,{primer_apellido:'LARA',contratista:'ALFA',banco:'BBVA',clabe:'072180001234567891'}),                          // w3 dentro: la CLABE manda (BANORTE) y la ficha dice BBVA
 t(A,{primer_apellido:'CHEQUE',forma_pago:'CHEQUE',banco:'SANTANDER',clabe:'014180001234567891'}),                  // w4 cheque: fuera
 t(A,{primer_apellido:'EFECTIVO',forma_pago:'EFECTIVO',banco:'BANAMEX',cuenta:'5555666677'}),                        // w5 efectivo: fuera
 t(A,{primer_apellido:'CREAR',banco:'BANCOPPEL',cuenta:'CREAR',clabe:''}),                                           // w6 cuenta por crear: fuera
 t(A,{primer_apellido:'ABREGO',contratista:'alfa ',banco:'Banco Azteca',cuenta:'12345678'}),                         // w7 dentro por nombre del banco
 t(A,{primer_apellido:'BANCOMER',banco:'BANCOMER',cuenta:'0123456789'}),                                             // w8 BBVA por nombre: fuera
 t(A,{primer_apellido:'BAJA',estatus:'BAJA',banco:'SANTANDER',clabe:'014180001234567892'}),                          // w9 baja: fuera
 t(A,{primer_apellido:'SINBANCO',banco:'SIN BANCO',cuenta:'123456'}),                                                // w10 sin banco: fuera
 t(B,{primer_apellido:'NUÑEZ',contratista:'BETA',banco:'NU MEXICO',clabe:'638180000000000001'}),                     // w11 otro centro
 t(A,{primer_apellido:'HSBC',contratista:null,banco:'HSBC',clabe:'021180001234567891'}),                             // w12 sin contratista
 t(A,{primer_apellido:'ENGANO',banco:'SANTANDER',clabe:'012180001234567892'}),                                       // w13 CLABE de BBVA aunque la ficha diga otro: fuera
 t(A,{primer_apellido:'BORRADO',eliminado:true,banco:'HSBC',clabe:'021180001234567892'}),                            // w14 eliminado: fuera
 t(A,{primer_apellido:'NU',contratista:'ALFA',banco:'NU',clabe:'638180000000000002'}),                               // w15 ficha abreviada: sin aviso
 t(A,{primer_apellido:'CLAVE',contratista:'ALFA',banco:'',clabe:'999180000000000003'}),                              // w16 clave desconocida
 t(A,{primer_apellido:'CORTA',contratista:'ALFA',banco:'BANREGIO',cuenta:'12345',clabe:'123'}),                      // w17 sin cuenta válida: fuera
 t(C,{primer_apellido:'SOLO',banco:'BBVA',clabe:'012180001234567893'}),                                              // w18 centro sólo BBVA
];

/* ---------- Contexto con DOM y base simulada (sólo lectura: el constructor no tiene insert/update/delete) ---------- */
function contexto({conRegla=true}={}){
 const {document}=parseHTML('<!doctype html><html><body><div id="modals"></div></body></html>');
 const ctx={console,Date,Math,Number,String,Array,Object,Set,Map,JSON,Promise,Error,Intl,RegExp,Symbol,parseInt,isFinite,document};
 ctx.globalThis=ctx;ctx.window=ctx;ctx.OBRAS=OBRAS;ctx.OBRA=OBRAS[0];ctx.avisos=[];ctx.consultas=[];
 ctx.toast=(m,c)=>ctx.avisos.push([m,c]);ctx.closeModal=()=>{document.getElementById('modals').innerHTML='';};
 ctx.modal=(html)=>{document.getElementById('modals').innerHTML=`<div class="overlay"><div class="modal lg">${html}</div></div>`;};
 ctx.sb={from(tabla){const q={tabla,select:null,filtros:[]};ctx.consultas.push(q);const b={
  select(c){q.select=c;return b;},in(c,v){q.filtros.push(['in',c,v]);return b;},eq(c,v){q.filtros.push(['eq',c,v]);return b;},_q:q};return b;}};
 ctx.demora=null;ctx.falla=null;
 ctx.fetchAllRows=async mk=>{const b=mk(),q=b._q;if(ctx.demora)await ctx.demora(q);if(ctx.falla)return {data:[],error:{message:ctx.falla}};
  const data=PADRON.filter(w=>q.filtros.every(([op,c,v])=>op==='in'?v.includes(w[c]):w[c]===v));return {data:data.map(w=>({...w})),error:null};};
 vm.createContext(ctx);vm.runInContext(catalogos,ctx);if(conRegla)vm.runInContext(regla,ctx);vm.runInContext(fuente,ctx);
 return ctx;
}

(async()=>{
 const ctx=contexto(),X=ctx.PLATINUM_OTROS_BANCOS,$=id=>ctx.document.getElementById(id);
 ok(X&&typeof X.abrir==='function'&&typeof X.lista==='function'&&Object.isFrozen(X),'módulo cargado y congelado');

 /* ---------- Regla ---------- */
 const ids=X.lista(PADRON,OBRAS).map(f=>f.id);
 eq(ids,['w7','w16','w3','w15','w12','w2','w11'],'sólo activos por transferencia con cuenta válida a un banco distinto de BBVA, ordenados por centro, contratista y nombre');
 for(const w of ['w1','w8','w13'])ok(!ids.includes(w),w+': BBVA (por CLABE o por nombre) no se lista');
 for(const w of ['w4','w5'])ok(!ids.includes(w),w+': cheque o efectivo no se dispersa');
 for(const w of ['w6','w17','w10'])ok(!ids.includes(w),w+': sin cuenta válida o sin banco no se lista');
 for(const w of ['w9','w14'])ok(!ids.includes(w),w+': baja o eliminado no se lista');
 const por=Object.fromEntries(X.lista(PADRON,OBRAS).map(f=>[f.id,f]));
 eq([por.w2.banco,por.w2.cuenta,por.w2.clabe,por.w2.banco_ficha],['AZTECA','1234567890','127180001234567891',''],'banco por la clave de la CLABE, cuenta y CLABE de la ficha');
 eq([por.w3.banco,por.w3.banco_ficha],['BANORTE','BBVA'],'la CLABE manda y se señala que la ficha anota otro banco');
 eq([por.w7.banco,por.w7.banco_ficha,por.w7.contratista,por.w7.cuenta,por.w7.clabe],['AZTECA','','ALFA','12345678',''],'sin CLABE: banco de la ficha con el nombre del catálogo; contratista normalizado');
 eq([por.w15.banco,por.w15.banco_ficha],['NU MEXICO',''],'nombre abreviado del mismo banco: sin aviso');
 eq(por.w16.banco,'CLAVE 999','clave de CLABE fuera del catálogo: se muestra la clave');
 eq(X.bancoDe({banco:'Banco Xyz',cuenta:'12345678'}).banco,'BANCO XYZ','banco fuera del catálogo: el nombre de la ficha');
 eq(X.bancoDe({banco:'CITIBANAMEX',cuenta:'12345678'}).banco,'BANAMEX','nombre comercial que contiene el del catálogo');
 eq(X.bancoDe({banco:'BANCO DEL BIENESTAR',cuenta:'12345678'}).banco,'BANCO DEL BIENESTAR','se prefiere el nombre más largo del catálogo');
 eq(por.w12.contratista,'SIN CONTRATISTA','sin contratista se agrupa aparte');
 eq([por.w11.centro,por.w2.centro],['CENTRO PRUEBA B','CENTRO PRUEBA A'],'nombre del centro');
 eq(X.porBanco(X.lista(PADRON,OBRAS)),[{banco:'AZTECA',n:2},{banco:'NU MEXICO',n:2},{banco:'BANORTE',n:1},{banco:'CLAVE 999',n:1},{banco:'HSBC',n:1}],'conteo por banco');
 const sinRegla=contexto({conRegla:false});
 assert.throws(()=>sinRegla.PLATINUM_OTROS_BANCOS.lista(PADRON,OBRAS),/regla de dispersión/);comprobaciones++;

 /* ---------- Vista: centro actual ---------- */
 await X.abrir();
 ok($('db-root'),'se abre el apartado');
 ok(/Dispersión a otros bancos/.test($('modals').textContent),'título');
 const q=ctx.consultas.at(-1);
 eq([q.tabla,q.filtros],['trabajadores',[['in','obra_id',[A]],['eq','eliminado',false],['eq','estatus','ACTIVO']]],'lee directo de la base: centro actual, activos, no eliminados');
 for(const c of ['nombres','primer_apellido','contratista','banco','cuenta','clabe','forma_pago'])ok(q.select.split(',').includes(c),'columna '+c);
 eq([...$('db-lista').querySelectorAll('thead th')].map(x=>x.textContent),['Trabajador','Contratista','Banco','Cuenta','CLABE'],'sólo las columnas pedidas');
 const filas=[...$('db-lista').querySelectorAll('tbody tr')];
 eq(filas.length,6,'seis personas en el centro actual');
 eq(filas.map(f=>f.querySelectorAll('td')[1].textContent),['ALFA','ALFA','ALFA','ALFA','SIN CONTRATISTA','ZETA'],'agrupado por contratista');
 eq(filas.slice(0,4).map(f=>f.querySelectorAll('td')[0].firstChild.textContent),['ABREGO NOMBRE7','CLAVE NOMBRE16','LARA NOMBRE3','NU NOMBRE15'],'por nombre dentro del contratista');
 const fila3=filas.find(f=>/LARA/.test(f.textContent));
 ok(/La ficha dice BBVA/.test(fila3.querySelectorAll('td')[2].textContent)&&/BANORTE/.test(fila3.querySelectorAll('td')[2].textContent)&&fila3.querySelectorAll('td')[4].textContent==='072180001234567891','aviso de banco distinto en la ficha');
 ok(!/NUÑEZ/.test($('db-lista').textContent),'otro centro no aparece en «Centro actual»');
 const est=$('db-estado');
 ok(/^6 personas de 14 activas en este centro se dispersan a un banco distinto de BBVA\.$/.test(est.textContent),'resumen: '+est.textContent);
 eq(est.getAttribute('role'),'status','estado anunciable');
 ok(/AZTECA · 2/.test($('db-resumen').textContent)&&/BANORTE · 1/.test($('db-resumen').textContent),'chips por banco');
 const fila7=filas.find(f=>/ABREGO/.test(f.textContent));
 eq([fila7.querySelectorAll('td')[3].textContent,fila7.querySelectorAll('td')[4].textContent],['12345678','—'],'sin CLABE se muestra guion');
 eq([...fila7.querySelectorAll('td')].map(c=>c.getAttribute('data-k')),[null,'Contratista','Banco','Cuenta','CLABE'],'etiquetas para la vista de celular');
 ok(!/CHEQUE|EFECTIVO|BANCOMER|BORRADO|CREAR/.test($('db-lista').textContent),'nadie excluido aparece');
 ok($('db-alcance').querySelector('option[value="TODOS"]'),'opción de todos los centros con más de un centro');

 /* ---------- Filtro por contratista ---------- */
 eq(X.porContratista(X.lista(PADRON,OBRAS)),[{contratista:'ALFA',n:4},{contratista:'BETA',n:1},{contratista:'SIN CONTRATISTA',n:1},{contratista:'ZETA',n:1}],'conteo por contratista: de más a menos');
 const chips=()=>[...$('db-resumen').querySelectorAll('button[data-contratista]')];
 const pulsar=c=>$('db-resumen').onclick({target:chips().find(x=>x.getAttribute('data-contratista')===c)});
 const visibles=()=>[...$('db-lista').querySelectorAll('tbody tr:not(.db-centro)')];
 eq(chips().map(x=>x.textContent),['Todos · 6','ALFA · 4','SIN CONTRATISTA · 1','ZETA · 1'],'botones con cuántos de cada contratista cobran en otro banco');
 eq(chips().map(x=>x.getAttribute('aria-pressed')),['true','false','false','false'],'al abrir se ven todos');
 ok(chips().every(x=>x.getAttribute('type')==='button')&&$('db-resumen').querySelector('[role="group"][aria-labelledby="db-et-c"]'),'grupo de botones accesible');
 pulsar('ALFA');
 eq(visibles().map(f=>f.querySelectorAll('td')[1].textContent),['ALFA','ALFA','ALFA','ALFA'],'al elegir ALFA sólo se ven sus 4 personas');
 eq(chips().map(x=>x.getAttribute('aria-pressed')),['false','true','false','false'],'ALFA marcado');
 ok(/^4 de ALFA · ordenados por nombre$/.test($('db-lista').querySelector('caption').textContent),'leyenda del filtro: '+$('db-lista').querySelector('caption').textContent);
 ok(/Por banco · ALFA/.test($('db-resumen').textContent)&&/AZTECA · 1/.test($('db-resumen').textContent)&&!/HSBC/.test($('db-resumen').textContent),'el conteo por banco se reduce al contratista elegido');
 eq(chips().map(x=>x.textContent),['Todos · 6','ALFA · 4','SIN CONTRATISTA · 1','ZETA · 1'],'los conteos por contratista no cambian con el filtro');
 ok(/^6 personas de 14 activas/.test($('db-estado').textContent),'el total del centro se conserva');
 await $('db-recargar').onclick();
 eq([visibles().length,chips()[1].getAttribute('aria-pressed')],[4,'true'],'«Actualizar» conserva el contratista elegido');
 pulsar('');
 eq([visibles().length,chips()[0].getAttribute('aria-pressed')],[6,'true'],'«Todos» quita el filtro');

 /* ---------- Vista: todos los centros ---------- */
 await $('db-alcance').onchange({target:{value:'TODOS'}});
 eq(ctx.consultas.at(-1).filtros[0],['in','obra_id',[A,B,C]],'todos los centros visibles');
 const centros=[...$('db-lista').querySelectorAll('tr.db-centro')].map(x=>x.textContent);
 eq(centros,['CENTRO PRUEBA A','CENTRO PRUEBA B'],'separador por centro sólo donde hay personas');
 ok(/NUÑEZ/.test($('db-lista').textContent)&&/7 personas de 16 activas en tus centros/.test($('db-estado').textContent),'incluye el otro centro: '+$('db-estado').textContent);
 eq(chips().map(x=>x.textContent),['Todos · 7','ALFA · 4','BETA · 1','SIN CONTRATISTA · 1','ZETA · 1'],'en todos los centros se suman por contratista');
 pulsar('BETA');
 eq([visibles().length,$('db-lista').querySelectorAll('tr.db-centro').length,$('db-lista').querySelector('caption').textContent],[1,1,'1 de BETA · ordenados por centro y nombre'],'filtro en todos los centros: sólo el centro donde está');
 await $('db-alcance').onchange({target:{value:'CENTRO'}});
 eq([visibles().length,chips()[0].getAttribute('aria-pressed')],[6,'true'],'si el contratista no está en el centro elegido, se vuelve a «Todos»');
 await $('db-alcance').onchange({target:{value:'TODOS'}});

 /* ---------- Centro sin otros bancos ---------- */
 ctx.OBRA=OBRAS[2];await X.abrir();
 ok(/Nadie en este centro se dispersa a otro banco: todas las transferencias van a BBVA\./.test($('db-estado').textContent),'estado vacío');
 eq($('db-lista').querySelectorAll('tr').length,0,'sin tabla');

 /* ---------- Error de lectura ---------- */
 ctx.OBRA=OBRAS[0];ctx.falla='timeout de prueba';await X.abrir();
 ok(/No se pudo consultar el padrón: timeout de prueba/.test($('db-estado').textContent)&&$('db-estado').getAttribute('role')==='alert','error visible y anunciado');
 eq($('db-lista').querySelectorAll('tr').length,0,'sin datos parciales');
 ctx.falla=null;

 /* ---------- Respuesta atrasada: no pisa la vigente ---------- */
 let soltar;ctx.demora=q=>q.filtros[0][2].length>1?new Promise(r=>{soltar=r;}):null;
 const abierta=X.abrir();const lenta=$('db-alcance').onchange({target:{value:'TODOS'}});
 await $('db-alcance').onchange({target:{value:'CENTRO'}});await abierta;
 soltar();await lenta;
 ok(!/NUÑEZ/.test($('db-lista').textContent)&&/en este centro/.test($('db-estado').textContent),'la lectura de todos los centros, ya obsoleta, no se pinta');
 ctx.demora=null;

 /* ---------- Sin centro ---------- */
 ctx.OBRA=null;ctx.closeModal();X.abrir();
 ok(!$('db-root')&&ctx.avisos.some(([m])=>/Selecciona un centro/.test(m)),'sin centro avisa y no abre');

 /* ---------- Un solo centro visible ---------- */
 ctx.OBRAS=[OBRAS[0]];ctx.OBRA=OBRAS[0];await X.abrir();
 ok(!$('db-alcance').querySelector('option[value="TODOS"]'),'con un solo centro no se ofrece «todos»');

 /* ---------- Menú ---------- */
 const plantilla=fs.readFileSync('frontend/index.template.html','utf8');
 ok(/data-nav-section="Cálculo y proyecciones"[\s\S]*?data-nav-label="Dispersión a otros bancos" data-nav-lectura="directa" onclick="sbGo\(\(\)=>PLATINUM_OTROS_BANCOS\.abrir\(\),this\)"[\s\S]*?<\/section>/.test(plantilla.slice(plantilla.indexOf('nav-panel-nomina'))),'botón en Nómina → Cálculo y proyecciones');
 ok(JSON.parse(fs.readFileSync('frontend/modulos.json','utf8')).modules.includes('frontend/modulos/102-dispersion-otros-bancos.js'),'módulo registrado en el paquete');

 console.log(`PASS dispersión a otros bancos: ${comprobaciones} comprobaciones (regla de la proyección, CLABE sobre nombre, cheque/efectivo/CREAR/bajas fuera, orden, vista, filtro por contratista, alcance, vacío, error y respuesta atrasada).`);
})().catch(e=>{console.error(e);process.exit(1);});
