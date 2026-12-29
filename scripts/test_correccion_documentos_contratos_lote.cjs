// Varios contratos en un solo documento: desde «Contratos firmados» y al terminar una renovación. Código real de los módulos,
// datos ficticios y servidor simulado: orden, sin mezclar personas, grupos de 50, quién no sale y por qué, y sin escribir nada.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),{parseHTML}=require('linkedom');
const lee=m=>fs.readFileSync('frontend/modulos/'+m+'.js','utf8');let n=0;
const J=x=>JSON.parse(JSON.stringify(x)),eq=(a,b,m)=>{assert.deepEqual(J(a),J(b),m);n++;},ok=(c,m)=>{assert(c,m);n++;};
const {document,window}=parseHTML('<html><body><div id="modals"></div></body></html>');
Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._value??this.querySelector('option')?.getAttribute('value')??'';},set(v){this._value=v;}});
Object.defineProperty(window.HTMLInputElement.prototype,'checked',{configurable:true,get(){return this._marca??this.hasAttribute('checked');},set(v){this._marca=v;}});
const codigo=(m,filtro=()=>true)=>{const s=lee(m);return acorn.parse(s,{ecmaVersion:'latest'}).body.filter(x=>x.type!=='ExpressionStatement'&&filtro(x)).map(x=>s.slice(x.start,x.end)).join('\n');};
const O={id:'o',nombre:'CENTRO UNO',empresa_codigo:'PLATINUM'},O2={id:'o2',nombre:'CENTRO DOS',empresa_codigo:'PLATINUM'};
const P=(no,o={})=>({id:'w'+no,obra_id:'o',no_trab:no,nombres:'PERSONA '+no,primer_apellido:'FICTICIA',curp:'CURP'+String(no).padStart(14,'0'),estatus:'ACTIVO',fecha_alta:'2026-05-04',fecha_fin_contrato:'2027-12-31',sd:362,periodo_pago:'SEMANAL',escolaridad:'PRIMARIA',...o});
const servidor=[],pedidos=[],ventanas=[],avisos=[],firmados=[];let falla=null,edita=true,responder;
const box={document,console,Date,Math,Number,String,Array,Object,Set,Map,JSON,Error,Promise,isNaN,setTimeout,clearTimeout,today:()=>'2027-01-05',$:id=>document.getElementById(id),MES:['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE'],
 CFGEMP:{empresa_PLATINUM:{razon:'EMPRESA FICTICIA',rfc:'FIC010101AAA',representante:'REPRESENTANTE',domicilio:'DOMICILIO'},contrato_empresa_PLATINUM:{tipo_contrato:'TIEMPO DETERMINADO',fecha_fin_contrato:'2027-12-31'}},WORKERS:[],OBRA:O,OBRAS:[O,O2],USER:{id:'u',email:'qa@example.test'},SOLO_CONTRATOS:false,LOGO_JIRE:'data:,',
 fullName:w=>[w.primer_apellido,w.nombres].filter(Boolean).join(' '),money:v=>Number(v).toFixed(2),fmtD:f=>f?String(f).slice(0,10).split('-').reverse().join('/'):'',esc:v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),
 toast:(m,t)=>avisos.push([t||'',m]),confirm:()=>true,modal:h=>{document.getElementById('modals').innerHTML='<div class="overlay">'+h+'</div>';},closeModal(){},loadObraData:async()=>{},markWrite(){throw Error('Imprimir no debe escribir');},exigeEdicion:()=>true,empresaDeObra:o=>o.empresa_codigo,empresaDeTrabajador:w=>box.OBRAS.find(o=>o.id===w.obra_id).empresa_codigo,puedeEditarTrabajador:()=>edita,textoError:e=>String(e?.message??e),ctrlTabla:(c,f)=>'<table>'+f.join('')+'</table>',fetchAllRows:async f=>f(),
 sb:{rpc:async(f,p)=>({error:null,data:responder(p)}),from:t=>{const q={select(c){q.c=c;return q;},eq:()=>q,in(k,v){q.ids=v;return q;},order:()=>q,insert(){throw Error('escribió');},update(){throw Error('escribió');},then(r,m){if(t==='documentos')return Promise.resolve({data:firmados,error:null}).then(r,m);pedidos.push({t,c:q.c,ids:q.ids,ventanas:ventanas.length});return Promise.resolve(falla?{error:falla}:{data:J(servidor.filter(w=>q.ids.includes(w.id))),error:null}).then(r,m);}};return q;}}};
box.window=box;box.open=()=>{const v={html:'',document:{open(){v.html='';},write(t){v.html+=t;},close(){v.listo=true;}},close(){v.cerrada=true;}};ventanas.push(v);return v;};
const abrir=box.open;
vm.createContext(require('./soporte_puestos_vistas.cjs').instalar(box)||box);
vm.runInContext(lee('94-jornada-extra-core'),box);Object.assign(box,{today:()=>'2027-01-05'});
vm.runInContext(lee('121-guardado-confirmado')+codigo('29-bajas-creditos-motor',x=>x.id?.name==='unaVez')+codigo('31-documentos-laborales'),box);vm.runInContext(lee('113-contratos-firmados'),box);
const secciones=h=>[...h.matchAll(/<section class="contrato-lote">([\s\S]*?)<\/section>/g)].map(m=>m[1]),claves=t=>[...new Set(t.match(/CURP\d{14}/g))],de=xs=>xs.map(w=>({id:w.id,no:w.no_trab,nombre:box.fullName(w)}));
const espera=async(f,q)=>{for(let i=0;i<400;i++){if(f())return;await new Promise(r=>setTimeout(r,5));}assert.fail('no terminó: '+q);};
const $=id=>document.getElementById(id),pulsar=b=>{assert(b,'falta el botón');b.dispatchEvent(new window.Event('click',{bubbles:true}));},cambiar=(e,v)=>{if(typeof v==='boolean')e.checked=v;else e.value=v;e.dispatchEvent(new window.Event('change',{bubbles:true}));};
(async()=>{
 ok(typeof box.imprimirContratos==='function','existe la impresión de varios contratos');
 /* ---------- El documento ---------- */
 const raro=P(3,{nombres:'ANA </section><script> & "B"',obra_id:'o2'});servidor.push(P(1),P(2,{fecha_reingreso:'2026-11-03'}),raro);
 // En la pantalla puede haber una ficha incompleta o vieja: se imprime lo que está guardado.
 box.WORKERS=[{id:'w1',obra_id:'o',no_trab:1,nombres:'VIEJA'}];
 let r=await box.imprimirContratos(de([servidor[1],servidor[2],servidor[0]]));eq(r,{hechos:3,omitidos:[]});eq(pedidos[0],{t:'trabajadores',c:'*',ids:['w2','w3','w1'],ventanas:1},'la ventana se abre antes de esperar al servidor');
 let s=secciones(ventanas[0].html);eq(s.map(claves),[[servidor[1].curp],[raro.curp],[servidor[0].curp]],'un contrato por persona, en el orden pedido y sin mezclar');ok(ventanas[0].listo&&!ventanas[0].html.includes('VIEJA'));
 for(const [i,w] of [[0,servidor[1]],[1,raro],[2,servidor[0]]]){const h=await box.generarContrato(w.id,{soloLectura:true,devolverHTML:true,trabajador:w,obra:box.OBRAS.find(o=>o.id===w.obra_id),datos:{}});eq(s[i],h.match(/<body[^>]*>([\s\S]*?)<script>/)[1],'igual al contrato individual');}
 ok(s[0].includes('3 de noviembre de 2026')&&s[2].includes('4 de mayo de 2026'),'fecha del ciclo de cada quien');
 eq(ventanas[0].html.match(/window\.print\(\)/g).length,1,'se imprime una sola vez');ok(/\.contrato-lote\{break-after:page\}/.test(ventanas[0].html)&&/font-family:'Times New Roman'/.test(ventanas[0].html),'cada contrato empieza en hoja nueva y con su formato');
 /* ---------- Quién no sale ---------- */
 servidor.push(P(4,{fecha_alta:null}),P(5,{fecha_alta:'2028-01-03'}),P(6,{no_trab:null,fecha_alta:'2028-01-03'}),P(7,{eliminado:true}));
 r=await box.imprimirContratos([...de(servidor.filter(w=>['w1','w4','w5','w6','w7'].includes(w.id))),{id:'w99',no:99,nombre:'YA NO ESTÁ'}]);eq(r.hechos,1);eq(r.omitidos.map(x=>[x.no,x.nombre]),[[4,'FICTICIA PERSONA 4'],[5,'FICTICIA PERSONA 5'],[null,'FICTICIA PERSONA 6'],[7,'FICTICIA PERSONA 7'],[99,'YA NO ESTÁ']]);
 ok(/^falta su fecha de alta/.test(r.omitidos[0].motivo));for(const i of [1,2])ok(/^el inicio del contrato \(03\/01\/2028\) es posterior al término 31\/12\/2027/.test(r.omitidos[i].motivo),'el motivo no repite el nombre');for(const i of [3,4])ok(/^su ficha ya no está disponible/.test(r.omitidos[i].motivo));
 const v=ventanas.at(-1).html;eq(secciones(v).length,1);ok(/solo-pantalla[\s\S]*No salieron 5[\s\S]*<section/.test(v)&&/@media print\{\.solo-pantalla\{display:none\}\}/.test(v),'la lista se ve en pantalla y no en el papel');
 r=await box.imprimirContratos(de([servidor[3]]));eq(r.hechos,0);ok(ventanas.at(-1).cerrada,'sin contratos no queda una ventana en blanco');
 falla={message:'sin conexión'};await assert.rejects(box.imprimirContratos(de([servidor[0]])),/No se pudieron leer las fichas/);ok(ventanas.at(-1).cerrada);falla=null;
 box.open=(f=>()=>Object.assign(f(),{closed:true}))(box.open);await assert.rejects(box.imprimirContratos(de([servidor[0]])),/Se cerró la ventana/);n++;
 box.open=()=>null;const antes=pedidos.length;await assert.rejects(box.imprimirContratos(de([servidor[0]])),/Permite ventanas emergentes/);eq(pedidos.length,antes);box.open=abrir;

 /* ---------- «Contratos firmados»: marcar y juntar ---------- */
 servidor.length=0;for(let i=1;i<=120;i++)servidor.push(P(i,i===120?{estatus:'BAJA'}:i===60?{fecha_alta:null}:{}));box.WORKERS=J(servidor);
 for(const i of [1,2])firmados.push({id:'d'+i,trabajador_id:'w'+i,obra_id:'o',categoria:'OTRO',subtipo:'CONTRATO_LABORAL',fecha_doc:'2026-05-04',anulado:false});
 edita=false;await box.PLATINUM_CONTRATOS_FIRMADOS.abrir();await espera(()=>$('cf-imprimir'),'lista');
 const marca=i=>document.querySelector(`[data-cf-marca="w${i}"]`),texto=()=>$('cf-imprimir').textContent;ok($('cf-imprimir').disabled&&marca(1)&&!document.querySelector('[data-cf="subir"]'),'quien sólo consulta también imprime, como desde la ficha');
 cambiar(marca(5),true);cambiar(marca(3),true);ok(/Imprimir 2 contratos/.test(texto())&&!$('cf-imprimir').disabled);
 $('cf-buscar').value='PERSONA 77';$('cf-buscar').dispatchEvent(new window.Event('input',{bubbles:true}));await espera(()=>!marca(5)&&marca(77),'búsqueda');cambiar(marca(77),true);ok(/Imprimir 3 contratos/.test(texto())&&/no se ven 2/.test($('cf-marcados').textContent),'las marcas se conservan al buscar y se dice cuántas no se ven');
 pulsar($('cf-imprimir'));await espera(()=>/Imprimir 3/.test(texto())&&ventanas.at(-1).listo,'impresión');eq(secciones(ventanas.at(-1).html).map(claves),[3,5,77].map(i=>[servidor[i-1].curp]),'por número de trabajador');
 pulsar($('cf-desmarcar'));$('cf-buscar').value='';$('cf-buscar').dispatchEvent(new window.Event('input',{bubbles:true}));await espera(()=>marca(5),'sin búsqueda');ok($('cf-imprimir').disabled&&!marca(5).checked);
 cambiar($('cf-estatus'),'');ok(marca(120),'se ven las bajas');pulsar(document.querySelector('[data-cf="marcar-falta"]'));ok(!marca(1).checked&&!marca(2).checked&&marca(3).checked&&!marca(120).checked,'sólo a quien le falta y sigue en la empresa');
 ok(/Imprimir 1 a 50 de 117 contratos/.test(texto()),texto());const lotes=[];
 for(const t of [/51 a 100 de 117/,/101 a 117 de 117/,/1 a 50 de 117/]){const k=ventanas.length;pulsar($('cf-imprimir'));await espera(()=>ventanas.length>k&&t.test(texto()),'siguiente grupo '+t);lotes.push(secciones(ventanas.at(-1).html).map(claves));if(lotes.length===3)ok(/No salió 1\.[\s\S]*#60 FICTICIA PERSONA 60: falta su fecha de alta/.test($('cf-omitidos').textContent),'la lista se conserva hasta el último grupo');}
 eq(lotes.map(x=>x.length),[50,49,17]);eq(lotes.flat(2),servidor.filter(w=>![1,2,60,120].includes(w.no_trab)).map(w=>w.curp),'cada quien una sola vez');
 cambiar($('cf-todos'),true);ok(/de 120 contratos/.test(texto()));cambiar($('cf-todos'),false);ok($('cf-imprimir').disabled);

 /* ---------- Al terminar «Renovar N contratos» ---------- */
 edita=true;box.markWrite=()=>{};const fila=(o,i)=>({id:'w'+i,no_trab:i,nombre:'PERSONA '+i,ingreso:'2026-05-04',actual:'2026-12-31',situacion:'POR_RENOVAR'});
 responder=p=>p.p_accion==='VISTA_RENOVACION'?{fecha_fin:'2027-12-31',filas:p.p.obra_id==='o'?[fila('o',8),fila('o',9),fila('o',10)]:[fila('o2',20)]}:p.p_accion==='RENOVAR'?{renovados:p.p.ids.length,fecha_fin:'2027-12-31'}:{administrador:true,fecha_fin:'2027-12-31',centros:[]};
 await box.openContratosPlatinum();eq(document.querySelectorAll('#cfp-impresion button').length,0,'sin renovar no hay qué imprimir');
 await box.cfpRenovar('o');document.querySelectorAll('.cfp-persona')[1].removeAttribute('checked');await box.cfpConfirmar();let b=document.querySelector('#cfp-impresion button');ok(/CENTRO UNO: 2 contrato/.test($('cfp-impresion').textContent)&&/Imprimir los 2 renovados/.test(b.textContent));
 await box.cfpImprimir('o',b);eq(secciones(ventanas.at(-1).html).map(claves),[[servidor[7].curp],[servidor[9].curp]],'sólo los que se renovaron');ok(secciones(ventanas.at(-1).html)[0].includes('31 de diciembre de 2027'));
 await box.cfpRenovar('o2');await box.cfpConfirmar();eq(document.querySelectorAll('#cfp-impresion button').length,2,'renovar otro centro no quita el botón del anterior');
 box.USER={id:'otra'};await box.openContratosPlatinum();eq(document.querySelectorAll('#cfp-impresion button').length,0,'otra persona no hereda la lista');
 console.log(`OK varios contratos en un documento: ${n} comprobaciones.`);
})().catch(e=>{console.error(e);process.exit(1);});
