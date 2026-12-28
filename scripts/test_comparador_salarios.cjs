// Comparador de salarios (112-comparador-salarios.js): código real de los módulos, DOM sintético (linkedom) y datos ficticios.
// Los montos esperados vienen de las tablas publicadas por CONASAMI (2026 y 2027), no del módulo. Sin red ni Supabase; la única
// escritura permitida es el oficio de cada puesto en config: cualquier otra hace fallar la prueba.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{parseHTML}=require('linkedom');
const leer=f=>fs.readFileSync('frontend/modulos/'+f,'utf8'),fuente=leer('112-comparador-salarios.js'),base0=leer('00-configuracion-utilidades.js'),excel=leer('07-exportacion-corporativa.js');
let n=0;const plano=x=>x===undefined?null:JSON.parse(JSON.stringify(x));
const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(plano(a),plano(b),m);n++;};
const trozo=(src,re)=>{const m=re.exec(src);assert(m,'no se encontró '+re);return m[0];};

const {document,window:ventana}=parseHTML('<html><body><div id="modals"></div></body></html>');
const base={trabajadores:[],config:[]},escrito=[],avisos=[],libros=[];let falla=null,rechazo=null,choque=null,fiscal=null,abiertoVF=0,hoy='2026-12-28';
const consulta=t=>{const fs=[];let op='select',val,uno=false,lim;const q={select:()=>q,order:()=>q,range:(a,z)=>{lim=[a,z];return q;},maybeSingle:()=>{uno=true;return q;},
 eq:(k,v)=>{fs.push(r=>k==='valor->>v'?String(r.valor.v)===v:r[k]===v);return q;},in:(k,v)=>{fs.push(r=>v.includes(r[k]));return q;},
 insert:v=>{op='insert';val=v;return q;},update:v=>{op='update';val=v;return q;},
 then:(a,b)=>Promise.resolve().then(()=>{
  if(falla)return {data:null,error:falla};if(op!=='select'&&choque){choque();choque=null;}if(op!=='select'&&rechazo)return {data:null,error:rechazo};let rs=base[t].filter(r=>fs.every(f=>f(r)));
  if(op!=='select'){assert.equal(t,'config','sólo se escribe en config');if(op==='insert'&&base.config.some(x=>x.clave===val.clave))return {data:null,error:{code:'23505',message:'duplicado'}};if(op==='update'&&!rs.length)return {data:[],error:null};escrito.push(plano([op,val]));if(op==='insert'){base.config.push(plano(val));rs=[val];}else rs.forEach(r=>Object.assign(r,plano(val)));}
  if(lim)rs=rs.slice(lim[0],lim[1]+1);return {data:uno?plano(rs[0]||null):plano(rs),error:null};}).then(a,b)};return q;};
const c={console,Date,Math,Number,String,Array,Object,Set,Map,JSON,Promise,Error,Intl,RegExp,document,CSS:{escape:x=>x},setTimeout,clearTimeout,
 USER:{id:'u'},CFGEMP:{},sb:{from:consulta,rpc:()=>assert.fail('no usa funciones del servidor')},vip:true,esVip:()=>c.vip,
 OBRAS:[{id:'A',nombre:'OBRA UNO',empresa_codigo:'PLATINUM'},{id:'B',nombre:'OBRA DOS',empresa_codigo:'PLATINUM'},{id:'J',nombre:'OFICINA TRES',empresa_codigo:'JIRE'},{id:'X',nombre:'OBRA CERRADA',empresa_codigo:'JIRE',activa:false}],
 catalogoPuestos:()=>['OFICIAL ALBAÑIL','CABO DE OFICIOS','OPERADOR DE PIPA DE AGUA'],vigenciaFiscal:(k,f)=>{assert.deepEqual([k,f],['SM_GENERAL','2027-01-01']);return fiscal;},openValoresFiscales:()=>{abiertoVF++;},
 today:()=>hoy,toast:(m,t)=>avisos.push([t,String(m)]),textoError:e=>String(e?.message||e),closeModal(){},
 modal:h=>{document.getElementById('modals').innerHTML='<div class="overlay"><div class="modal">'+h+'</div></div>';},
 XLSX:{utils:{encode_cell:({r,c})=>r+','+c,encode_range:r=>r,aoa_to_sheet:rows=>({rows}),book_new:()=>({SheetNames:[],Sheets:{}}),book_append_sheet:(w,s,k)=>{w.SheetNames.push(k);w.Sheets[k]=s;}}},
 dl:async(wb,nombre)=>{if(falla)throw falla;libros.push([wb,nombre]);}};
c.window=c;c.globalThis=c;vm.createContext(c);
vm.runInContext([trozo(base0,/^const EMPRESAS=[\s\S]*?^\}\);$/m),trozo(base0,/^async function fetchAllRows[\s\S]*?^\}$/m),'const FETCH_SIN_DESEMPATE=new Set();',trozo(base0,/^const esc=.*$/m),trozo(base0,/^const fullName=.*$/m),trozo(base0,/^const money=.*$/m),trozo(base0,/^function empresaDeObra[\s\S]*?^\}$/m),
 trozo(excel,/^function buildSheet[\s\S]*?^\}$/m),trozo(excel,/^const fechaHoraMexico=.*$/m),excel.slice(excel.search(/^const BORD=/m),excel.search(/^function buildSheet/m))].join('\n'),c);
vm.runInContext(leer('80-puestos-central.js'),c);vm.runInContext(fuente,c);
const P=c.PLATINUM_COMPARADOR,$=id=>document.getElementById(id),nm=t=>c.PLATINUM_PUESTOS.normal(t);

/* ---------- Tabla oficial ---------- */
eq(P.TABLA.map(o=>o.no),Array.from({length:62},(_,i)=>i),'salario mínimo general y los 61 oficios, en orden');
// Los 61 pares 2026/2027 del resto del país, en orden, tomados de los PDF de CONASAMI.
const PDF='363.44/401.60 321.26/354.99 380.74/420.72 326.84/361.16 333.52/368.54 363.44/401.60 357.45/394.98 368.05/406.70 336.83/372.20 356.19/393.59 339.20/374.82 330.31/364.99 326.38/360.65 334.94/370.11 341.42/377.27 370.90/409.84 360.39/398.23 346.67/383.07 384.25/424.60 362.61/400.68 356.19/393.59 359.63/397.39 346.67/383.07 320.32/353.95 331.76/366.59 338.38/373.91 349.22/385.89 326.38/360.65 351.59/388.51 357.45/394.98 356.16/393.56 328.83/363.36 316.85/350.12 365.24/403.59 349.22/385.89 375.35/414.76 330.31/364.99 341.42/377.27 351.59/388.51 349.22/385.89 326.84/361.16 349.84/386.57 362.61/400.68 320.32/353.95 331.76/366.59 345.36/381.62 705.46/779.53 705.46/779.53 363.44/401.60 365.24/403.59 374.60/413.93 359.63/397.39 341.42/377.27 346.67/383.07 346.67/383.07 342.47/378.43 405.82/448.43 320.32/353.95 326.38/360.65 334.94/370.11 330.31/364.99';
eq(P.TABLA.map(o=>o.antes.toFixed(2)+'/'+o.nuevo.toFixed(2)),['315.04/348.12',...PDF.split(' ')],'los 62 montos publicados de los dos años');
const nombreDe=no=>P.TABLA[no].nombre;eq([1,3,6,7,11,16,17,25,29,40,42,52,59].map(no=>nombreDe(no).split(/[ (,]/)[0]),['Albañilería','Buldózer','Carpintero','Carpintero','Construcción','Chofer','Chofer','Encargado','Herrería','Pintor','Plomero','Soldador','Velador'],'cada número con su oficio');
ok(P.TABLA.slice(1).every(o=>Math.abs(o.nuevo-Math.round(o.antes*110.5)/100)<.011&&o.antes>P.TABLA[0].antes&&o.nuevo>P.TABLA[0].nuevo),'cada oficio sube 10.5 % y está sobre el mínimo general');
ok(P.TABLA.every(o=>Object.isFrozen(o)),'los montos oficiales no se modifican al usar la pantalla');

/* ---------- Oficio de cada puesto ---------- */
const of=(p,g)=>{const r=P.oficioDe(nm(p),g);return [r.oficio.no,r.dudoso];};
eq(['OFICIAL ALBAÑIL','Oficial  albañil ','OFICIAL CARPINTERO','OFICIAL YESERO','OFICIAL ELECTRICISTA','OFICIAL PLOMERO','OFICIAL PINTOR','SOLDADOR','ALMACENISTA','CHOFER DE OBRA'].map(p=>of(p)),[1,1,6,11,21,42,40,52,25,17].map(x=>[x,false]),'puestos con oficio directo, sin importar acentos, espacios o mayúsculas');
const MAPA={1:['OFICIAL ALBAÑIL','OFICIAL FIERRERO?'],3:['OPERADOR DE EXCAVADORA?','OPERADOR DE RETROEXCAVADORA?','OPERADOR DE RETRO?','OPERADOR DE MAQUINARIA?','OPERADOR MAQUINARIA?','OPERADOR DE MOTOCONFORMADORA?','OPERADOR DE VIBROCOMPACTADOR?','OPERADOR DE VIBROCOMPACTADORA?','OPERADOR DE MANIPULADOR?'],
 6:['OFICIAL CARPINTERO','OFICIAL MOLDERO?'],7:['INSTALADOR DE PUERTAS DE MADERA?'],10:['OFICIAL COLOCADOR DE PISO'],11:['OFICIAL YESERO'],16:['OPERADOR DE PIPA DE AGUA?','OPERADOR DE TRANSPORTE?'],17:['CHOFER DE OBRA'],21:['OFICIAL ELECTRICISTA'],25:['ALMACENISTA'],29:['INSTALADOR DE PUERTAS Y VENTANAS?'],
 34:['OPERADOR DE TRACTOR?'],40:['OFICIAL PINTOR','APLICADOR DE IMPERMEABILIZANTE?'],42:['OFICIAL PLOMERO','PLOMERO'],51:['AUXILIAR ADMINISTRATIVO?'],52:['SOLDADOR'],59:['VIGILANTE?','VELADOR'],
 0:['CABO DE OFICIOS','AYUDANTE ALBAÑIL','AYUDANTE FIERRERO','AYUDANTE YESERO','AYUDANTE GENERAL','RESIDENTE','RESIDENTE DE OBRA','PERSONAL DE LIMPIEZA','ADMINISTRATIVO','CONTADOR','ABOGADA','ARQUITECTO','SUBGERENTE','VENTAS','AUXILIAR DE OBRA','DIRECTOR ADMINISTRATIVO','GERENTE DE RECURSOS HUMANOS']};
for(const [no,ps] of Object.entries(MAPA))for(const x of ps){const p=x.replace('?',''),d=x!==p,o=P.oficioDe(nm(p));eq([p,o.oficio.no,o.dudoso,!!o.nota||!d],[p,Number(no),d,true],p+': oficio propuesto'+(d?', por confirmar y con su explicación':''));}
ok(/armar, cortar y doblar varilla/.test(P.oficioDe('OFICIAL FIERRERO').nota),'el fierrero se propone como Albañilería, cuya definición oficial incluye la varilla');
eq(of('BUZO'),[0,true],'un puesto nuevo que nadie ha clasificado se compara con el mínimo general y pide confirmación');
eq([of('OFICIAL FIERRERO',{'OFICIAL FIERRERO':0}),of('OFICIAL FIERRERO',{'OFICIAL FIERRERO':29}),of('OFICIAL ALBAÑIL',{'OFICIAL ALBANIL':7}),of('OFICIAL FIERRERO',{'OFICIAL FIERRERO':99})],[[0,false],[29,false],[7,false],[1,true]],'lo guardado manda y deja de estar por confirmar; un número que no existe se ignora');
{const cat=['AYUDANTE ALBAÑIL','RESIDENTE DE OBRA','OPERADOR DE EXCAVADORA','OFICIAL ALBAÑIL','OFICIAL FIERRERO','OFICIAL CARPINTERO','CABO DE OFICIOS','OPERADOR DE PIPA DE AGUA','OPERADOR DE VIBROCOMPACTADORA','OPERADOR DE MOTOCONFORMADORA','OPERADOR DE TRANSPORTE','OFICIAL PLOMERO','ALMACENISTA','PERSONAL DE LIMPIEZA','OFICIAL ELECTRICISTA','OFICIAL YESERO','AYUDANTE GENERAL','OPERADOR DE MANIPULADOR','OPERADOR MAQUINARIA','OFICIAL PINTOR','AUXILIAR DE OBRA','SOLDADOR'];
 ok(cat.every(p=>!/sin oficio asignado/.test(P.oficioDe(nm(p)).nota)),'todo el catálogo NOI tiene oficio propuesto');}

/* ---------- Cálculo ---------- */
const gente=(...xs)=>xs.map(([puesto,sd],i)=>({id:'i'+i,puesto,sd})),uno=(p,sd,x=0,g)=>{const f=P.comparar(gente([p,sd]),{extra:()=>x,guardados:g}).filas[0],q=f.personas[0];return [q.nuevo,q.aumento,q.sube,q.debe,q.porConfirmar,q.debajoHoy];};
eq(uno('OFICIAL ALBAÑIL',362),[401.6,39.6,true,true,false,true],'albañil: sube a la tabla y hoy ya está debajo de la de 2026');
eq([uno('OFICIAL ALBAÑIL',373.44,10),uno('OFICIAL ALBAÑIL',373.44,20),uno('OFICIAL ALBAÑIL',373.44,30)].map(x=>x.slice(0,2)),[[411.6,38.16],[421.6,48.16],[431.6,58.16]],'$10, $20 y $30 arriba de la tabla, no arriba de lo que gana');
eq([uno('OFICIAL ALBAÑIL',401.6),uno('OFICIAL ALBAÑIL',420,10),uno('OFICIAL ALBAÑIL',420,20)],[[401.6,0,false,false,false,false],[420,0,false,false,false,false],[421.6,1.6,true,false,false,false]],'justo en la tabla no sube; a nadie se le baja; con más extra sí le alcanza');
eq([uno('OFICIAL FIERRERO',362),uno('OFICIAL FIERRERO',334.97),uno('OFICIAL FIERRERO',362,0,{'OFICIAL FIERRERO':0}),uno('OFICIAL FIERRERO',362,0,{'OFICIAL FIERRERO':29})],
 [[401.6,39.6,true,false,true,false],[401.6,66.63,true,true,false,false],[362,0,false,false,false,false],[388.51,26.51,true,true,false,false]],'fierrero: depende del oficio salvo que ya esté bajo el mínimo general; al confirmarlo se resuelve');
eq([uno('ALMACENISTA',331.76)[5],uno('OFICIAL FIERRERO',401.6)[4],uno('OFICIAL FIERRERO',348.12)[4],uno('OFICIAL FIERRERO',348.12)[3],uno('ALMACENISTA',366.59)[3]],[false,false,true,false,false],'justo en el monto de la tabla: cumple');
eq(uno('AYUDANTE GENERAL','329'),[348.12,19.12,true,true,false,false],'el salario puede llegar como texto');
eq([uno('OFICIAL ALBAÑIL',null),uno('OFICIAL ALBAÑIL',0)],Array(2).fill([401.6,null,false,false,false,false]),'sin salario capturado: no se inventa un aumento');
{const r=P.comparar(gente(['OFICIAL ALBAÑIL',362],['oficial albañil ',399],['AYUDANTE GENERAL',329],['ARQUITECTO',801],[null,500],['OFICIAL ALBAÑIL',null]),{tabulador:{'OFICIAL ALBAÑIL':362,'CABO DE OFICIOS':340},sinGente:['OFICIAL ALBAÑIL','CABO DE OFICIOS','']});
 eq(r.filas.map(f=>[f.puesto,f.n,f.suben,f.tabulador]),[['OFICIAL ALBAÑIL',3,2,362],['ARQUITECTO',1,0,null],['AYUDANTE GENERAL',1,1,null],['SIN PUESTO',1,0,null],['CABO DE OFICIOS',0,0,340]],'agrupa el mismo puesto, primero el que tiene más empleados, y al final los que no tienen');
 const a=r.filas[0],cabo=r.filas[4],arq=r.filas[1];
 eq([a.pagamos,a.nuevos,a.aumentos.map(x=>x.toFixed(1)),a.semana,a.sinSalario],[[362,399],[401.6,401.6],['0.7','10.9'],295.4,1],'rango de lo que se paga, de lo que quedaría y del % de aumento; costo por semana');
 eq([cabo.nuevos,cabo.aumentos.map(x=>x.toFixed(2)),cabo.pagamos,arq.nuevos,arq.aumentos],[[348.12,348.12],['2.39'],null,[801,801],null].map((x,i)=>i===1?['2.39','2.39']:x),'sin empleados se compara el tabulador; quien gana más conserva su salario');
 eq([r.total.n,r.total.suben,r.total.deben,r.total.sinSalario,r.total.dia,r.total.semana,r.total.pct.toFixed(4)],[6,3,3,1,61.32,429.24,((362+399+329+61.32)/(362+399+329)*100-100).toFixed(4)],'totales: el promedio se pesa por lo que gana cada quien y sólo cuenta a los que suben');
 const o=P.porOficio(r.filas);eq([o.length,o[0].n,o[0].puestos,o[1].n,o[2].n,o[1].pct.toFixed(1)],[62,3,['ARQUITECTO','AYUDANTE GENERAL','SIN PUESTO (por confirmar)'],3,0,'10.5'],'tabla completa con nuestros empleados en cada oficio');}
{const x={a:10,b:0,c:30},r=P.comparar([['a',362],['b',362],['c',362]].map(([id,sd])=>({id,sd,puesto:'OFICIAL PLOMERO'})),{extra:id=>x[id]}).filas[0];
 eq([r.extras,r.nuevos,r.personas.map(p=>p.nuevo)],[[0,10,30],[386.57,416.57],[396.57,386.57,416.57]],'sólo a algunos: cada persona con su propio monto');}

/* ---------- Pantalla ---------- */
const w=(id,obra_id,puesto,sd,mas={})=>({id,obra_id,no_trab:Number(id.slice(1)),primer_apellido:'APELLIDO',segundo_apellido:'',nombres:'PERSONA '+id,puesto,sd,estatus:'ACTIVO',eliminado:false,...mas});
base.trabajadores=[w('w1','A','OFICIAL ALBAÑIL',362),w('w2','A','OFICIAL ALBAÑIL',420),w('w3','B','OFICIAL ALBAÑIL',373.44),w('w4','B','OFICIAL FIERRERO',362),w('w5','J','AYUDANTE GENERAL',329),w('w6','J','ARQUITECTO',801),
 w('w7','A','OFICIAL ALBAÑIL',362,{estatus:'PENDIENTE'}),w('w8','A','OFICIAL ALBAÑIL',300,{estatus:'BAJA'}),w('w9','A','OFICIAL ALBAÑIL',300,{eliminado:true}),w('w10','B','AYUDANTE GENERAL',400,{nombres:'<b>X</b>'}),w('w11','B','OFICIAL FIERRERO',362,{estatus:'PENDIENTE'}),w('w12','A','SOLDADOR',null)];
c.CFGEMP={tabulador:{'OFICIAL ALBAÑIL':362,'CABO DE OFICIOS':340}};
const texto=x=>String(x?.textContent||'').replace(/\s+/g,' ').trim(),filas=()=>[...document.querySelectorAll('#cmp-tabla table.cmp > tbody > tr:not(.cmp-detalle)')].map(tr=>[...tr.children].map(texto)),fila=p=>filas().find(f=>f[0].includes(p));
const disparar=(x,tipo)=>{const e=new ventana.Event(tipo,{bubbles:true});x.dispatchEvent(e);return new Promise(r=>setImmediate(()=>setImmediate(r)));};
const elegir=(s,v)=>{for(const o of s.querySelectorAll('option')){if(o.getAttribute('value')===v)o.setAttribute('selected','');else o.removeAttribute('selected');}Object.defineProperty(s,'value',{value:v,configurable:true});return disparar(s,'change');};
const marcar=x=>{x.checked=true;return disparar(x,'change');},q=s=>document.querySelector(s),clic=x=>disparar(x,'click');
const global=()=>[...document.querySelectorAll('input[name="cmp-extra"]')].filter(r=>r.checked).map(r=>r.value),datos=()=>[...document.querySelectorAll('.cmp-stats .stat')].map(texto);
(async()=>{
 falla={message:'sin red'};await P.abrir();ok(/No se pudo consultar: sin red/.test(texto($('cmp-estado')))&&$('cmp-estado').getAttribute('role')==='alert'&&$('cmp-tabla').innerHTML==='','si no se puede leer, lo dice y no muestra una comparación vacía');
 falla=null;await clic(q('[data-cmp="reintentar"]'));
 eq(filas().map(f=>[f[0],f[1]]),[['OFICIAL ALBAÑIL Albañilería, oficial de (No. 1)','3'],['AYUDANTE GENERAL Salario mínimo general','2'],['ARQUITECTO Salario mínimo general','1'],['OFICIAL FIERRERO Albañilería, oficial de (No. 1) · por confirmar','1'],['SOLDADOR Soldador(a) con soplete o con arco eléctrico (No. 52)','1']],'sólo activos: ni bajas, ni eliminados, ni pendientes');
 eq(fila('OFICIAL ALBAÑIL').slice(2,6).concat(fila('OFICIAL ALBAÑIL').slice(7)),['$362.00 – $420.00','$363.44','$401.60','10.5 %','$401.60 – $420.00','7.5 – 10.9 %','2 de 3'],'lo que se paga, la tabla de los dos años, lo que quedaría, el % y cuántos suben');
 eq(fila('ARQUITECTO').slice(7),['$801.00','Ya cumple','0 de 1'],'quien gana más se queda igual');
 eq(fila('SOLDADOR').slice(2,3).concat(fila('SOLDADOR').slice(7)),['—','$397.39','—','0 de 1'],'sin salario capturado no dice que ya cumple');
 eq(datos(),['8Empleados activos','3Deben subir en 2027','1Más si se confirma su oficio','8.9 %Aumento promedio · 4 suben','$885.36Más por semana, sólo salario','1Hoy bajo la tabla 2026'],'totales de arriba');
 ok(/no cambia ningún salario/.test(texto(q('.cmp-pie'))),'deja claro que es una simulación');
 ok(/Falta capturar el salario mínimo 2027 \(\$348\.12\)/.test(texto($('cmp-avisos'))),'avisa que falta el mínimo 2027 en Valores fiscales');await clic(q('[data-cmp="valores"]'));eq(abiertoVF,1,'y lleva a capturarlo');
 ok(/1 empleado no tiene salario diario capturado.*No se cuentan 2 altas pendientes; 2 entrarían/.test(texto(q('.cmp-notas')))&&/OFICIAL FIERRERO \(1\)/.test(texto(q('.cmp-notas'))),'notas de pendientes y de puestos por confirmar');
 ok(texto($('cmp-centro')).includes('Todo Grupo JIRE')&&!texto($('cmp-centro')).includes('OBRA CERRADA'),'filtro por empresa y centro, sin los centros cerrados');

 eq(global(),['0'],'de inicio, lo que marca la tabla');await marcar(q('input[name="cmp-extra"][value="20"]'));
 eq([global(),fila('OFICIAL ALBAÑIL')[7],fila('AYUDANTE')[7],fila('FIERRERO')[7],fila('OFICIAL ALBAÑIL')[9]],[['20'],'$421.60','$368.12 – $400.00','$421.60','3 de 3'],'$20 a todos: también alcanza a quien ganaba $420');
 await elegir(q('select[data-cmp="puesto"][data-clave="OFICIAL ALBANIL"]'),'30');
 eq([global(),fila('OFICIAL ALBAÑIL')[7],fila('AYUDANTE')[7]],[[],'$431.60','$368.12 – $400.00'],'$30 sólo a un puesto: los demás siguen igual y arriba ya no hay un monto para todos');
 await marcar(q('input[name="cmp-extra"][value="0"]'));eq([global(),fila('OFICIAL ALBAÑIL')[7]],[['0'],'$401.60 – $420.00'],'elegir un monto para todos reemplaza los anteriores');
 await clic(q('button[data-cmp="abrir"][data-clave="OFICIAL ALBANIL"]'));eq([q('.cmp-puesto').getAttribute('aria-expanded'),document.querySelectorAll('.cmp-detalle select[data-cmp="persona"]').length],['true',3],'al abrir el puesto salen sus empleados');
 ok(/Tabulador para altas nuevas: \$362\.00, menos que los \$401\.60/.test(texto(q('.cmp-detalle'))),'avisa que el tabulador también queda debajo');
 await elegir(q('select[data-cmp="persona"][data-id="w1"]'),'10');
 {const f=fila('OFICIAL ALBAÑIL');eq([f[7],texto(q('select[data-cmp="puesto"][data-clave="OFICIAL ALBANIL"] option[selected]')),[...document.querySelectorAll('.cmp-detalle table tbody tr')].map(tr=>texto(tr.children[5]))],['$401.60 – $420.00','Varios',['$411.60','$401.60','$420.00']],'$10 sólo a una persona');}
 $('cmp-tabla').scrollTop=500;await elegir($('cmp-centro'),'E:JIRE');eq([filas().map(f=>f[1]),$('cmp-tabla').scrollTop],[['1','1'],0],'filtro por empresa, desde el primer puesto');await marcar(q('input[name="cmp-extra"][value="30"]'));
 await elegir($('cmp-centro'),'');eq([fila('AYUDANTE')[7],fila('OFICIAL ALBAÑIL')[7],fila('FIERRERO')[7]],['$378.12 – $400.00','$401.60 – $420.00','$401.60'],'con un filtro puesto, «a todos» sólo toca a los que se ven');
 await elegir($('cmp-centro'),'B');eq(filas().map(f=>f[0].split(' ')[0]+f[1]),['AYUDANTE1','OFICIAL1','OFICIAL1'],'filtro por centro');
 await elegir(q('select[data-cmp="puesto"][data-clave="OFICIAL ALBANIL"]'),'30');eq([fila('OFICIAL ALBAÑIL')[7],texto(q('select[data-cmp="puesto"][data-clave="OFICIAL ALBANIL"] option[selected]'))],['$431.60','+$30'],'monto a un puesto dentro de un centro');
 await elegir($('cmp-centro'),'A');eq(fila('OFICIAL ALBAÑIL')[7],'$411.60 – $420.00','no toca a los de otros centros, que conservan lo suyo');
 await marcar($('cmp-vacios'));await elegir($('cmp-centro'),'J');await marcar($('cmp-vacios'));$('cmp-vacios').checked=false;await disparar($('cmp-vacios'),'change');await marcar(q('input[name="cmp-extra"][value="20"]'));await elegir($('cmp-centro'),'B');await marcar($('cmp-vacios'));eq(fila('CABO DE OFICIOS')[7],'$348.12','ni a los puestos sin empleados que no se veían');
 $('cmp-vacios').checked=false;await disparar($('cmp-vacios'),'change');await elegir($('cmp-centro'),'');
 await marcar(q('input[name="cmp-extra"][value="0"]'));

 await marcar($('cmp-vacios'));eq([fila('CABO DE OFICIOS').slice(1,3),fila('CABO DE OFICIOS').slice(7),fila('PIPA').slice(1,3)],[['0','$340.00 tabulador'],['$348.12','2.4 %','—'],['0','—']],'puestos sin empleados: se compara su tabulador');
 c.vip=false;await clic(q('button[data-cmp="abrir"][data-clave="OFICIAL FIERRERO"]'));
 eq([texto(q('[data-cmp="guardar"]')||{}),texto(q('select[data-cmp="oficio"] option[selected]')).slice(0,14)],['','1. Albañilería'],'muestra el oficio propuesto; sin acceso total no se confirma');await elegir(q('select[data-cmp="oficio"][data-clave="OFICIAL FIERRERO"]'),'0');
 ok(!q('[data-cmp="guardar"]')&&/cuenta con acceso total/.test(texto($('cmp-tabla')))&&escrito.length===0,'sin acceso total puede ver el efecto pero no guardarlo');eq([fila('FIERRERO')[7],fila('FIERRERO')[9]],['$362.00','0 de 1'],'con el mínimo general el fierrero ya cumple');
 ok(/· sin guardar$/.test(fila('FIERRERO')[0])&&/Oficio sin guardar: OFICIAL FIERRERO\. Sólo tú/.test(texto(q('.cmp-notas'))),'un oficio elegido y no guardado se distingue de uno confirmado');
 c.vip=true;await elegir(q('select[data-cmp="oficio"][data-clave="OFICIAL FIERRERO"]'),'29');eq(texto(q('[data-cmp="guardar"]')),'Guardar oficio','con acceso total se puede guardar otro');
 rechazo={code:'42501',message:'sin permiso'};await clic(q('[data-cmp="guardar"]'));rechazo=null;ok(/^sin permiso$/.test(avisos.at(-1)[1])&&!q('[data-cmp="guardar"]').hasAttribute('aria-disabled')&&!escrito.length,'si la base lo rechaza, muestra el motivo y se puede repetir');await clic(q('[data-cmp="guardar"]'));
 eq(escrito,[['insert',{clave:'conasami_puestos',valor:{v:1,puestos:{'OFICIAL FIERRERO':29}}}]],'guarda sólo el oficio del puesto');ok(!/por confirmar/.test(fila('FIERRERO')[0])&&!q('[data-cmp="guardar"]'),'y deja de estar por confirmar');
 base.config[0].valor={v:5,puestos:{'OFICIAL FIERRERO':29,VIGILANTE:59}};
 await elegir(q('select[data-cmp="oficio"][data-clave="OFICIAL ALBANIL"]'),'7');await clic(q('[data-cmp="guardar"]'));eq(escrito.at(-1),['update',{valor:{v:6,puestos:{'OFICIAL FIERRERO':29,VIGILANTE:59,'OFICIAL ALBANIL':7}}}],'conserva lo que otra persona guardó mientras tanto');
 await elegir(q('select[data-cmp="oficio"][data-clave="OFICIAL ALBANIL"]'),'1');choque=()=>{const v=base.config[0].valor;base.config[0].valor={v:v.v+1,puestos:{...v.puestos,'OFICIAL PINTOR':0}};};await clic(q('[data-cmp="guardar"]'));ok(/al mismo tiempo/.test(avisos.at(-1)[1])&&escrito.length===2&&!q('[data-cmp="guardar"]').hasAttribute('aria-disabled'),'dos guardados simultáneos: avisa y se puede repetir');
 await clic(q('[data-cmp="guardar"]'));eq(base.config[0].valor,{v:8,puestos:{'OFICIAL FIERRERO':29,VIGILANTE:59,'OFICIAL ALBANIL':1,'OFICIAL PINTOR':0}},'al repetir se guarda sin borrar lo de la otra persona');
 base.config[0].valor={v:9,puestos:{...base.config[0].valor.puestos,'OFICIAL FIERRERO':0}};await elegir(q('select[data-cmp="oficio"][data-clave="OFICIAL FIERRERO"]'),'1');await clic(q('[data-cmp="guardar"]'));
 ok(/Otra persona ya le asignó «Salario mínimo general»/.test(avisos.at(-1)[1])&&base.config[0].valor.v===9,'si otra persona ya resolvió ese puesto, avisa en vez de escribir encima');await clic(q('[data-cmp="guardar"]'));eq([base.config[0].valor.v,base.config[0].valor.puestos['OFICIAL FIERRERO']],[10,1],'y sólo lo cambia si se insiste');
 {const p=(async()=>{const b=q('select[data-cmp="oficio"][data-clave="OFICIAL FIERRERO"]');await elegir(b,'0');const g=clic(q('[data-cmp="guardar"]'));elegir(q('select[data-cmp="oficio"][data-clave="OFICIAL FIERRERO"]'),'29');await g;await new Promise(r=>setTimeout(r,5));})();await p;ok(/No\. 29\) · sin guardar/.test(fila('FIERRERO')[0])&&base.config[0].valor.puestos['OFICIAL FIERRERO']===0,'lo que se elige mientras se guarda no se pierde');}
 {const o=q('select[data-cmp="oficio"][data-clave="OFICIAL FIERRERO"]'),resto=()=>o.closest('.cmp-detalle').querySelector('.cmp-resto');let foco=o;Object.defineProperty(document,'activeElement',{configurable:true,get:()=>foco});await elegir(o,'3');ok(o.isConnected&&o===q('select[data-cmp="oficio"][data-clave="OFICIAL FIERRERO"]')&&/No\. 3\) · sin guardar/.test(fila('FIERRERO')[0])&&texto(resto().querySelector('td b'))==='$420.72','al cambiar el oficio la lista sigue siendo la misma (se puede teclear 34) y lo demás ya cambió');
  await elegir(o,'34');eq([fila('FIERRERO')[7],texto(resto().querySelector('td b'))],['$403.59','$403.59'],'con el segundo dígito');
  {const todo=()=>($('cmp-stats').innerHTML+$('cmp-tabla').innerHTML).replace(/ selected(="")?/g,''),parcial=todo();foco=document.body;await clic(q('button[data-cmp="abrir"][data-clave="AYUDANTE GENERAL"]'));await clic(q('button[data-cmp="abrir"][data-clave="AYUDANTE GENERAL"]'));eq(todo(),parcial,'y todo lo que se ve queda igual que al rehacer la pantalla completa');}
  await clic(q('[data-cmp="guardar"]'));eq(base.config[0].valor.puestos['OFICIAL FIERRERO'],34,'y guarda ese número');}
 {const boton=()=>q('[data-cmp="guardar"]');await elegir(q('select[data-cmp="oficio"][data-clave="OFICIAL FIERRERO"]'),'1');const antes=base.config[0].valor.v,g=boton().closest('#cmp-root').onclick({target:boton()});eq([texto(boton()),boton().getAttribute('aria-disabled')],['Guardando…','true'],'mientras guarda, el botón lo dice');
  marcar(q('input[name="cmp-extra"][value="10"]'));eq(texto(boton()),'Guardando…','aunque la tabla se rehaga');$('cmp-root').onclick({target:boton()});await g;await new Promise(r=>setTimeout(r,20));eq([base.config[0].valor.v,!!boton(),avisos.at(-1)[0]],[antes+1,false,'ok'],'un segundo clic no guarda dos veces ni da un error falso');await marcar(q('input[name="cmp-extra"][value="0"]'));}
 await elegir(q('select[data-cmp="oficio"][data-clave="OFICIAL FIERRERO"]'),'7');base.config[0].valor={v:base.config[0].valor.v+1,puestos:{...base.config[0].valor.puestos,'OFICIAL FIERRERO':29}};await P.abrir();ok(/No\. 7\) · sin guardar/.test(fila('FIERRERO')[0]),'al reabrir conserva lo elegido');
 {const v=base.config[0].valor.v;await clic(q('[data-cmp="guardar"]'));ok(/ya le asignó «Herrería/.test(avisos.at(-1)[1])&&base.config[0].valor.v===v,'aunque ya se haya leído lo de la otra persona, avisa antes de cambiarlo');await clic(q('[data-cmp="guardar"]'));eq([base.config[0].valor.v,base.config[0].valor.puestos['OFICIAL FIERRERO']],[v+1,7],'y si se insiste, lo cambia');
  const viejo=plano(base.config[0]);viejo.valor.v--;viejo.valor.puestos['OFICIAL FIERRERO']=29;const real=base.config;base.config=[viejo];await P.abrir();base.config=real;ok(/No\. 7\)$/.test(fila('FIERRERO')[0]),'una lectura atrasada no borra lo recién guardado');}
 {const lista=()=>q('select[data-cmp="oficio"][data-clave="OFICIAL FIERRERO"]'),otra=no=>{const v=base.config[0].valor;base.config[0].valor={v:v.v+1,puestos:{...v.puestos,'OFICIAL FIERRERO':no}};};
  await elegir(lista(),'29');otra(29);await P.abrir();ok(/No\. 29\)$/.test(fila('FIERRERO')[0]),'si la otra persona guardó lo mismo, ya no es una elección propia');otra(3);await P.abrir();ok(/No\. 3\)$/.test(fila('FIERRERO')[0]),'y si luego lo corrige, se ve su corrección');
  await elegir(lista(),'34');await elegir(lista(),'3');otra(7);await P.abrir();ok(/No\. 7\)$/.test(fila('FIERRERO')[0]),'volver al oficio guardado no deja una elección escondida');}
 if(!$('cmp-vacios').hasAttribute('checked'))await marcar($('cmp-vacios'));ok($('cmp-vacios').hasAttribute('checked'),'con los puestos sin empleados a la vista');await elegir(q('select[data-cmp="oficio"][data-clave="OFICIAL FIERRERO"]'),'29');ok(/sin guardar/.test(fila('FIERRERO')[0]),'y un oficio sin guardar');await elegir($('cmp-centro'),'B');
 base.config=[{clave:'conasami_puestos',valor:{v:50,puestos:{VIGILANTE:59}}}];c.USER={id:'u2'};await P.abrir();eq(plano(c.CFGEMP.conasami_puestos),{v:50,puestos:{VIGILANTE:59}},'al abrir lee lo último que se guardó');eq([fila('FIERRERO')[0].endsWith('(No. 1) · por confirmar'),q('.cmp-detalle'),$('cmp-vacios').hasAttribute('checked'),global(),datos()[0]],[true,null,false,['0'],'8Empleados activos'],'otra cuenta no hereda oficio, detalle, montos ni centro');
 await clic(q('button[data-cmp="abrir"][data-clave="OFICIAL FIERRERO"]'));eq(texto(q('[data-cmp="guardar"]')),'Confirmar oficio','con acceso total se confirma el propuesto sin cambiarlo');
 await marcar($('cmp-vacios'));

 await marcar(q('input[name="cmp-vista"][value="tabla"]'));{const f=filas();eq([f.length,f[0].slice(1,6),f[1].slice(5),f[52].slice(4),f[29].slice(4)],[62,['Salario mínimo general','$315.04','$348.12','10.5 %','3'],['4','OFICIAL ALBAÑIL, OFICIAL FIERRERO (por confirmar)'],['10.5 %','1','SOLDADOR'],['10.5 %','—','']],'tabla CONASAMI completa con nuestros empleados');ok($('cmp-arriba').hidden,'sin los montos de simulación, que ahí no aplican');}
 await marcar(q('input[name="cmp-vista"][value="puestos"]'));
 fiscal={valor:348.12};await marcar(q('input[name="cmp-extra"][value="10"]'));eq($('cmp-avisos').innerHTML,'','con el mínimo 2027 bien capturado no hay aviso');fiscal={valor:350};hoy='2027-01-02';await elegir($('cmp-centro'),'');ok(/es \$350\.00 y la tabla oficial marca \$348\.12/.test(texto($('cmp-avisos'))),'si se capturó otro monto, avisa');ok(!datos().some(d=>/2026/.test(d)),'en 2027 ya no se compara con la tabla de 2026');
 ok(!$('cmp-tabla').innerHTML.includes('<b>X</b>'),'los nombres se muestran como texto');

 await clic(q('button[data-cmp="abrir"][data-clave="AYUDANTE GENERAL"]'));ok($('cmp-tabla').innerHTML.includes('&lt;b&gt;X'),'también dentro del detalle');
 $('cmp-excel').onclick();await new Promise(r=>setTimeout(r,5));const [wb,nombre]=libros[0];
 eq([nombre,wb.SheetNames,[...wb.__auditObraIds].sort()],['COMPARADOR_SALARIOS_2027_TODOS_LOS_CENTROS_2027-01-02.xlsx',['Comparativo','Empleados','Tabla CONASAMI'],['A','B','J']],'Excel con tres hojas y los centros que contiene, para el registro de descargas');
 const H=k=>wb.Sheets[k].rows,emp=H('Empleados').find(r=>r[2]===1),alb=H('Comparativo').find(r=>r[0]==='OFICIAL ALBAÑIL');
 eq([emp.slice(6,11),emp[12],Math.round(emp[11]*1e4)],[[362,401.6,10,411.6,49.6],'SÍ',1370],'cada empleado con lo que se paga, la tabla, el extra elegido y el resultado, como números');
 const m=x=>typeof x==='number'&&x<1&&x>0?Math.round(x*1e4)+' diezmilésimos':x,com=k=>H('Comparativo').find(r=>r[0]===k).map(m);
 eq(alb.map(m),['OFICIAL ALBAÑIL','Albañilería, oficial de (No. 1)',3,362,420,362,363.44,401.6,'1050 diezmilésimos',10,411.6,420,'1022 diezmilésimos','1370 diezmilésimos',2,614.32,''],'y el comparativo con lo mismo que la pantalla');
 eq(H('Comparativo').at(-1).map(m),['TOTAL','',8,'','','','','','','','','','PROMEDIO','1167 diezmilésimos',4,1165.36,''],'totales: suben 4, no sólo los 3 que ya es seguro que deben subir');
 ok(/^POR CONFIRMAR\. La tabla no trae «fierrero»/.test(com('OFICIAL FIERRERO')[16]),'marca los oficios por confirmar');eq(com('ARQUITECTO').slice(12,15),[0,0,0],'quien ya cumple: 0 %');eq([com('SOLDADOR').slice(12,15),com('OPERADOR DE PIPA DE AGUA').slice(12,15)],[['','',0],['','',0]],'sin salario ni tabulador se deja vacío, no 0 %');
 eq([H('Empleados').find(r=>r[4]==='SOLDADOR').slice(12),H('Empleados').find(r=>r[4]==='OFICIAL FIERRERO').slice(12)],[['SIN SALARIO',''],['SÍ','OFICIO POR CONFIRMAR']],'y cada empleado con su aviso');
 for(const [k,xs] of [['Comparativo',[8,12,13]],['Empleados',[11]],['Tabla CONASAMI',[4]]])for(const x of xs)eq(wb.Sheets[k]['3,'+x].s.numFmt,'0.0%',k+': la columna '+(x+1)+' es porcentaje');eq([wb.Sheets.Comparativo['3,7'].s.numFmt,wb.Sheets.Empleados['3,9'].s.numFmt].every(x=>/\$/.test(x)),true,'y los salarios, pesos');
 eq(H('Tabla CONASAMI')[4].map(m),[1,'Albañilería, oficial de',363.44,401.6,'1050 diezmilésimos',4,'OFICIAL ALBAÑIL, OFICIAL FIERRERO (por confirmar)'],'la tabla oficial con nuestros empleados');
 eq([H('Empleados').length,H('Tabla CONASAMI').length,wb.__empresaPorHoja],[3+8,3+62,undefined],'todos los renglones; con todos los centros no se fuerza una empresa');
 for(const k of wb.SheetNames)ok(H(k).slice(2).every(r=>r.length===H(k)[2].length),k+': cada renglón tiene las columnas de su encabezado');
 falla=Error('no se registró');$('cmp-excel').onclick();await new Promise(r=>setTimeout(r,5));ok(/no se registró/.test(avisos.at(-1)[1])&&!$('cmp-excel').disabled&&libros.length===1,'si la descarga falla, lo dice y se puede repetir');falla=null;
 for(const [f,e] of [['E:JIRE','JIRE'],['A','PLATINUM']]){await elegir($('cmp-centro'),f);const w=P.libro();eq([Object.keys(w.__empresaPorHoja),[...new Set(Object.values(w.__empresaPorHoja))]],[w.SheetNames,[e]],'con '+f+' el Excel lleva el logo de '+e);}
 {const t=base.trabajadores;base.trabajadores=t.filter(w=>w.obra_id!=='J');await P.abrir();const con=[];for(const f of ['J','E:JIRE']){await elegir($('cmp-centro'),f);con.push([...P.libro().__auditObraIds].sort());}eq(con,[['J'],['J','X']],'sin empleados, el registro de descargas lleva el centro elegido');base.trabajadores=t;await elegir($('cmp-centro'),'');await P.abrir();}
 await elegir($('cmp-centro'),'');await elegir(q('select[data-cmp="oficio"][data-clave="OFICIAL FIERRERO"]'),'0');
 {const w=P.libro();eq([w.Sheets.Comparativo.rows.find(r=>r[0]==='OFICIAL FIERRERO')[16],w.Sheets.Empleados.rows.find(r=>r[4]==='OFICIAL FIERRERO')[13],/OFICIAL FIERRERO \(sin guardar\)/.test(w.Sheets['Tabla CONASAMI'].rows[3][6])],['OFICIO SIN GUARDAR','OFICIO SIN GUARDAR',true],'el Excel no hace pasar por confirmado un oficio sin guardar');}

 {const p=P.abrir();ok(['cmp-centro','cmp-ver','cmp-arriba','cmp-excel'].every(k=>$(k).hasAttribute('disabled')),'mientras consulta no se puede elegir nada');await p;ok(['cmp-centro','cmp-ver','cmp-arriba','cmp-excel'].every(k=>$(k).disabled===false),'y al terminar sí');}
 {const p=P.abrir();q('#cmp-root').remove();await p;ok(!q('#cmp-tabla'),'cerrar antes de que termine la lectura no deja errores');}
 await P.abrir();eq([global(),$('cmp-vacios').hasAttribute('checked')],[['10'],true],'al volver a abrir se conserva la simulación');
 c.USER={id:'otra'};await P.abrir();eq([global(),!!q('.cmp-detalle')],[['0'],false],'otra cuenta empieza de cero');
 ok(!/\.from\('trabajadores'\)[^;]*\.(update|insert|upsert|delete)\(/.test(fuente)&&!/\brpc\(/.test(fuente)&&escrito.every(e=>JSON.stringify(e).includes('puestos')),'el comparador nunca escribe salarios');
 console.log('PASS comparador de salarios: '+n+' comprobaciones');
})().catch(e=>{console.error(e);process.exit(1);});
