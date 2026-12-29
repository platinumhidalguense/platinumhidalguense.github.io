// Ajuste de salarios (116): la página publicada en Chromium con base simulada y personas ficticias. Los montos esperados vienen de
// las tablas de CONASAMI (2026 y 2027) y del ejemplo «IncrementoSalario.txt» que instala NOI 11, no del módulo.
'use strict';
const assert=require('node:assert/strict'),S=require('./soporte_ajuste_salarios.cjs');
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const limite=setTimeout(()=>{console.error('test_ajuste_salarios: tiempo límite agotado');process.exit(1);},170000);
const P=S.persona,gente=()=>[P('ana','A',101,'OFICIAL ALBAÑIL',362),P('beto','A',102,'OFICIAL ALBAÑIL',362),P('caro','A',103,'OFICIAL ALBAÑIL',430),P('dina','A',104,'AYUDANTE ALBAÑIL',330),P('efra','A',105,'OFICIAL FIERRERO',362),
 P('fina','A',106,'AYUDANTE GENERAL',null),P('gabo','A',107,'OFICIAL ALBAÑIL',362,{fecha_alta:'2025-01-02'}),P('pend','A',108,'OFICIAL ALBAÑIL',362,{estatus:'PENDIENTE'}),P('baja','A',109,'OFICIAL ALBAÑIL',362,{estatus:'BAJA'}),
 P('hugo','B',201,'OFICIAL ALBAÑIL',362),P('ines','J',301,'AUXILIAR DE OBRA',330,{periodo_pago:'QUINCENAL'})];
const MIN={ALBANIL:401.6,GENERAL:348.12},SDI0=379.8521;

(async()=>{
 const b=await S.navegador('AJUSTE DE SALARIOS');
 try{const r=await Promise.allSettled([nucleo,simulacion,pantalla,teclado,detalles,noi,noiDudas,altasNuevas,noiMas,noiRonda,compartido,fecha,fichas,fichasLentas,otros,ventanas,pantallaMas].map(f=>f(b))),mal=r.filter(x=>x.reason);for(const x of mal)console.error(x.reason);if(mal.length)throw Error(mal.length+' partes con falla');}finally{await b.close();S.cerrarLocal();}
 clearTimeout(limite);console.log('PASS ajuste de salarios: '+n+' comprobaciones · mínimos por puesto, uno, varios y todos, dos personas a la vez, TXT de NOI sin aumentos dobles ni perdidos, DISPMAG 07, fichas con nóminas y permisos. Base simulada.');
})().catch(e=>{console.error(e);process.exit(1);});

const sinT=x=>x&&JSON.parse(JSON.stringify(x,(k,v)=>k==='t'?undefined:v)),sinTD=x=>x&&JSON.parse(JSON.stringify(x,(k,v)=>k==='t'||k==='d'?undefined:v));
async function nucleo(b){
 const {p,errores,cerrar}=await S.abrir(b,{gente:gente()});
 const r=await p.evaluate(SDI0=>{
  const A=PLATINUM_AJUSTE,w=id=>_T.trabajadores.find(x=>x.id===id),x={vigencia:'2027-01-01',hoy:'2026-12-29',guardados:{}},R=(id,p,y={},z={})=>{const r=A.renglon({...w(id),...z},p,{...x,...y});return [r.errores,r.avisos,r.estado,r.sube];};
  const base={de:362,sdi_de:SDI0},f=(xs,y={})=>xs.map(([id,p,z])=>A.renglon({...w(id),...z},p,{...x,...y})),N=(xs,noi={},y={})=>A.paraNoi(f(xs,{noi,...y}),noi);
  const aplicada={sd:401.6,sdi:421.4049};
  return {fechas:['2026-10-31','2026-11-01','2026-12-31','2027-01-15','2027-02-01'].map(A.vigenciaInicial),
   minimos:[['OFICIAL ALBAÑIL','2026-12-31'],['OFICIAL ALBAÑIL','2027-01-01'],['AYUDANTE ALBAÑIL','2027-01-01'],['','2027-01-01']].map(([a,b])=>A.minimoDe(a,b).minimo),guardado:A.minimoDe('OFICIAL FIERRERO','2027-01-01',{'OFICIAL FIERRERO':0}).minimo,
   sdi:[A.renglon(w('ana'),{...base,sd:401.6},x).sdi,A.renglon(w('gabo'),{...base,sd:401.6},x).sdi,A.renglon(w('gabo'),{...base,sd:401.6},{...x,vigencia:'2027-01-02'}).sdi],
   menos:R('ana',{...base,sd:300}),general:R('ana',{...base,sd:347}),oficio:R('ana',{...base,sd:390}),listo:R('ana',{...base,sd:401.6}),otra:R('ana',{...base,sd:401.6},{},{sd:380}),intermedio:R('ana',{...base,sd:401.6},{noi:{ana:{s:362,f:[362,380]}}},{sd:380}),mucho:R('ana',{...base,sd:4016}),nadie:R('fina',null),
   despues:R('ana',{...base,sd:401.6},{},{fecha_alta:'2027-01-10'}),sdiBajo:R('ana',{...base,sd:401.6,sdi:400}),sdiMano:R('ana',{...base,sd:401.6,sdi:425}),sinPerfil:R('ines',{de:330,sdi_de:346.27,sd:348.12},{},{obra_id:'Z'}),pactado:R('ana',{...base,sd:401.6},{},{sal_semanal:2900}),
   aplicada:R('ana',{...base,sd:401.6},{},aplicada),bajar:R('ana',{...aplicada,de:401.6,sd:390},{},aplicada),
   poner:[A.poner(null,w('ana'),401.6),A.poner(null,w('ana'),362),A.poner({...base,sd:401.6},w('ana'),362),A.poner({...base,sd:401.6},{...w('ana'),sd:380,sdi:400},410)],
   ciclo:(()=>{const p1={...base,sd:401.6},ya={...w('ana'),...aplicada},p2=A.poner(p1,ya,410);return [p2,A.poner(p2,ya,415),A.poner(p2,ya,401.6),A.poner(p1,ya,401.6)];})(),
   acciones:Object.keys(A.ACCIONES),numeros:['1,435.50','$ 401.60','10,50','10,5','1,43','12x','.5','5.','','1,234,567','12,34,567'].map(A.numero).map(v=>Number.isNaN(v)?null:v),
   primera:N([['ana',{...base,sd:401.6}],['beto',{...base,sd:407.6}],['caro',null],['dina',{de:330,sdi_de:1,sd:320}]]),
   segunda:N([['ana',{...base,sd:401.6}],['beto',{...base,sd:411.6}]],{ana:{s:401.6,f:[362],i:1},beto:{s:407.6,f:[362],i:1}}),
   aplicadas:N([['ana',{...base,sd:401.6},aplicada],['beto',null,aplicada],['efra',{...base,sd:401.6},aplicada]],{ana:{s:362,f:[362,401.6]},beto:{s:362,f:[362,401.6]}}),
   porOtroLado:N([['ana',{de:500,sdi_de:1,sd:510},{sd:500}],['beto',null,{sd:500}]],{ana:{s:401.6,f:[362]},beto:{s:401.6,f:[362]}}),
   arrepentido:N([['ana',null]],{ana:{s:401.6,f:[362],i:1}}),traslado:N([['ana',{...base,sd:401.6}]],{},{otros:{ana:{centro:'CENTRO DOS',s:401.6,t:'2'}}}),
   repetido:N([['ana',{...base,sd:401.6}],['beto',{...base,sd:401.6},{no_trab:101}],['efra',{...base,sd:401.6},{no_trab:null}]]),
   respuestas:(()=>{const txt={f:'1',x:{ana:[362,401.6,362,101],beto:[380,407.6,362,102]}},noi={beto:{s:380,f:[362],i:1}},n=new Map([['ana',101],['beto',999]]);return [A.trasTxt(noi,txt,null),A.trasTxt(noi,txt,new Set()),A.trasTxt(noi,txt,new Set(['ana'])),A.trasTxt(noi,txt,new Set(),n),A.trasTxt(noi,txt,null,n)];})(),
   entreCentros:(()=>{const e=(t,s,d)=>({s,f:[362],t,...(d?{d}:{})}),o=(noi,txt)=>A.deOtros([{centro:'C2',noi:{ana:noi},txt},{centro:'C3',noi:{ana:e('0',1)}}],['ana']),q=(noi,o)=>N([['ana',{...base,sd:410}]],noi,{otros:o});return [q({ana:e('1',362)},o(e('2',401.6))),q({ana:e('3',380)},o(e('2',401.6))),q({ana:e('3',380)},o(e('5',362,'2'))),q({ana:e('5',380,'1')},o(e('3',362))),q({},o(e('2',362))),q({},o(e('9',362),{f:'2',x:{ana:[362,401.6,362,101]}})),q({},o(e('9',null)))];})(),
   altas:[['',''],['2027-01-04',''],['2027-01-04','2026-12-31'],['2027-01-04','2026-12-27'],['2027-01-04','2027-01-10'],['','2027-01-10']].map(([ap,rec])=>A.sinAltasNuevas(N([['ana',{...base,sd:410},...(ap?[{sd:401.6}]:[])]],ap?{ana:{s:362,f:[401.6],ap}}:{}),()=>true,()=>rec)),confirmada:A.sinAltasNuevas(N([['ana',{...base,sd:410}]],{ana:{s:362,f:[362],i:1}}),()=>true,()=>''),
   aplicados:(()=>{const v=(sd,t)=>f([['ana',{...base,sd,t}]]),a=A.anotarAplicados({},v(401.6,'2027-01-01'),'2027-01-01','2027-01-04T00:00:00Z'),b=A.anotarAplicados(a,v(401.6,'2027-01-01'),'2027-01-01','2027-01-05T00:00:00Z');return [a.ana,b.ana.length,A.anotarAplicados(b,v(410,'2027-01-06'),'2027-01-01','2027-01-07T00:00:00Z').ana.map(x=>x.sd),A.anotarAplicados(b,[],'','2027-09-01T00:00:00Z')];})(),
   deFicha:[[{},{}],[{},{sdi:430}],[{sdi:425,t:'2'},{sdi:430}],[{sdi:425,t:'9'},{sdi:430}],[{},{sdi:SDI0}]].map(([p,z])=>{const r=A.renglon({...w('ana'),...aplicada,...z},{...base,sd:401.6,t:'1',...p},{...x,aplicados:{ana:[{sd:401.6,sdi:421.4049,desde:'2027-01-01',t:'1',ap:'5'}]}});return [r.sdi,r.sdiFicha,r.avisos.filter(a=>/A IDSE va/.test(a)).length];}),mismo:A.poner({...base,sd:401.6,sdi:425},w('ana'),401.6),
   antesDeFichas:A.trasFichas({beto:{s:380,f:[362,370],i:1}},f([['ana',{...base,sd:401.6}],['beto',{...base,sd:407.6}],['efra',{...base,sd:401.6},aplicada]],{noi:{beto:{s:380,f:[362,370],i:1}}}),'2027-01-04'),
   depurar:A.depurar({ana:{s:362,f:[362]},beto:{s:401.6,f:[362],i:1},dina:{s:400,f:[390]},otra:{s:1,f:[2]}},[w('ana'),w('beto'),w('dina')]),
   // Su ficha cambió por otro lado y después se aplicó el aumento: sigue sin saberse, y contestar un TXT de antes no lo aclara.
   sinSaber:(()=>{const n=A.trasFichas({ana:{s:362,f:[362],t:'1'}},f([['ana',{de:380,sdi_de:1,sd:401.6},{sd:380}]],{noi:{ana:{s:362,f:[362],t:'1'}}}),'2027-01-04','5');return [n.ana,A.trasTxt(n,{f:'3',x:{ana:[362,401.6,362,101]}},new Set()).ana,N([['ana',{de:380,sdi_de:1,sd:401.6},{sd:401.6,sdi:421.4049}]],n).excluidas[0].causa];})(),
   rechazada:A.trasTxt({ana:{s:362,f:[362],i:1,t:'0'}},{f:'1',x:{ana:[362,401.6,362,101]}},new Set(['ana'])).ana,
   otroNumero:N([['ana',{...base,sd:410},{no_trab:190}]],{ana:{s:401.6,f:[362],i:1,c:101}}),
   repetidoFuera:(()=>{const xs=f([['ana',{...base,sd:401.6}],['beto',null,{no_trab:101}]]);return A.paraNoi(xs.slice(0,1),{},xs);})(),
   encima:[{},{ana:{s:362,f:[362,401.6],ap:'1'}},{ana:{s:401.6,f:[362],i:1}}].map(noi=>{const r=A.renglon({...w('ana'),...aplicada},{sd:410,de:401.6,sdi_de:421.4049,a:{...base,sd:401.6}},{...x,noi});return [r.encima,r.faltaNoi,r.avisos.some(a=>/Su aumento anterior, a \$401\.60, aún no está en NOI/.test(a))];}),
   txt:A.textoNoi([{clave:7,cantidad:39.6},{clave:12,cantidad:10}],'2027-01-01')};
 },SDI0);
 eq(r.fechas,['2026-10-31','2027-01-01','2027-01-01','2027-01-01','2027-02-01'],'fecha propuesta: el 1 de enero desde noviembre y durante enero');
 eq(r.minimos,[363.44,MIN.ALBANIL,MIN.GENERAL,MIN.GENERAL],'mínimo según la fecha en que rige y el oficio');eq(r.guardado,MIN.GENERAL,'el oficio confirmado en el Comparador manda');
 eq(r.sdi.slice(0,2),[421.4049,421.4049],'SDI de ley con 12 días');ok(Math.abs(r.sdi[2]-401.6*(1+(15+14*.25)/365))<.0001,'al cumplir dos años integra 14 días de vacaciones');
 ok(/menos que los \$362\.00/.test(r.menos[0][0])&&/salario mínimo de \$348\.12/.test(r.menos[0][1])&&r.menos[2]==='REVISAR','nunca baja a nadie ni queda bajo el mínimo');eq([r.general[0].length,r.oficio[0].length],[2,0],'bajo el general se detiene');
 ok(/mínimo de su oficio, \$401\.60/.test(r.oficio[1].join()),'bajo el de su oficio se avisa');eq(r.listo,[[],[],'PENDIENTE',true],'aumento listo');
 ok(/Su ficha cambió a \$380\.00/.test(r.otra[0][0]),'ficha modificada por otro lado: se detiene');eq(r.intermedio[0],[],'salvo que el propio ajuste la haya cambiado');ok(/no sobre un dígito/.test(r.mucho[1].join()),'aumento desproporcionado: se avisa');
 ok(/captúralo ahí/.test(r.nadie[0][0])&&/Ingresa el 10\/01\/2027/.test(r.despues[0][0])&&/SDI no puede ser menos/.test(r.sdiBajo[0][0])&&/SDI escrito a mano; por ley serían \$421\.40/.test(r.sdiMano[1].join()),'sin salario, ingreso posterior y SDI a mano');
 ok(r.sinPerfil[0].length===0&&/No se puede aplicar a su ficha porque falta su neto\. Falta configurar/.test(r.sinPerfil[1].join())&&r.sinPerfil[2]==='REVISAR','sin neto sí va a NOI e IDSE, pero no a su ficha, y se dice por qué');ok(/distinto del neto que da su salario/.test(r.pactado[1].join()),'sueldo pactado: se avisa');
 eq([r.aplicada[0],r.aplicada[2]],[[],'EN_FICHA'],'ficha ya aplicada');ok(/Es menos que los \$401\.60 que gana/.test(r.bajar[0][0]),'después de aplicar, lo que gana es lo de su ficha');
 eq(r.poner.map(sinT),[{sd:401.6,de:362,sdi_de:SDI0},null,null,{sd:410,de:380,sdi_de:400,q:true}],'el aumento parte de lo que gana hoy');
 {const a={sd:401.6,de:362,sdi_de:SDI0};eq(r.ciclo.map(sinT),[{sd:410,de:401.6,sdi_de:421.4049,a},{sd:415,de:401.6,sdi_de:421.4049,a},a,a],'otro aumento después de aplicar parte de la ficha; al quitarlo vuelve el anterior');}
 eq(r.acciones,['MINIMO','MAS','SUMAR','PORCENTAJE','FIJO','QUITAR'],'acciones a varios');eq(r.numeros,[1435.5,401.6,null,null,null,null,.5,5,null,1234567,null],'la coma sólo separa miles: «10,50» no se convierte en 1050');
 const v=x=>[x.filas.map(f=>[f.clave,f.base,f.cantidad]),x.excluidas.map(f=>f.causa),x.iguales.length];
 eq(v(r.primera),[[[101,362,39.6],[102,362,45.6]],['Es menos que los $330.00 que gana: para bajarlo, corrige su ficha y NOI'],0],'NOI recibe los pesos que suma, no el salario');
 eq(v(r.segunda),[[[102,407.6,4]],[],1],'de lo que NOI ya tiene sólo va la diferencia');
 eq(v(r.aplicadas),[[[101,362,39.6],[102,362,39.6]],['Su ficha ya decía $401.60 sin aplicarse desde aquí: puede que NOI también lo tenga'],0],'aplicado a la ficha sigue faltando en NOI, aunque ya no esté en el ajuste');
 eq(v(r.porOtroLado),[[],['Su ficha cambió a $500.00 por otro lado','Su ficha cambió a $500.00 por otro lado'],0],'si otra persona cambió la ficha no se adivina lo que tiene NOI');eq(r.porOtroLado.excluidas[0].pide,true,'y se puede escribir');
 eq(v(r.arrepentido),[[],['NOI ya tiene $401.60 y aquí queda en $362.00: corrígelo allá y escribe aquí cómo quedó'],0],'NOI no baja salarios con este archivo');eq(v(r.traslado)[1],['En CENTRO DOS quedó anotado que en NOI tiene $401.60'],'traslado: su aumento pudo ir en el otro centro');
 eq(r.entreCentros.map(x=>x.filas[0]?x.filas[0].base:x.excluidas[0].causa),['En C2 quedó anotado que en NOI tiene $401.60',380,'En C2 quedó anotado que en NOI tiene $362.00','En C2 quedó anotado que en NOI tiene $362.00',362,'Va en un TXT de NOI de C2, de $362.00 a $401.60, y falta contestar allá si se importó','En C2 quedó sin saberse cuánto tiene en NOI'],'entre centros vale lo más reciente; si no se sabe qué fue primero, se pregunta');
 eq(r.altas.map(x=>x.filas[0]?x.filas[0].base:x.excluidas[0].causa),['Alta reciente sin recibo: confirma que ya está en NOI y con qué salario','Alta reciente: pudo entrar a NOI con $362.00 o ya con $401.60','Alta reciente: pudo entrar a NOI con $362.00 o ya con $401.60',362,'Alta reciente: pudo entrar a NOI con $362.00 o ya con $401.60',362],'alta reciente: sólo un recibo de una nómina anterior a la del cambio de su ficha dice con qué salario entró');eq([r.confirmada.filas[0].base,r.altas[0].excluidas[0].alta,r.altas[1].excluidas[0].alta],[362,true,false],'o que alguien lo confirme');
 eq(r.aplicados,[[{sd:401.6,sdi:421.4049,desde:'2027-01-01',t:'2027-01-01',ap:'2027-01-04T00:00:00Z'}],1,[401.6,410],{}],'aumentos en la ficha: uno por decisión, y se olvidan al medio año');
 eq(r.deFicha,[[421.4049,false,0],[430,true,1],[430,true,1],[425,false,0],[421.4049,false,0]],'ya aplicado manda el SDI corregido en su ficha, salvo que después se escriba otro aquí');eq(r.mismo.sdi,425,'poner el mismo salario no borra el SDI escrito a mano');
 eq(v(r.repetido)[1],['No tiene número de trabajador: captúralo en su ficha','Su número está repetido en el centro: corrígelo en la ficha','Su número está repetido en el centro: corrígelo en la ficha'],'sin número o repetido no va');
 {const d='1',beto={s:380,f:[362],d,i:1},ana={s:401.6,f:[362],d,i:1,c:101};eq(r.respuestas.map(sinT),[{ana:{s:362,f:[362],d},beto},{ana,beto:{s:407.6,f:[362],d,i:1,c:102}},{ana:{s:362,f:[362],d},beto:{s:407.6,f:[362],d,i:1,c:102}},{ana,beto:{s:null,f:[],d,no:102}},{ana:{s:362,f:[362],d},beto}],'no se importó, sí, sí menos una persona, y salió con un número que ya no es el suyo');}
 eq(sinT(r.antesDeFichas),{ana:{s:362,f:[362,401.6],ap:'2027-01-04'},beto:{s:380,f:[362,407.6],i:1,ap:'2027-01-04'}},'antes de cambiar una ficha queda anotado lo que NOI tiene; de quien no se sabe, nada');eq(Object.keys(r.depurar),['beto','dina','otra'],'al vaciar se recuerda sólo a quien tiene en NOI algo distinto de su ficha');
 eq([sinT(r.sinSaber[0]),sinT(r.sinSaber[1]),r.sinSaber[2]],[{s:null,f:[]},{s:null,f:[]},'Su ficha cambió por otro lado antes de aplicarle este aumento'],'su ficha cambió por otro lado y luego se le aplicó el aumento: se sigue preguntando');
 eq(sinTD(r.rechazada),{s:362,f:[362]},'NOI no lo aceptó: ya no cuenta como confirmado');eq(v(r.otroNumero),[[],['Salió en el TXT con el #101 y ahora es el #190: revisa en NOI a quién se le sumó'],0],'cambió de número después de contestar que sí: no se da por hecho');
 eq(v(r.repetidoFuera),[[],['Su número está repetido en el centro: corrígelo en la ficha'],0],'el número lo tiene alguien que no va en este archivo');eq(r.encima,[[true,true,true],[true,true,true],[true,false,false]],'otro aumento encima de uno que NOI no tiene: se avisa');
 eq(r.txt,'Clave de trabajador \tTipo de incremento\tCantidad o porcentaje\tFecha inicio\r\n7\t2\t39.6\t01/01/2027\r\n12\t2\t10\t01/01/2027\r\n','formato del ejemplo de NOI');
 eq(errores,[],'núcleo sin errores');await cerrar();
}
/* Un NOI de mentira que suma lo que recibe: tras cientos de historias al azar en dos centros (aumentar, quitar, descargar a todos o a
   algunos, importar todo, nada o a medias, capturar a mano, aplicar a fichas, vaciar, cambiar de centro o de número, altas que aún no
   están en NOI, cambios por otro lado) el archivo siempre parte de lo que NOI tiene y nadie queda con menos de lo que se decidió. */
async function simulacion(b){
 const {p,errores,cerrar}=await S.abrir(b,{gente:gente()});
 const r=await p.evaluate(HISTORIAS=>{
  const A=PLATINUM_AJUSTE,c=v=>Math.round(v*100)/100,mal=[],n={archivos:0,renglones:0,preguntadas:0,traslados:0,altas:0,numeros:0};
  for(let semilla=1;semilla<=HISTORIAS&&mal.length<3;semilla++){
   let s=semilla*7919,tic=0,numero=200,ajeno=700;const azar=n=>{s=(s*1103515245+12345)%2147483648;return Math.floor(s/2147483648*n);},t=()=>new Date(Date.UTC(2027,0,5)+60000*tic++).toISOString();
   const w=['ana','beto','caro','dina','efra'].map((id,i)=>({..._T.trabajadores.find(x=>x.id===id),obra_id:i<3?'A':'B',...(i===4?{fecha_alta:'2026-12-28'}:{})})),NOI=Object.fromEntries(w.map(x=>[x.id,x.id==='efra'?null:x.sd])),hist=[];
   const C={A:{personas:{},noi:{},txt:null},B:{personas:{},noi:{},txt:null}},otro=k=>k==='A'?'B':'A',de=k=>w.filter(x=>x.obra_id===k),otros=k=>A.deOtros([{centro:'OTRO',noi:C[otro(k)].noi,txt:C[otro(k)].txt}],de(k).map(x=>x.id));
   const filas=k=>{const o=otros(k);return de(k).map(x=>A.renglon(x,C[k].personas[x.id],{vigencia:'2027-01-01',hoy:'2027-01-05',guardados:{},noi:C[k].noi,otros:o}));};
   const lista=(k,noi,ids)=>A.sinAltasNuevas(A.paraNoi(filas(k).filter(r=>!ids||ids.includes(r.id)),noi),x=>x.trabajador_id==='efra',()=>'');
   const descarga=(k,ids,resultado)=>{
    const q=C[k],resp=q.txt?{respuesta:q.fue===null?'no':'parte',rechazadas:q.fue||new Set()}:{respuesta:'nada'},dichos=new Map(),ver=()=>A.segun(q.noi,q.txt,{...resp,dichos},filas(k),t());let d=lista(k,ver(),ids);
    for(const x of d.excluidas)if(x.pide){if(NOI[x.trabajador_id]==null){NOI[x.trabajador_id]=x.ficha;n.altas++;}dichos.set(x.trabajador_id,NOI[x.trabajador_id]);n.preguntadas++;}
    q.noi=ver();d=lista(k,q.noi,ids);q.txt=null;if(!d.filas.length)return;n.archivos++;
    q.txt={f:t(),x:Object.fromEntries(d.filas.map(x=>[x.trabajador_id,[x.base,x.nuevo,x.ficha,x.clave]]))};q.fue=resultado===0?null:new Set(resultado===1?[]:d.filas.filter(()=>azar(2)).map(x=>x.trabajador_id));
    for(const x of d.filas){const id=x.trabajador_id;n.renglones++;if(x.base!==NOI[id])mal.push([semilla,'base',id,x.base,NOI[id],hist.join(' ')]);if(q.fue&&!q.fue.has(id)){NOI[id]=c(NOI[id]+x.cantidad);if(NOI[id]!==x.nuevo)mal.push([semilla,'queda',id,hist.join(' ')]);}
     else if(q.fue&&azar(2)){NOI[id]=x.nuevo;q.fue.delete(id);}} // NOI no la aceptó y se capturó a mano: no se marca como faltante
   };
   for(let i=0;i<16;i++){
    const x=w[azar(5)],k=x.obra_id,q=C[k],op=azar(11),pon=sd=>{const n=A.poner(q.personas[x.id],x,sd);if(n)q.personas[x.id]=n;else delete q.personas[x.id];};hist.push(op+x.id[0]);
    if(op<3)pon(c(x.sd+1+azar(4000)/100));
    else if(op===3)pon(x.sd);
    else if(op===4)descarga(k,azar(2)?null:[x.id,w[azar(5)].id],azar(3));
    else if(op===5){const van=filas(k).filter(r=>r.estado==='PENDIENTE');q.noi=A.trasFichas(q.noi,van,'2027-01-05',t());for(const r of van)if(azar(6))Object.assign(w.find(y=>y.id===r.id),{sd:r.nuevo,sdi:r.sdi,sal_semanal:r.neto});}
    else if(op===6){if(!q.txt){q.noi=A.depurar(q.noi,de(k),otros(k));q.personas={};}} // con un TXT sin contestar no se puede vaciar
    else if(op===7){x.sd=ajeno++;x.sdi=c(x.sd*1.05);if(NOI[x.id]!=null&&(![C.A,C.B].some(y=>y.noi[x.id]||y.txt?.x[x.id])||azar(2)))NOI[x.id]=x.sd;} // por otro lado; si no hay registro suyo, también en NOI
    else if(op===8){x.obra_id=otro(k);n.traslados++;}
    else if(op===9){x.no_trab=numero++;n.numeros++;}
    else if(NOI[x.id]==null){NOI[x.id]=x.sd;n.altas++;}
   }
   for(const k of 'ABAB')descarga(k,null,1);
   for(const k of 'AB')for(const r of filas(k))if((r.p?!r.errores.length:C[k].noi[r.id]&&NOI[r.id]!=null)&&NOI[r.id]!==r.nuevo&&!(NOI[r.id]>r.nuevo))mal.push([semilla,'final',r.id,NOI[r.id],r.nuevo,hist.join(' ')]);
  }
  return {mal,...n};
 },500);
 eq(r.mal,[],'500 historias al azar: el TXT siempre parte de lo que NOI tiene');ok(r.archivos>600&&r.renglones>1000&&r.preguntadas>100&&r.traslados>300&&r.altas>200&&r.numeros>300,'la simulación recorrió descargas, importaciones, dudas, traslados y altas: '+JSON.stringify(r));eq(errores,[],'simulación sin errores');await cerrar();
}
const fila=(p,id)=>p.locator(`tr[data-aj-id="${id}"]`),campo=(p,id,k)=>fila(p,id).locator(`[data-aj-campo="${k}"]`);
const valores=(p,id)=>fila(p,id).evaluate(tr=>[...['mas','nuevo','sdi'].map(k=>tr.querySelector(`[data-aj-campo="${k}"]`).value),tr.querySelector('[data-aj-c="rev"]').textContent]);
const nuevos=async(p,...ids)=>{const r=[];for(const id of ids)r.push((await valores(p,id))[1]);return r;};
const poner=async(p,id,k,v)=>{await campo(p,id,k).fill(v);await campo(p,id,k).press('Enter');};
const abre=async p=>{await p.evaluate(()=>{PLATINUM_AJUSTE.abrir();});await p.waitForSelector('tr[data-aj-id],#aj-tabla .empty');};
const plan=async(p,o='A')=>sinTD(await p.evaluate(o=>_T.config.find(x=>x.clave==='salarios_plan_'+o)?.valor||null,o));
const guardado=p=>p.waitForFunction(()=>/Ajuste guardado|Todas las fichas/.test(document.getElementById('aj-pie').textContent)),guarda=async p=>{await p.click('[data-aj="guardar"]');await guardado(p);};
const varios=async(p,accion,cuanto)=>{await p.selectOption('#aj-accion',accion);if(cuanto!=null)await p.fill('#aj-cantidad',String(cuanto));await p.click('#aj-hacer');};
const abreNoi=async p=>{await p.click('[data-aj="noi"]');await p.waitForFunction(()=>/más por día|Contesta/.test(document.getElementById('ajn-estado')?.textContent||''));},cierraNoi=p=>p.locator('.overlay:has(#ajn) .m-head .x').click();
const enTxt=p=>p.locator('#ajn-lista>.aj-chica:first-child tbody tr').evaluateAll(xs=>xs.map(x=>x.children[0].textContent+x.children[3].textContent)),lineas=d=>d.bytes.toString('latin1').split('\r\n').slice(1,-1).map(x=>x.split('\t'));
const abreFichas=async(p,re=/ficha|Todas/)=>{await p.click('[data-aj="fichas"]');await p.waitForFunction(re=>new RegExp(re).test(document.getElementById('ajf-estado')?.textContent||''),re.source);};
/* La lista y los avisos se rehacen después de soltar el campo. */
const rehecha=p=>p.evaluate(()=>new Promise(r=>setTimeout(()=>setTimeout(r))));
const toast=p=>p.evaluate(()=>[...document.querySelectorAll('#toasts>*,.toast-box>*,.toast')].map(x=>x.textContent).join(' | '));

async function pantalla(b){
 const {p,errores,preguntas,texto,di,cerrar}=await S.abrir(b,{gente:gente()});await abre(p);
 eq(await p.locator('tr[data-aj-id]').evaluateAll(xs=>xs.map(x=>x.dataset.ajId)),['ana','beto','caro','dina','efra','fina','gabo'],'sólo activos del centro, por número');
 ok(/1 alta pendiente/.test(await p.locator('#aj-mas').textContent())&&/OFICIAL FIERRERO/.test(await p.locator('#aj-mas').textContent()),'pendientes y oficios por confirmar se mencionan');
 eq([await p.inputValue('#aj-fecha'),await campo(p,'fina','mas').isDisabled(),/captúralo ahí/.test((await valores(p,'fina'))[3])],['2027-01-01',true,true],'sin salario en su ficha no se puede ajustar aquí');
 await p.click('[data-aj="automatico"]');eq([await valores(p,'ana'),await valores(p,'caro'),(await valores(p,'dina'))[1],await p.isVisible('#aj-bajo')],[['0','401.60','421.4049','Listo'],['','','',''],'348.12',false],'automático: cada quien a su mínimo; quien gana más no se toca');
 await poner(p,'ana','mas','6');await p.keyboard.type('10');await p.keyboard.press('Enter');eq(await nuevos(p,'ana','beto'),['407.60','411.60'],'pesos distintos por persona, seguidos con Enter');
 await poner(p,'caro','nuevo','1,435.50');eq((await valores(p,'caro')).slice(0,2),['1033.9','1435.50'],'salario escrito con coma de miles');await poner(p,'caro','nuevo','');eq((await valores(p,'caro'))[1],'','vacío: se queda como está');
 await poner(p,'ana','nuevo','12x');eq((await valores(p,'ana'))[1],'407.60','con letras no cambia nada');await poner(p,'ana','mas','10,50');eq([(await valores(p,'ana'))[1],/Usa punto para los centavos/.test(await toast(p))],['407.60',true],'«10,50» no se toma como 1050');
 await poner(p,'ana','sdi','430');ok(/SDI escrito a mano/.test((await valores(p,'ana'))[3]),'SDI a mano');await poner(p,'ana','sdi','');eq((await valores(p,'ana'))[2],'427.7008','SDI vacío: vuelve al de ley');
 await campo(p,'beto','marca').check();await campo(p,'caro','marca').check();eq(await texto('#aj-hacer'),'Aplicar a 2 marcados','a los marcados');
 // Quien ya tiene otro salario capturado no se pisa sin preguntar.
 di(false);await varios(p,'SUMAR',5);eq([await nuevos(p,'beto','caro','ana'),/1 de estas personas ya tiene otro salario nuevo capturado: #102/.test(preguntas.at(-1)),/1 conserva lo que tenía/.test(await texto('#aj-estado'))],[['411.60','435.00','407.60'],true,true],'cancelar: conserva lo capturado y cambia al resto');
 di(true);await varios(p,'SUMAR',5);eq(await nuevos(p,'beto','caro','ana'),['367.00','435.00','407.60'],'aceptar: sumar pesos parte de lo que gana hoy');{const q=preguntas.length;await varios(p,'SUMAR',5);eq(preguntas.length,q,'repetir lo mismo no pregunta');}
 await varios(p,'PORCENTAJE',10);eq(await nuevos(p,'beto','caro'),['398.20','473.00'],'porcentaje');
 await varios(p,'FIJO',420);eq([await nuevos(p,'beto','caro'),/1 ya gana eso o más/.test(await texto('#aj-estado'))],[['420.00',''],true],'un mismo salario no baja a nadie');
 await varios(p,'MAS',20);eq(await nuevos(p,'beto','caro'),['421.60',''],'mínimo y pesos de más');await varios(p,'MAS','10,5');eq([(await nuevos(p,'beto'))[0],/Usa punto/.test(await toast(p))],['421.60',true],'cantidad con coma: se avisa');await varios(p,'QUITAR');eq((await valores(p,'beto'))[1],'','quitar del ajuste');
 // Marcados que el filtro esconde: no se aplica a otros ni a ciegas.
 await p.fill('#aj-buscar','ayudante');eq([await texto('#aj-hacer'),await p.isDisabled('#aj-hacer'),await texto('#aj-desmarcar')],['Los marcados no están en esta lista',true,'Quitar marcas (2)'],'marcados fuera de la vista');
 await p.click('#aj-desmarcar');eq([await texto('#aj-hacer'),await p.isVisible('#aj-desmarcar')],['Aplicar a 1 persona de la lista',false],'sin marcar, a la lista filtrada');await varios(p,'MAS',30);await p.fill('#aj-buscar','');eq(await nuevos(p,'dina','beto'),['378.12',''],'sólo cambia lo filtrado');
 // Marcar a todos cuenta a los que se pueden marcar (una persona no tiene salario).
 await p.locator('#aj-todas').check();eq(await p.locator('#aj-todas').evaluate(x=>[x.checked,x.indeterminate]),[true,false],'todas marcadas');await p.locator('#aj-todas').uncheck();eq(await p.evaluate(()=>PLATINUM_AJUSTE._estado().marcadas.size),0,'y se desmarcan');
 // La fecha cambia el mínimo que se compara, no los salarios escritos.
 await p.fill('#aj-fecha','2026-12-30');await p.locator('#aj-fecha').dispatchEvent('change');ok(/\$363\.44/.test(await fila(p,'ana').innerText())&&(await valores(p,'ana'))[1]==='407.60','antes de 2027 se compara con la tabla de 2026');await p.fill('#aj-fecha','2027-01-01');await p.locator('#aj-fecha').dispatchEvent('change');
 {const q=preguntas.length;di(false);await p.keyboard.press('Escape');await p.selectOption('#aj-centro','B');eq([preguntas.length>q,await p.inputValue('#aj-centro'),(await valores(p,'ana'))[1]],[true,'A','407.60'],'sin guardar: pregunta antes de cambiar de centro y conserva');di(true);}
 await guarda(p);eq(await plan(p),{v:1,vigencia:'2027-01-01',personas:{ana:{sd:407.6,de:362,sdi_de:SDI0},dina:{sd:378.12,de:330,sdi_de:346.274},efra:{sd:401.6,de:362,sdi_de:SDI0},gabo:{sd:401.6,de:362,sdi_de:SDI0}},noi:{},txt:null,aplicados:{},idse:{},fechas:[]},'se guarda sólo quien cambia');
 eq(await p.evaluate(()=>_esc.filter(x=>x.t!=='config').length),0,'guardar el ajuste no toca ninguna ficha');
 await poner(p,'ana','mas','7');await poner(p,'ana','mas','6');ok(await p.isDisabled('[data-aj="guardar"]'),'volver a lo guardado no deja cambios');
 const antes=preguntas.length;await p.selectOption('#aj-centro','B');await p.waitForSelector('tr[data-aj-id="hugo"]');eq([preguntas.length,await p.evaluate(()=>OBRA.id)],[antes,'A'],'otro centro sin cambiar el abierto');
 await p.selectOption('#aj-centro','J');await p.waitForSelector('tr[data-aj-id="ines"]');await varios(p,'MINIMO');eq([(await valores(p,'ines'))[1],(await valores(p,'ines'))[3],(await fila(p,'ines').locator('[data-aj-c="neto"]').innerText())!=='—'],['348.12','Listo',true],'quincenal: también calcula su neto');
 eq(errores,[],'pantalla sin errores');await cerrar();
}
/* Con el teclado y el ratón de verdad: fecha tecla por tecla, primer clic en los botones, Escape y paso de página. */
async function teclado(b){
 const muchos=[...gente(),...Array.from({length:120},(_,i)=>P('m'+i,'B',500+i,'OFICIAL ALBAÑIL',362))],{p,errores,texto,cerrar}=await S.abrir(b,{gente:muchos});await abre(p);
 const vigencia=()=>p.evaluate(()=>PLATINUM_AJUSTE._estado().plan.vigencia);
 await p.focus('#aj-fecha');await p.keyboard.type('01162027');await p.evaluate(()=>document.activeElement.blur());eq([await p.inputValue('#aj-fecha'),await vigencia()],['2027-01-16','2027-01-16'],'la fecha se puede teclear completa');
 await p.focus('#aj-fecha');await p.keyboard.type('02300000');await p.evaluate(()=>document.activeElement.blur());eq([await p.inputValue('#aj-fecha'),await vigencia()],['2027-01-16','2027-01-16'],'si queda inválida vuelve la que había');ok(/no es válida/.test(await toast(p)),'y se avisa');
 await p.focus('#aj-fecha');await p.keyboard.type('01012027');await p.keyboard.press('Tab');eq(await vigencia(),'2027-01-01','de vuelta');
 // El primer clic cuenta aunque se venga de escribir en una celda.
 await campo(p,'ana','mas').click();await p.keyboard.type('6');ok(!await p.isDisabled('[data-aj="guardar"]'),'Guardar se enciende al escribir');{const c=await p.locator('[data-aj="guardar"]').boundingBox();await p.mouse.click(c.x+c.width/2,c.y+c.height/2);}await guardado(p);eq((await plan(p)).personas.ana.sd,407.6,'un solo clic guarda lo que se estaba escribiendo');
 await campo(p,'beto','mas').click();await p.keyboard.type('10');{const c=await p.locator('#aj-bajo .btn').boundingBox();await p.mouse.click(c.x+c.width/2,c.y+c.height/2);}eq(await nuevos(p,'beto','dina'),['411.60','348.12'],'un solo clic en «Subirlas a su mínimo»');
 // Escape deshace la celda sin cerrar; otra vez, cierra (y pregunta).
 await campo(p,'beto','nuevo').click();await p.keyboard.type('9');await p.keyboard.press('Escape');eq([(await valores(p,'beto'))[1],await p.locator('#aj-root').count()],['411.60',1],'Escape deja la celda como estaba');
 await p.click('[data-aj="guardar"]');await guardado(p);
 // Al cerrar una ventana de encima el foco vuelve a su botón.
 await abreNoi(p);await p.keyboard.press('Escape');await p.waitForSelector('#ajn',{state:'detached'});eq(await p.evaluate(()=>document.activeElement.dataset.aj),'noi','el foco vuelve al botón');
 await p.selectOption('#aj-centro','B');await p.waitForSelector('tr[data-aj-id="hugo"]');await campo(p,'m98','mas').click();await p.keyboard.type('5');await p.keyboard.press('Enter');
 eq([await p.evaluate(()=>[document.activeElement.closest('tr').dataset.ajId,document.activeElement.dataset.ajCampo]),await p.evaluate(()=>PLATINUM_AJUSTE._estado().plan.personas.m98.sd)],[['m99','mas'],406.6],'Enter en el último renglón pasa a la página siguiente');
 await p.keyboard.press('ArrowUp');eq(await p.evaluate(()=>document.activeElement.closest('tr').dataset.ajId),'m98','y la flecha regresa');ok(/^1–100 de 121/.test(await texto('#aj-pagina span')),'misma página');
 eq(errores,[],'teclado sin errores');await cerrar();
}

async function noi(b){
 const {p,errores,texto,baja,cerrar}=await S.abrir(b,{gente:gente()});await abre(p);await p.click('[data-aj="automatico"]');await poner(p,'ana','mas','6');
 // Primero se prueba con una persona marcada.
 await campo(p,'ana','marca').check();await abreNoi(p);ok(await p.isChecked('#ajn-solo')&&/^1 persona · \$45\.60/.test(await texto('#ajn-estado')),'con alguien marcado, sólo su renglón');
 let d=await baja(()=>p.click('#ajn-bajar'));eq([d.nombre,d.bytes.toString('latin1')],['NOI_INCREMENTO_SALARIO_PLATINUM_CENTRO_UNO_2027-01-01.txt','Clave de trabajador \tTipo de incremento\tCantidad o porcentaje\tFecha inicio\r\n101\t2\t45.6\t01/01/2027\r\n'],'TXT de prueba con una persona');
 {const q=await plan(p);eq([q.txt.x,q.txt.por,q.noi],[{ana:[362,407.6,362,101]},'prueba@example.invalid',{}],'queda anotado qué se descargó');}
 // Se importó la prueba: el resto va completo y la primera no se repite.
 await campo(p,'ana','marca').uncheck();await abreNoi(p);eq([await texto('#ajn-estado'),await p.isDisabled('#ajn-bajar'),/^Descargaste un TXT con 1 persona el 29 de diciembre/.test(await texto('#ajn-previo legend')),await p.locator('input[name="ajn-imp"]').count()],['Contesta la pregunta para preparar el archivo.',true,true,2],'pregunta si ya se importó y cuál');await p.check('input[name="ajn-imp"][value="si"]');
 ok(/NOI ya tiene el salario nuevo de 1 persona/.test(await texto('#ajn-iguales')),'dice quién no hace falta');d=await baja(()=>p.click('#ajn-bajar'));eq(lineas(d).map(x=>[x[0],x[2]]),[['102','39.6'],['104','18.12'],['105','39.6'],['107','39.6']],'el resto, sin repetir a la que ya se probó');
 // Cambio de última hora; el segundo archivo no se importó.
 await poner(p,'ana','mas','8');await abreNoi(p);await p.check('input[name="ajn-imp"][value="no"]');eq(await enTxt(p),['101+$2.00','102+$39.60','104+$18.12','105+$39.60','107+$39.60'],'no importado: a quien sí se probó sólo le suma la diferencia');ok(/Borra el TXT anterior/.test(await texto('#ajn-avisos')),'y pide borrar el que ya no sirve');
 // NOI aceptó a unos y a otros no.
 await p.check('input[name="ajn-imp"][value="parte"]');await p.check('[data-ajn-no="beto"]');await p.check('[data-ajn-no="dina"]');eq(await enTxt(p),['101+$2.00','102+$39.60','104+$18.12'],'importado a medias: sólo quienes faltan');
 await p.check('input[name="ajn-imp"][value="si"]');eq(await enTxt(p),['101+$2.00'],'importado: sólo lo que cambió');ok(/NOI puede rechazar otro cambio/.test(await texto('#ajn-avisos'))===false,'el aviso de repetidos es sólo para quien iba en ese archivo');
 await p.check('input[name="ajn-imp"][value="parte"]');d=await baja(()=>p.click('#ajn-bajar'));eq(lineas(d).map(x=>[x[0],x[2]]),[['101','2'],['102','39.6'],['104','18.12']],'descarga de los que faltan');
 {const q=await plan(p);eq([q.noi.ana,q.noi.efra,q.noi.beto,Object.keys(q.txt.x)],[{s:407.6,f:[362],i:1,c:101},{s:401.6,f:[362],i:1,c:105},{s:362,f:[362]},['ana','beto','dina']],'NOI: lo confirmado; el nuevo TXT queda por contestar');}
 // Con un TXT sin contestar no se vacía: la fecha y los pesos de ese archivo salen de este ajuste.
 await p.click('[data-aj="vaciar"]');eq([/contesta si se importó el último archivo/.test(await toast(p)),Object.keys((await plan(p)).personas).length>3],[true,true],'primero se contesta');
 await abreNoi(p);await p.check('input[name="ajn-imp"][value="si"]');eq([await enTxt(p),await texto('#ajn-bajar'),/NOI ya tiene el salario nuevo de 5 personas/.test(await texto('#ajn-iguales'))],[[],'Guardar respuesta',true],'todo importado: nada se suma otra vez');
 // Se corrigió en NOI a alguien que ya se daba por hecho: se anota ahí mismo y va lo que le falta.
 await p.click('#ajn-iguales summary');await p.fill('[data-ajn-id="efra"]','362');await p.keyboard.press('Enter');await rehecha(p);eq([await enTxt(p),await p.evaluate(()=>document.activeElement.dataset.ajnId)],[['105+$39.60'],'gabo'],'lo contestado se puede corregir, y Enter pasa al siguiente');
 await p.fill('[data-ajn-id="efra"]','401.6');await p.keyboard.press('Tab');await p.waitForFunction(()=>/Guardar respuesta/.test(document.getElementById('ajn-bajar').textContent));
 await p.click('#ajn-bajar');await p.waitForSelector('#ajn',{state:'detached'});eq([(await plan(p)).txt,await p.evaluate(()=>_desc.length)],[null,3],'se guarda la respuesta sin archivo');
 await p.click('[data-aj="vaciar"]');await p.waitForFunction(()=>Object.keys(PLATINUM_AJUSTE._estado().plan.personas).length===0&&!PLATINUM_AJUSTE._estado().guardando);eq([(await plan(p)).personas,Object.keys((await plan(p)).noi).sort()],[{},['ana','beto','dina','efra','gabo']],'vaciar conserva lo que NOI tiene');
 await p.click('[data-aj="automatico"]');await poner(p,'ana','mas','8');await abreNoi(p);eq(await texto('#ajn-bajar'),'Descargar TXT (0)','después de vaciar tampoco se suma otra vez');await cierraNoi(p);
 // Sin registro de la descarga no hay archivo ni queda nada por contestar.
 await poner(p,'ana','mas','20');await p.evaluate(()=>{_noRegistra=true;});await abreNoi(p);let bajo=false;p.once('download',()=>{bajo=true;});await p.click('#ajn-bajar');await p.waitForSelector('#ajn',{state:'detached'});eq([bajo,await p.evaluate(()=>_desc.length),(await plan(p)).txt],[false,3,null],'sin registro de la descarga no se entrega el archivo');await p.evaluate(()=>{_noRegistra=false;});
 // Otra persona cambió el ajuste con la ventana abierta: no se entrega un archivo viejo.
 await abreNoi(p);await p.evaluate(()=>{const c=_T.config[0];c.valor={...c.valor,v:c.valor.v+1,personas:{...c.valor.personas,ana:{sd:425,de:362,sdi_de:379.8521}}};});await p.click('#ajn-bajar');await p.waitForFunction(()=>/\$425\.00/.test(document.getElementById('ajn-lista')?.textContent||''));
 eq([bajo,/Otra persona cambió este ajuste/.test(await toast(p))],[false,true],'se vuelve a preparar con lo último');d=await baja(()=>p.click('#ajn-bajar'));eq(lineas(d),[['101','2','15.4','01/01/2027']],'y sale con lo último');
 // Los números se cotejan con los recibos de NOI.
 await p.evaluate(()=>{const r=(id,num)=>({formato:'XML',documento_id:'d'+id,trabajador_id:id,datos:{numero_empleado_documento:num,hasta:'2026-12-27'}});_recibos=[r('ana','101'),r('beto','999')];_T.config=[];});await abre(p);await p.click('[data-aj="automatico"]');await abreNoi(p);
 ok(/En NOI es el #999/.test(await texto('#ajn-lista'))&&/^4 personas/.test(await texto('#ajn-estado')),'si NOI lo tiene con otro número no va');ok(/Aún sin recibo/.test(await texto('#ajn-avisos')),'sin recibo: se menciona');await cierraNoi(p);
 await p.evaluate(()=>{_sinRecibos=true;});await abreNoi(p);ok(/No se pudo comprobar en los recibos/.test(await texto('#ajn-avisos'))&&!await p.isDisabled('#ajn-bajar'),'sin recibos se avisa y se puede generar');await cierraNoi(p);
 eq(errores,[],'NOI sin errores');await cerrar();
}
/* Casos en que la plataforma no sabe cuánto tiene NOI: no lo adivina, lo pregunta. */
async function noiDudas(b){
 const g=gente(),de=(id,x)=>Object.assign(g.find(w=>w.id===id),x),p0={de:362,sdi_de:SDI0},t='2026-12-29T17:00:00Z';de('ana',{sd:401.6});de('beto',{sd:500});g.push(P('lola','A',110,'OFICIAL ALBAÑIL',362),P('mara','A',111,'OFICIAL ALBAÑIL',362));
 const {p,errores,texto,baja,cerrar}=await S.abrir(b,{gente:g,tablas:{config:[
  {clave:'salarios_plan_A',valor:{v:3,vigencia:'2027-01-01',personas:{ana:{...p0,sd:401.6},beto:{...p0,de:500,sd:510},gabo:{...p0,sd:401.6},hugo:{...p0,sd:401.6},lola:{...p0,sd:401.6}},noi:{beto:{s:401.6,f:[362],i:1,t},gabo:{s:362,f:[362],i:1,t:'2026-12-28T17:00:00Z'}},txt:null}},
  {clave:'salarios_plan_B',valor:{v:1,vigencia:'2027-01-01',personas:{},noi:{gabo:{s:401.6,f:[362],i:1,t}},txt:{f:t,x:{lola:[362,401.6,362,210],mara:[362,401.6,362,211]}}}}]}});await abre(p);
 ok(/ya no están en este centro: #201 .*\(ahora en CENTRO DOS\)/.test(await p.locator('#aj-mas').textContent()),'quien se fue a otro centro se menciona');ok(/En CENTRO DOS quedó anotado que en NOI tiene \$401\.60/.test((await valores(p,'gabo'))[3])&&/Va en un TXT de NOI de CENTRO DOS, de \$362\.00 a \$401\.60, y falta contestar/.test((await valores(p,'lola'))[3]),'quien llegó de otro centro con aumento se señala, con lo que de verdad pasó');
 await abreNoi(p);const t1=await texto('#ajn-lista');eq([await p.locator('#ajn-lista tbody tr').count(),/101 [^$]*Su ficha ya decía \$401\.60/.test(t1),/102 [^$]*Su ficha cambió a \$500\.00 por otro lado/.test(t1),/107 [^$]*quedó anotado que en NOI tiene \$401\.60/.test(t1),/110 [^#]*?falta contestar/.test(t1),/111 [^#]*?falta contestar/.test(t1),await p.isDisabled('#ajn-bajar')],[5,true,true,true,true,true,true],'cinco dudas, también de quien no está en el ajuste; ninguna se manda');
 const pone=async(id,v)=>{await p.fill(`[data-ajn-id="${id}"]`,v);await p.locator(`[data-ajn-id="${id}"]`).dispatchEvent('change');await rehecha(p);};
 await pone('ana','362');await pone('beto','500');await pone('gabo','401,60');ok(/Usa punto para los centavos/.test(await toast(p)),'coma en lo que tiene NOI: se avisa');await pone('gabo','401.60');await pone('lola','362');await pone('mara','362');eq(await enTxt(p),['101+$39.60','102+$10.00','110+$39.60'],'con lo que tienen en NOI se calcula su aumento');
 await pone('lola','');ok(/110 [^#]*?falta contestar/.test(await texto('#ajn-lista')),'si se borra, vuelve la pregunta');await pone('lola','362');
 const d=await baja(()=>p.click('#ajn-bajar'));eq(lineas(d).map(x=>[x[0],x[2]]),[['101','39.6'],['102','10'],['110','39.6']],'TXT con lo contestado');eq((await plan(p)).noi.gabo,{s:401.6,f:[362],i:1},'lo contestado se recuerda');
 // Antes de contestar, a una la cambiaron de número y otra se fue de baja.
 await p.evaluate(()=>{_T.trabajadores.find(w=>w.id==='beto').no_trab=190;_T.trabajadores.find(w=>w.id==='ana').estatus='BAJA';});await abre(p);await abreNoi(p);ok(/Salieron con otro número: #190 .*BETO salió con el #102/.test(await texto('#ajn-previo')),'salió con otro número: se dice');
 await p.check('input[name="ajn-imp"][value="parte"]');ok(/#101 .*PERSONA ANA/.test(await texto('#ajn-parte')),'quien ya no está aparece con su nombre');await p.check('input[name="ajn-imp"][value="si"]');ok(/190 [^$]*Salió en el TXT con el #102 y ahora es el #190/.test(await texto('#ajn-lista')),'el aumento pudo caerle a otra persona: se pregunta');
 await p.check('input[name="ajn-imp"][value="no"]');eq(await enTxt(p),['110+$39.60','190+$10.00'],'si no se importó, no hay duda');eq(errores,[],'dudas sin errores');await cerrar();
}
/* Las altas recientes pueden no estar en NOI, o haber entrado ya con el salario nuevo: la duda no se pierde al aplicar, al vaciar ni con otro aumento. */
async function altasNuevas(b){
 const g=gente();for(const id of ['ana','beto'])g.find(w=>w.id===id).fecha_alta='2026-12-21';
 const {p,errores,texto,baja,cerrar}=await S.abrir(b,{gente:g,hoy:'2027-01-04T18:00:00Z'});await abre(p);await varios(p,'MINIMO');await abreNoi(p);
 eq([await enTxt(p),/101 [^$]*Alta reciente sin recibo/.test(await texto('#ajn-lista')),await texto('#ajn-altas')],[['104+$18.12','105+$39.60','107+$39.60'],true,'Ya están en NOI con el salario de su ficha: 2 altas recientes'],'no se da por hecho que ya estén en NOI');
 await p.click('#ajn-altas');eq(await enTxt(p),['101+$39.60','102+$39.60','104+$18.12','105+$39.60','107+$39.60'],'un clic lo confirma');await cierraNoi(p);
 await abreFichas(p);await p.click('#ajf-ya');await p.waitForSelector('#ajf',{state:'detached'});
 // El primer recibo ya trae el salario nuevo o el anterior: no se sabe cuál.
 const recibos=hasta=>p.evaluate(hasta=>{_recibos=['ana','beto'].map((id,i)=>({formato:'XML',documento_id:'d'+id,trabajador_id:id,datos:{numero_empleado_documento:String(101+i),hasta}}));},hasta);
 await recibos('2027-01-10');await abreNoi(p);ok(/101 [^$]*pudo entrar a NOI con \$362\.00 o ya con \$401\.60/.test(await texto('#ajn-lista'))&&await p.locator('#ajn-altas').count()===0,'con la ficha ya cambiada, un recibo posterior no lo aclara');await cierraNoi(p);
 await recibos('2026-12-27');await abreNoi(p);eq((await enTxt(p)).slice(0,2),['101+$39.60','102+$39.60'],'uno anterior sí');await cierraNoi(p);await recibos('2027-01-10');
 await poner(p,'ana','mas','8');await abreNoi(p);ok(/101 [^$]*pudo entrar a NOI/.test(await texto('#ajn-lista')),'con otro aumento encima, la duda sigue');await cierraNoi(p);await poner(p,'ana','nuevo','');
 // No se puede vaciar con aumentos que NOI no tiene.
 await p.click('[data-aj="vaciar"]');eq([/manda a NOI el aumento de 5 personas que ya lo tienen en su ficha: #101/.test(await texto('#aj-estado')),Object.keys((await plan(p)).personas).length],[true,5],'vaciar espera a NOI');
 await abreNoi(p);await p.fill('[data-ajn-id="ana"]','362');await p.keyboard.press('Enter');await p.fill('[data-ajn-id="beto"]','401.60');await p.keyboard.press('Tab');await p.waitForFunction(()=>/\(4\)/.test(document.getElementById('ajn-bajar').textContent));let d=await baja(()=>p.click('#ajn-bajar'));eq(lineas(d).map(x=>[x[0],x[2]]),[['101','39.6'],['104','18.12'],['105','39.6'],['107','39.6']],'a quien ya entró con el nuevo no se le suma');
 await abreNoi(p);await p.check('input[name="ajn-imp"][value="si"]');await p.click('#ajn-bajar');await p.waitForSelector('#ajn',{state:'detached'});await p.click('[data-aj="vaciar"]');await p.waitForFunction(()=>Object.keys(PLATINUM_AJUSTE._estado().plan.personas).length===0&&!PLATINUM_AJUSTE._estado().guardando);
 eq([(await plan(p)).noi,Object.keys((await plan(p)).aplicados).length],[{},5],'NOI al día: ya no hay nada que recordar; para IDSE queda desde cuándo rige');eq(errores,[],'altas recientes sin errores');await cerrar();
}

/* Más casos de NOI: números que cambian después, llegadas de otro centro, meses de por medio y respuestas a medias. */
async function noiMas(b){
 const p0={de:362,sdi_de:SDI0},t='2026-12-29T17:00:00Z',cfg=(valor,k='A')=>({clave:'salarios_plan_'+k,valor:{v:1,vigencia:'2027-01-01',personas:{},noi:{},txt:null,...valor}}),pone=async(p,id,v)=>{await p.fill(`[data-ajn-id="${id}"]`,v);await p.keyboard.press('Tab');await rehecha(p);};
 const recibo=(id,num,hasta)=>({formato:'XML',documento_id:'d'+id+hasta,trabajador_id:id,datos:{numero_empleado_documento:String(num),hasta}});
 {// Cuatro meses después, el alta de diciembre sigue sin saberse; quien llegó de otro centro, tampoco; un alta capturada tarde es sólo un alta.
  const g=gente(),de=(id,x)=>Object.assign(g.find(w=>w.id===id),x);de('ana',{fecha_alta:'2026-12-21',sd:401.6});de('beto',{sd:401.6});de('efra',{sd:401.6});
  const h=(id,quien,accion,fecha,antes)=>({id,obra_id:'A',trabajador_id:quien,accion,fecha,datos_antes:antes?{obra_id:antes}:null,datos_despues:{obra_id:'A'}});
  const {p,errores,texto,cerrar}=await S.abrir(b,{gente:g,hoy:'2027-05-03T18:00:00Z',tablas:{historial:[h(1,'beto','MODIFICACION','2026-12-28T18:00:00Z','B'),h(2,'efra','ALTA','2026-05-06T18:00:00Z'),h(3,'ana','ALTA','2026-12-23T18:00:00Z')],config:[cfg({personas:{ana:{...p0,sd:401.6},beto:{...p0,sd:401.6},efra:{...p0,sd:401.6}},noi:Object.fromEntries(['ana','beto','efra'].map(id=>[id,{s:362,f:[401.6],ap:'2027-01-04',t}]))})]}});await abre(p);await abreNoi(p);
  eq([await enTxt(p),/101 [^$]*Alta reciente: pudo entrar a NOI con/.test(await texto('#ajn-lista')),/102 [^$]*Llegó a este centro el 28\/12\/2026: pudo entrar a NOI con/.test(await texto('#ajn-lista'))],[['105+$39.60'],true,true],'la duda no se aclara con el tiempo, y quien llegó de otro centro también se pregunta');
  ok(/saldría con fecha 01\/01\/2027/.test(await texto('#ajn-avisos'))===false,'lo que ya está en las fichas no avisa de la fecha');await cierraNoi(p);
  // Un recibo de la nómina en que cambió su ficha no prueba nada; uno anterior sí, aunque haya otros más recientes.
  await p.evaluate(xs=>{_recibos=xs;},[recibo('ana',101,'2027-01-03')]);await abreNoi(p);ok(/101 [^$]*Alta reciente/.test(await texto('#ajn-lista')),'la nómina de esa semana se calcula después de cambiar la ficha');await cierraNoi(p);
  await p.evaluate(xs=>{_recibos=xs;},[recibo('ana',101,'2027-05-02'),recibo('ana',101,'2026-12-27')]);await abreNoi(p);eq(await enTxt(p),['101+$39.60','105+$39.60'],'con un recibo de antes, sí');await cierraNoi(p);
  // Meses después, un aumento más saldría con la fecha vieja.
  await poner(p,'efra','mas','8');const arriba=await texto('#aj-arriba').catch(()=>'')+await texto('#aj-avisos');ok(/1 aumento saldría con fecha 01\/01\/2027, la del ajuste anterior/.test(arriba),'aumento con la fecha de hace meses: se avisa');ok(/Su aumento anterior, a \$401\.60, aún no está en NOI/.test((await valores(p,'efra'))[3]),'y que el anterior no ha llegado a NOI');eq(await p.isDisabled('#aj-fecha'),true,'la fecha sigue cerrada mientras NOI no tenga el anterior');
  await p.click('[data-aj="vaciar"]');ok(/Quien ya tiene otro capturado encima \(#105[^)]*\): déjalo en blanco, manda el anterior/.test(await texto('#aj-estado')),'vaciar dice qué hacer con quien tiene dos');eq(errores,[],'meses después sin errores');await cerrar();}
 {// Se contestó que sí, y después: otro número en su ficha, u otro en su recibo.
  const g=gente(),{p,errores,texto,cerrar}=await S.abrir(b,{gente:g,tablas:{config:[cfg({personas:{ana:{...p0,sd:401.6},beto:{...p0,sd:401.6},efra:{...p0,sd:401.6}},noi:Object.fromEntries(['ana','beto','efra'].map((id,i)=>[id,{s:401.6,f:[362],i:1,c:[101,102,105][i],t}]))})]}});await p.evaluate(xs=>{_recibos=xs;_T.trabajadores.find(w=>w.id==='ana').no_trab=190;},[recibo('ana',190,'2026-12-27'),recibo('beto',888,'2026-12-27'),recibo('efra',105,'2026-12-27')]);
  await abre(p);await abreNoi(p);const l=await texto('#ajn-lista');eq([/190 [^$]*Salió en el TXT con el #101 y ahora es el #190/.test(l),/102 [^$]*Salió en el TXT con el #102 y en NOI es el #888/.test(l),/NOI ya tiene el salario nuevo de 1 persona/.test(l),await enTxt(p)],[true,true,true,[]],'el aumento pudo caerle a otra persona');
  await pone(p,'ana','362');eq(await enTxt(p),['190+$39.60'],'con lo que tiene en NOI se calcula');await pone(p,'ana','401.60');ok(/NOI ya tiene el salario nuevo de 2 personas/.test(await texto('#ajn-lista')),'o se da por hecho');
  await p.click('#ajn-bajar');await p.waitForSelector('#ajn',{state:'detached'});eq(sinTD((await plan(p)).noi.ana),{s:401.6,f:[362],i:1},'lo contestado sustituye el número con que salió');eq(errores,[],'números sin errores');await cerrar();}
 {// Lo contestado no se pierde: importes mal escritos, cerrar, falla al guardar, y guardar la respuesta sin descargar.
  const {p,errores,preguntas,texto,baja,di,cerrar}=await S.abrir(b,{gente:gente(),tablas:{config:[cfg({noi:{caro:{s:425,f:[425],t}}})]}});await abre(p);await p.click('[data-aj="automatico"]');await abreNoi(p);eq(await p.isVisible('#ajn-guardar'),false,'nada que guardar todavía');
  await p.click('[data-ajn-id="ana"]');await p.keyboard.press('Control+A');await p.keyboard.type('350,50');let bajo=false;p.once('download',()=>{bajo=true;});{const c=await p.locator('#ajn-bajar').boundingBox();await p.mouse.move(c.x+c.width/2,c.y+c.height/2);await p.mouse.down();await p.waitForTimeout(80);await p.mouse.up();}await rehecha(p);
  eq([bajo,await p.isDisabled('#ajn-bajar'),await p.inputValue('[data-ajn-id="ana"]'),await p.getAttribute('[data-ajn-id="ana"]','aria-invalid'),/PERSONA ANA: Usa punto/.test(await toast(p))],[false,true,'350,50','true',true],'importe mal escrito y clic directo en Descargar: no hay archivo, y se ve cuál es');
  di(false);await p.keyboard.press('Escape');await p.locator('.overlay:has(#ajn) .m-head .x').click();eq([/no se ha guardado/.test(preguntas.at(-1)),await p.locator('#ajn').count()],[true,1],'cerrar pregunta antes de perderlo');di(true);
  await pone(p,'ana','350');eq((await enTxt(p))[0],'101+$51.60','corregido, sigue');await p.click('[data-ajn-id="ana"]');await p.keyboard.type('9');await p.keyboard.press('Escape');eq([await p.inputValue('[data-ajn-id="ana"]'),await p.locator('#ajn').count()],['350.00',1],'Escape deshace sólo ese campo');
  await p.evaluate(()=>{_falla=(t,op)=>t==='config'&&op!=='select'?{message:'sin conexión'}:null;});await p.click('#ajn-bajar');await p.waitForFunction(()=>!document.getElementById('ajn').dataset.bajando);await rehecha(p);eq([bajo,await p.inputValue('[data-ajn-id="ana"]'),await p.isDisabled('#ajn-bajar')],[false,'350.00',false],'si falla al guardar no se cierra ni se pierde lo escrito');await p.evaluate(()=>{_falla=null;});
  await p.click('#ajn-guardar');await p.waitForSelector('#ajn',{state:'detached'});eq([bajo,sinTD((await plan(p)).noi.ana),(await plan(p)).txt],[false,{s:350,f:[362],i:1},null],'se guarda la respuesta sin descargar nada');
  // Marcadas: se dice cuántas quedan fuera del archivo; un número repetido lo es aunque la otra persona no vaya.
  await p.evaluate(()=>{_T.trabajadores.find(w=>w.id==='beto').no_trab=105;});await abre(p);for(const id of ['ana','efra'])await campo(p,id,'marca').check();await abreNoi(p);eq([await enTxt(p),/105 [^$]*Su número está repetido en el centro/.test(await texto('#ajn-lista')),/4 personas más tienen un aumento por mandar y no van en este archivo porque no están marcadas/.test(await texto('#ajn-avisos'))],[['101+$51.60'],true,true],'sólo las marcadas, sin callar a las demás');
  await baja(()=>p.click('#ajn-bajar'));eq(errores,[],'respuestas sin errores');await cerrar();}
 {// El segundo aumento sobre uno que NOI no tiene, en el mismo año: la fecha no se mueve y se puede deshacer.
  const g=gente();Object.assign(g.find(w=>w.id==='ana'),{sd:401.6,sdi:421.4049,sal_semanal:2700});const {p,errores,texto,cerrar}=await S.abrir(b,{gente:g,hoy:'2027-01-20T18:00:00Z',tablas:{config:[cfg({personas:{ana:{sd:410,de:401.6,sdi_de:421.4049,t:'2027-01-12T18:00:00Z',a:{...p0,sd:401.6,t}}},noi:{ana:{s:362,f:[362,401.6],ap:'2027-01-04',t:'2027-01-04T18:00:00Z'}}})]}});await abre(p);
  eq(await p.isDisabled('#aj-fecha'),true,'fecha cerrada');await poner(p,'ana','nuevo','');eq((await valores(p,'ana')).slice(1,2),['401.60'],'en blanco vuelve el primero');await abreNoi(p);eq(await enTxt(p),['101+$39.60'],'y va solo');eq(errores,[],'segundo aumento sin errores');await cerrar();}
}
/* Clics y teclas que antes guardaban de más o de menos. */
async function noiRonda(b){
 const t='2026-12-29T17:00:00Z',p0={de:362,sdi_de:SDI0},cfg=v=>({clave:'salarios_plan_A',valor:{v:1,vigencia:'2027-01-01',personas:{},noi:{},txt:null,...v}});
 {// La ficha cambió a mano, sin «Aplicar a las fichas», y se capturó otro aumento encima: no se sabe si NOI tiene el primero.
  const {p,errores,texto,cerrar}=await S.abrir(b,{gente:gente(),hoy:'2027-01-05T18:00:00Z'});await abre(p);await poner(p,'ana','nuevo','401.60');await poner(p,'beto','nuevo','430');await guarda(p);
  await p.evaluate(()=>{for(const [id,sd] of [['ana',401.6],['beto',401.6]]){const w=_T.trabajadores.find(w=>w.id===id);Object.assign(w,{sd,sdi:421.4049,updated_at:'otro'+id});}});await abre(p);await poner(p,'ana','nuevo','410');await poner(p,'beto','nuevo','430');await abreNoi(p);
  eq([await enTxt(p),/101 [^$]*Su ficha ya decía \$401\.60 sin aplicarse desde aquí/.test(await texto('#ajn-lista')),/102 [^$]*Su ficha ya decía \$401\.60 sin aplicarse desde aquí/.test(await texto('#ajn-lista'))],[[],true,true],'se pregunta cuánto tiene NOI en vez de sumar de menos');
  await p.fill('[data-ajn-id="ana"]','362');await p.keyboard.press('Tab');await rehecha(p);eq(await enTxt(p),['101+$48.00'],'con el salario de NOI va completo');await cierraNoi(p);
  // Al aplicarlo a su ficha tampoco se da por sabido.
  await abreFichas(p);await p.click('#ajf-ya');await p.waitForSelector('#ajf',{state:'detached'});eq((await plan(p)).noi.ana.s,null,'aplicado: se sigue preguntando');eq(errores,[],'cambio a mano sin errores');await cerrar();}
 {// Sin calendario del centro también se sabe quién acaba de llegar.
  const g=gente();g.find(w=>w.id==='ana').sd=401.6;const {p,errores,texto,cerrar}=await S.abrir(b,{gente:g,hoy:'2027-01-06T18:00:00Z',tablas:{historial:[{id:1,obra_id:'A',trabajador_id:'ana',accion:'MODIFICACION',fecha:'2026-12-28T18:00:00Z',datos_antes:{obra_id:'B'},datos_despues:{obra_id:'A'}}],config:[cfg({personas:{ana:{...p0,sd:401.6}},noi:{ana:{s:362,f:[401.6],ap:'2027-01-04',t}}})]}});
  await p.evaluate(()=>{PLATINUM_FALTAS_NOI.calendario=async()=>{throw Error('sin calendario');};});await abre(p);await abreNoi(p);eq([await enTxt(p),/101 [^$]*Llegó a este centro el 28\/12\/2026/.test(await texto('#ajn-lista')),/No se pudo comprobar en los recibos/.test(await texto('#ajn-avisos'))],[[],true,true],'llegada reciente sin calendario: se pregunta');eq(errores,[],'sin calendario, sin errores');await cerrar();}
 {// Otra persona guarda mientras se contesta (o baja el DISPMAG): lo escrito se conserva, menos lo de quien cambió.
  const txt={f:t,por:'otra@example.invalid',x:{dina:[330,348.12,330,104],efra:[362,401.6,362,105]}},{p,errores,texto,baja,cerrar}=await S.abrir(b,{gente:gente(),tablas:{config:[cfg({personas:{ana:{...p0,sd:401.6},beto:{...p0,sd:401.6},dina:{de:330,sdi_de:346.274,sd:348.12},efra:{...p0,sd:401.6}},txt})]}});await abre(p);await abreNoi(p);
  await p.check('input[name="ajn-imp"][value="parte"]');await p.check('[data-ajn-no="dina"]');for(const [id,v] of [['ana','350'],['beto','355']]){await p.fill(`[data-ajn-id="${id}"]`,v);await p.keyboard.press('Tab');await rehecha(p);}
  const otra=x=>p.evaluate(x=>{const c=_T.config[0];c.valor={...c.valor,v:c.valor.v+1,...x,noi:{...c.valor.noi,...x.noi}};},x),va=['101+$51.60','102+$46.60','104+$18.12'];eq(await enTxt(p),va,'contestado');
  await otra({idse:{ana:[{sdi:421.4,fecha:'2027-01-01',t}]},noi:{beto:{s:360,f:[362],i:1,t:'2026-12-29T18:30:00Z'}}});await p.click('#ajn-bajar');await p.waitForFunction(()=>/102[^]*\$41\.60/.test(document.getElementById('ajn-lista')?.textContent||''));
  eq([await enTxt(p),await p.isChecked('input[name="ajn-imp"][value="parte"]'),await p.isChecked('[data-ajn-no="dina"]'),await p.isChecked('[data-ajn-no="efra"]'),await p.isVisible('#ajn-parte'),/Se conserva lo que escribiste/.test(await toast(p))],[['101+$51.60','102+$41.60','104+$18.12'],true,true,false,true,true],'se conserva la respuesta; de quien cambió vale lo nuevo');
  // Ya le importó a una su aumento, y otro centro anotó otra cosa de la otra: lo escrito antes ya no vale para ellas.
  await p.fill('[data-ajn-id="beto"]','350');await p.keyboard.press('Tab');await rehecha(p);await p.evaluate(()=>{_T.config.push({clave:'salarios_plan_B',valor:{v:1,personas:{},noi:{beto:{s:390,f:[390],t:'2026-12-29T18:35:00Z'}},txt:null}});});await otra({noi:{ana:{s:401.6,f:[362],i:1,c:101,t:'2026-12-29T18:35:00Z'}}});await p.click('#ajn-bajar');await p.waitForFunction(()=>/tiene el salario nuevo de 2 personas/.test(document.getElementById('ajn-lista')?.textContent||''));
  eq([await enTxt(p),/102 [^$]*quedó anotado que en NOI tiene \$390\.00/.test(await texto('#ajn-lista'))],[['104+$18.12'],true],'a quien ya se le sumó no se le vuelve a sumar');
  // Si además ya descargó otro TXT, se vuelve a preguntar todo.
  await otra({txt:{...txt,f:'2026-12-29T18:40:00Z'}});await p.click('#ajn-bajar');await p.waitForFunction(()=>/Contesta la pregunta/.test(document.getElementById('ajn-estado')?.textContent||''));eq(await p.locator('input[name="ajn-imp"]:checked').count(),0,'otro TXT: se contesta de nuevo');
  await p.check('input[name="ajn-imp"][value="no"]');const d=await baja(()=>p.click('#ajn-bajar'));eq(lineas(d).map(x=>[x[0],x[2]]),[['104','18.12'],['105','39.6']],'y sale completo');eq(errores,[],'dos personas sin errores');await cerrar();}
 {// Clic instantáneo (panel táctil o equipo lento) en Descargar con el último importe mal escrito; Enter en el último campo.
  const {p,errores,cerrar}=await S.abrir(b,{gente:gente()});await abre(p);await poner(p,'ana','nuevo','420');await poner(p,'beto','nuevo','420');await abreNoi(p);let bajo=0;p.on('download',()=>bajo++);
  await p.click('[data-ajn-id="ana"]');await p.keyboard.press('Control+A');await p.keyboard.type('401,60');const c=await p.locator('#ajn-bajar').boundingBox();await p.mouse.move(c.x+c.width/2,c.y+c.height/2);await p.mouse.down();await p.mouse.up();await rehecha(p);await p.waitForTimeout(150);
  eq([bajo,await p.locator('#ajn').count(),(await plan(p)).txt,await p.isDisabled('#ajn-bajar')],[0,1,null,true],'clic de 0 ms: no hay archivo con el importe viejo');
  await p.fill('[data-ajn-id="ana"]','401.6');await p.keyboard.press('Enter');await rehecha(p);eq(await p.evaluate(()=>document.activeElement.dataset.ajnId),'beto','Enter pasa al siguiente');
  await p.fill('[data-ajn-id="beto"]','4o0');await p.keyboard.press('Enter');await p.waitForFunction(()=>document.activeElement?.getAttribute('aria-invalid')==='true');eq([await p.evaluate(()=>document.activeElement.dataset.ajnId),await p.isDisabled('#ajn-bajar')],['beto',true],'mal escrito en el último: Enter regresa a él');
  await p.keyboard.press('Control+A');await p.keyboard.type('400');await p.keyboard.press('Enter');await p.waitForFunction(()=>document.activeElement?.id==='ajn-bajar');eq([await enTxt(p),bajo],[['101+$18.40','102+$20.00'],0],'corregido: Enter lo toma y pasa a Descargar');eq(errores,[],'teclado de NOI sin errores');await cerrar();}
}
async function pantallaMas(b){
 const golpe=async(p,s)=>{const c=await p.locator(s).first().boundingBox();await p.mouse.move(c.x+c.width/2,c.y+c.height/2);await p.mouse.down();await p.waitForTimeout(60);await p.mouse.up();await rehecha(p);};
 const {p,errores,texto,cerrar}=await S.abrir(b,{gente:gente(),hoy:'2027-01-04T18:00:00Z'});await abre(p);await poner(p,'ana','mas','6');
 await campo(p,'beto','nuevo').click();await p.keyboard.type('410,50');await golpe(p,'[data-aj="guardar"]');eq([await p.evaluate(()=>_T.config.length),/PERSONA BETO: Usa punto/.test(await toast(p))],[0,true],'importe mal escrito y clic directo en Guardar: no guarda sin él y dice de quién es');
 await golpe(p,'[data-aj="guardar"]');await guardado(p);eq(Object.keys((await plan(p)).personas),['ana'],'el siguiente clic sí guarda');
 // Buscar por palabras, en cualquier orden.
 for(const q of ['persona ana','ana persona','oficial 101 ana']){await p.fill('#aj-buscar',q);eq(await p.locator('tr[data-aj-id]').evaluateAll(xs=>xs.map(x=>x.dataset.ajId)),['ana'],'busca «'+q+'»');}await p.fill('#aj-buscar','');
 // Dos clics en «Aplicar a las fichas» con la red lenta: una sola ventana, y el botón espera.
 await p.click('[data-aj="automatico"]');await guarda(p);await p.evaluate(()=>{const r=sb.rpc;sb.rpc=async(...a)=>{await new Promise(k=>{window._leyo=k;});return r(...a);};});await golpe(p,'[data-aj="fichas"]');eq([await p.isDisabled('[data-aj="fichas"]'),await texto('#aj-pie')],[true,'Leyendo los valores fiscales…'],'dice qué espera');
 // Lo que se captura mientras tanto también va.
 await poner(p,'caro','nuevo','450');await p.evaluate(()=>_leyo());await p.waitForSelector('#ajf-ya:not([disabled])');eq([await p.locator('#ajf').count(),(await plan(p)).personas.caro.sd,/103 [^#]*\$450\.00/.test(await texto('#ajf-lista'))],[1,450,true],'lo capturado mientras leía quedó guardado y en la lista');await p.locator('.overlay:has(#ajf) .m-head .x').click();
 eq(errores,[],'pantalla sin errores');await cerrar();
 // Mientras carga, o si no cargó, buscar y filtrar no rompen nada.
 {const {p,errores,texto,cerrar}=await S.abrir(b,{gente:gente()});await p.evaluate(()=>{window._pasa=null;_antes=async t=>{if(t==='trabajadores'&&!window._pasa)await new Promise(r=>window._pasa=r);return false;};PLATINUM_AJUSTE.abrir();});await p.waitForFunction(()=>window._pasa);await p.fill('#aj-buscar','ana');await p.evaluate(()=>_pasa());await p.waitForSelector('tr[data-aj-id]');eq(await p.locator('tr[data-aj-id]').count(),1,'lo buscado mientras cargaba se aplica al terminar');
  await p.evaluate(()=>{_antes=null;_falla=t=>t==='trabajadores'?{message:'sin conexión'}:null;closeModal();PLATINUM_AJUSTE.abrir();});await p.waitForSelector('[data-aj="reintentar"]');await p.selectOption('#aj-ver','CON');ok(/No se pudo consultar/.test(await texto('#aj-estado'))&&await p.isVisible('[data-aj="reintentar"]'),'sin conexión, filtrar no quita el aviso');eq(errores,[],'cargas sin errores');await cerrar();}
}

async function compartido(b){
 const {p,errores,preguntas,texto,di,cerrar}=await S.abrir(b,{gente:gente()});await abre(p);
 const otra=(personas,mas={})=>p.evaluate(({personas,mas})=>{_antes=(t,op)=>{if(t!=='config'||op!=='select')return false;const c=_T.config.find(x=>x.clave==='salarios_plan_A'),v=c?.valor||{v:0,vigencia:'2027-01-01',personas:{}},n={...v,v:v.v+1,personas:{...v.personas,...personas},...mas};if(c)c.valor=n;else _T.config.push({clave:'salarios_plan_A',valor:n});return true;};},{personas,mas});
 await poner(p,'ana','mas','6');await otra({beto:{sd:405,de:362,sdi_de:SDI0}},{noi:{beto:{s:380,f:[362],i:1}},txt:{f:'2026-12-29T17:00:00Z',por:'otra@example.invalid',x:{dina:[330,340,330]}}});await guarda(p);
 {const q=await plan(p);eq([Object.keys(q.personas).sort(),q.v,(await valores(p,'beto'))[1],preguntas.length,q.noi,Object.keys(q.txt.x)],[['ana','beto'],2,'405.00',0,{beto:{s:380,f:[362],i:1}},['dina']],'dos personas a la vez: se conservan los cambios de ambas y lo anotado de NOI');}
 await poner(p,'beto','mas','10');await otra({beto:{sd:408,de:362,sdi_de:SDI0}});di(false);await p.click('[data-aj="guardar"]');await guardado(p);
 eq([/Alguien más guardó otro salario/.test(preguntas.at(-1)),(await plan(p)).personas.beto.sd,(await valores(p,'beto'))[1]],[true,408,'408.00'],'misma persona: pregunta y, si no, queda lo del otro');
 await poner(p,'beto','mas','12');await otra({beto:{sd:409,de:362,sdi_de:SDI0}});di(true);await guarda(p);eq((await plan(p)).personas.beto.sd,413.6,'si se acepta, queda lo mío');
 // La otra pantalla sólo leyó una ficha más reciente: no hay nada que preguntar y se queda ese dato.
 {const q=preguntas.length;await poner(p,'ana','mas','7');await otra({ana:{sd:407.6,de:365,sdi_de:383}});await guarda(p);eq([preguntas.length,(await plan(p)).personas.ana],[q,{sd:408.6,de:365,sdi_de:383}],'mismo salario con otra base: se combina sin preguntar');await poner(p,'ana','mas','6');await guarda(p);}
 // Choque justo entre leer y escribir: se vuelve a intentar.
 await poner(p,'dina','mas','5');await p.evaluate(SDI0=>{_antes=(t,op)=>{if(t!=='config'||op!=='update')return false;const c=_T.config[0];c.valor={...c.valor,v:c.valor.v+1,personas:{...c.valor.personas,efra:{sd:402,de:362,sdi_de:SDI0}}};return true;};},SDI0);await guarda(p);
 eq([(await plan(p)).personas.dina.sd,(await plan(p)).personas.efra.sd],[353.12,402],'choque al escribir: no se pierde ninguno');
 await p.evaluate(()=>{_falla=(t,op)=>t==='config'&&op!=='select'?{message:'sin conexión'}:null;});await poner(p,'gabo','mas','3');await p.click('[data-aj="guardar"]');await p.waitForFunction(()=>/sin guardar/.test(document.getElementById('aj-pie').textContent));eq([(await valores(p,'gabo'))[1],(await plan(p)).personas.gabo],['404.60',undefined],'si falla, lo escrito sigue en pantalla');await p.evaluate(()=>{_falla=null;});
 // Mientras se guarda se sigue escribiendo en otra persona.
 await p.evaluate(()=>{_antes=async(t,op)=>{if(t!=='config'||op!=='update')return false;await new Promise(r=>window._suelta=r);return true;};});await p.click('[data-aj="guardar"]');await p.waitForFunction(()=>window._suelta);await campo(p,'caro','nuevo').focus();await p.keyboard.type('45');await p.evaluate(()=>_suelta());await p.waitForFunction(()=>!/Guardando/.test(document.getElementById('aj-pie').textContent));await p.keyboard.type('0');await p.keyboard.press('Enter');
 eq([(await valores(p,'caro'))[1],(await plan(p)).personas.gabo.sd],['450.00',404.6],'guardar no borra lo que se está escribiendo');await guarda(p);
 // Otro cambio de la otra persona mientras se contesta la pregunta: se vuelve a preguntar, no se pisa.
 await poner(p,'beto','mas','20');await otra({beto:{sd:409.5,de:362,sdi_de:SDI0}});{const q=preguntas.length;p.once('dialog',()=>{});await p.evaluate(SDI0=>{const c0=window.confirm;let n=0;window.confirm=m=>{n++;window._preguntas=n;if(n===1){const c=_T.config[0];c.valor={...c.valor,v:c.valor.v+1,personas:{...c.valor.personas,beto:{sd:409.9,de:362,sdi_de:SDI0}}};return true;}window.confirm=c0;return false;};},SDI0);await p.click('[data-aj="guardar"]');await guardado(p);
  eq([await p.evaluate(()=>_preguntas),(await plan(p)).personas.beto.sd,preguntas.length-q],[2,409.9,0],'dos cambios ajenos seguidos: dos preguntas');}
 // Antes de un archivo se vuelve a leer lo guardado por otros.
 await p.evaluate(SDI0=>{const c=_T.config[0];c.valor={...c.valor,v:c.valor.v+1,txt:null,personas:{...c.valor.personas,ana:{sd:415,de:362,sdi_de:SDI0}}};_T.trabajadores.find(w=>w.id==='dina').sd=340;},SDI0);await abreNoi(p);
 ok(/101 [^#]*\$415\.00/.test(await texto('#ajn-lista'))&&/Su ficha cambió a \$340\.00/.test(await texto('#ajn-lista')),'el TXT sale con lo último guardado y con la ficha de este momento');await cierraNoi(p);
 // Su ficha cambió: escribir el mismo salario y Enter lo confirma.
 eq((await valores(p,'dina'))[1],'353.12','quedó por revisar');await campo(p,'dina','nuevo').focus();await p.keyboard.press('Enter');eq([(await valores(p,'dina'))[1],/Su ficha cambió/.test((await valores(p,'dina'))[3])],['353.12',false],'Enter sobre el mismo salario lo confirma');await guarda(p);
 // Vaciar con cambios de otra persona en medio no los borra.
 await p.evaluate(()=>{let n=0;_antes=(t,op)=>{if(t!=='config'||op!=='select'||++n<3)return false;const c=_T.config[0];c.valor={...c.valor,v:c.valor.v+1};return true;};});await p.click('[data-aj="vaciar"]');await p.waitForFunction(()=>/vuelve a vaciarlo/.test(document.body.textContent));ok(Object.keys((await plan(p)).personas).length>3,'si alguien guardó mientras tanto, no se vacía');
 // Cambiar de centro mientras se guarda no traba la pantalla.
 await p.waitForFunction(()=>!PLATINUM_AJUSTE._estado().guardando);await p.evaluate(()=>{_antes=null;});await poner(p,'ana','mas','30');await p.evaluate(()=>{_suelta=null;_antes=async(t,op)=>{if(t!=='config'||op!=='update')return false;await new Promise(r=>window._suelta=r);return true;};});await p.click('[data-aj="noi"]');await p.waitForFunction(()=>window._suelta);await p.selectOption('#aj-centro','B');await p.waitForSelector('tr[data-aj-id="hugo"]');await p.evaluate(()=>_suelta());await p.waitForTimeout(150);
 eq([await p.locator('#ajn').count(),(await plan(p)).personas.ana.sd],[0,431.6],'lo que se guardaba se guardó y no se abre la ventana del otro centro');await poner(p,'hugo','mas','3');await guarda(p);eq((await plan(p,'B')).personas.hugo.sd,404.6,'y el nuevo centro se puede trabajar');
 eq(errores,[],'compartido sin errores');await cerrar();
}

/* La fecha en que rige: no se arrastra a otro ajuste, no se mueve con fichas ya cambiadas y no se pisa la de otra persona. */
async function fecha(b){
 const p1={sd:401.6,de:362,sdi_de:SDI0,t:'2026-12-29T18:00:00Z'},cfg=valor=>[{clave:'salarios_plan_A',valor}];
 {const {p,errores,cerrar}=await S.abrir(b,{gente:gente(),hoy:'2027-06-07T18:00:00Z',tablas:{config:cfg({v:4,vigencia:'2027-01-01',personas:{},noi:{},txt:null})}});await abre(p);eq([await p.inputValue('#aj-fecha'),await p.isDisabled('[data-aj="guardar"]')],['2027-06-07',true],'un ajuste vacío no conserva la fecha del anterior');
  await poner(p,'ana','mas','6');await guarda(p);eq((await plan(p)).vigencia,'2027-06-07','y se guarda la de ahora');eq(errores,[],'fecha sin errores');await cerrar();}
 const {p,errores,preguntas,texto,di,cerrar}=await S.abrir(b,{gente:gente(),hoy:'2027-01-04T18:00:00Z',tablas:{config:cfg({v:1,vigencia:'2027-01-01',personas:{ana:p1},noi:{},txt:null})}});await abre(p);
 const pone=async f=>{await p.fill('#aj-fecha',f);await p.locator('#aj-fecha').dispatchEvent('change');},ajena=(vigencia,mas)=>p.evaluate(([vigencia,mas])=>{const c=_T.config[0];c.valor={...c.valor,v:c.valor.v+1,vigencia,...mas};},[vigencia,mas||{}]);
 await pone('2027-01-16');await ajena('2027-02-01');di(false);await p.click('[data-aj="guardar"]');await guardado(p);eq([/Otra persona puso que este ajuste rige desde el 01\/02\/2027\. ¿Cambiarlo al 16\/01\/2027\?/.test(preguntas.at(-1)),(await plan(p)).vigencia,await p.inputValue('#aj-fecha')],[true,'2027-02-01','2027-02-01'],'dos fechas: se pregunta y se puede dejar la otra');di(true);
 await poner(p,'beto','mas','6');await ajena('2027-01-01');{const q=preguntas.length;await guarda(p);eq([preguntas.length,await p.inputValue('#aj-fecha'),/Otra persona cambió la fecha: ahora rige desde el 01\/01\/2027/.test(await toast(p))],[q,'2027-01-01',true],'si yo no la cambié, se avisa que cambió');}
 // Otra persona aplicó a las fichas mientras aquí se cambiaba la fecha.
 await pone('2027-01-16');await ajena('2027-01-01',{aplicados:{ana:[{sd:401.6,sdi:421.4049,desde:'2027-01-01',t:p1.t,ap:'2027-01-04T17:00:00Z'}]}});await p.click('[data-aj="guardar"]');await guardado(p);eq([(await plan(p)).vigencia,/La fecha quedó en el 01\/01\/2027: ya hay fichas con ese aumento/.test(await toast(p))],['2027-01-01',true],'con fichas ya cambiadas la fecha no se mueve');
 await p.evaluate(()=>{Object.assign(_T.trabajadores.find(w=>w.id==='ana'),{sd:401.6,sdi:421.4049});});await abre(p);eq([await p.isDisabled('#aj-fecha'),/La fecha en que rige ya no se cambia/.test(await p.locator('#aj-mas').textContent())],[true,true],'y el campo se cierra, con su explicación');
 eq(errores,[],'fecha compartida sin errores');await cerrar();
}
/* Detalles que hacían perder trabajo: filtros que esconden a quien se acaba de capturar, segundos aumentos sin querer, clics perdidos. */
async function detalles(b){
 const muchos=[...gente(),P('nora','A',120,'OFICIAL ALBAÑIL',362,{fecha_alta:null}),...Array.from({length:230},(_,i)=>P('m'+i,'B',500+i,'OFICIAL ALBAÑIL',362))],{p,errores,preguntas,texto,di,cerrar}=await S.abrir(b,{gente:muchos,hoy:'2027-01-04T18:00:00Z'});await abre(p);
 // Un aumento que no llega al mínimo sigue contando como bajo el mínimo.
 const bajo=()=>p.locator('#aj-stats .stat',{hasText:'Siguen bajo'}).locator('.n').innerText().then(Number),antes=await bajo();await poner(p,'ana','nuevo','390');eq([await bajo(),/Es menos que el mínimo de su oficio/.test((await valores(p,'ana'))[3])],[antes,true],'subir sin llegar al mínimo no lo resuelve');
 await p.click('[data-aj="automatico"]');eq([await bajo(),(await valores(p,'ana'))[1],/ya tiene otro salario nuevo capturado: #101/.test(preguntas.at(-1))],[0,'401.60',true],'el botón también los sube, preguntando');
 ok(/Sin fecha de ingreso: su SDI va con 12 días/.test((await valores(p,'nora'))[3]),'sin fecha de ingreso se avisa');
 // Repetir una acción no borra el SDI escrito a mano.
 await poner(p,'ana','sdi','430');await varios(p,'MINIMO');eq((await valores(p,'ana'))[2],'430','el mismo salario conserva su SDI');await poner(p,'ana','sdi','');await guarda(p);
 // Ya en su ficha: sumar otra vez pregunta antes de dar un segundo aumento.
 await abreFichas(p);await p.click('#ajf-ya');await p.waitForSelector('#ajf',{state:'detached'});await campo(p,'ana','marca').check();await campo(p,'caro','marca').check();di(false);await varios(p,'SUMAR',5);eq([/1 de estas personas ya tiene el aumento de este ajuste en su ficha: #101/.test(preguntas.at(-1)),await nuevos(p,'ana','caro')],[true,['401.60','435.00']],'cancelar: sólo sube el resto');
 di(true);await varios(p,'PORCENTAJE',10);eq(await nuevos(p,'ana','caro'),['441.76','473.00'],'aceptar: otro aumento encima');
 // «Subirlas a su mínimo»: el clic cuenta aunque la celda anterior haga desaparecer un aviso de arriba.
 await p.selectOption('#aj-centro','B');await p.waitForSelector('tr[data-aj-id="hugo"]');
 {const caja=campo(p,'m1','marca'),y=()=>caja.boundingBox().then(c=>c.y);await campo(p,'hugo','mas').click();await p.keyboard.type('5');const c=await caja.boundingBox(),y0=c.y;await p.mouse.move(c.x+c.width/2,c.y+c.height/2);await p.mouse.down();await rehecha(p);const y1=await y();await p.mouse.up();await rehecha(p);
  eq([y1,await caja.isChecked(),(await valores(p,'hugo'))[1],await y()>y0],[y0,true,'406.60',true],'el clic que cierra una celda no se pierde: el aviso de arriba aparece después');await caja.uncheck();await poner(p,'hugo','nuevo','');}
 // Tampoco si el equipo va lento y lo pendiente del clic anterior se atiende cuando ya se presionó otra vez.
 await p.evaluate(()=>{const f=window.setTimeout;window._tarde=[];window.setTimeout=(g,ms,...a)=>ms?f(g,ms,...a):_tarde.push(g);window._normal=()=>{window.setTimeout=f;for(const g of _tarde.splice(0))g();};});
 {const caja=campo(p,'m1','marca');await campo(p,'hugo','mas').click();await p.keyboard.type('5');const c=await caja.boundingBox();await p.mouse.move(c.x+c.width/2,c.y+c.height/2);await p.mouse.down();await p.evaluate(()=>_normal());const c1=await caja.boundingBox();await p.mouse.up();await rehecha(p);eq([c1.y,await caja.isChecked(),(await valores(p,'hugo'))[1]],[c.y,true,'406.60'],'con el equipo lento, tampoco se pierde el clic');await caja.uncheck();await poner(p,'hugo','nuevo','');}
 await p.selectOption('#aj-ver','BAJO');eq(await texto('#aj-pagina span'),'1–100 de 231','con filtro');
 for(const id of ['hugo','m0','m1'])await poner(p,id,'mas','5');eq([await texto('#aj-pagina span'),await campo(p,'m0','mas').inputValue()],['1–100 de 231','5'],'quien se captura no desaparece de la lista');
 await p.click('#aj-pagina [data-p="1"]');eq(await p.locator('tr[data-aj-id]').first().getAttribute('data-aj-id'),'m99','la página siguiente no se salta a nadie');await poner(p,'m99','mas','4');await guarda(p);eq([await texto('#aj-pagina span'),await p.locator('tr[data-aj-id]').first().getAttribute('data-aj-id')],['1–100 de 227','m2'],'al guardar la lista se actualiza');
 eq(errores,[],'detalles sin errores');await cerrar();
}
async function fichas(b){
 {const {p,texto,cerrar}=await S.abrir(b,{gente:gente()});await abre(p);await p.click('[data-aj="automatico"]');await abreFichas(p,/Todavía/);
  eq([await p.isDisabled('#ajf-ya'),/a partir del 01\/01\/2027/.test(await texto('#ajf-avisos'))],[true,true],'antes de que rija no se aplica');await cerrar();}
 const cierre=(estado,desde,hasta)=>({id:estado,obra_id:'A',semana:40,estado,snapshot:{desde,hasta}});
 {const {p,texto,cerrar}=await S.abrir(b,{gente:gente(),hoy:'2027-01-02T18:00:00Z',tablas:{control_cierres_nomina:[cierre('AUTORIZADO','2026-12-28','2027-01-03')]}});await abre(p);await p.click('[data-aj="automatico"]');await abreFichas(p,/Todavía/);
  ok(/Ya se autorizó la S40 \(28\/12\/2026 al 03\/01\/2027\)/.test(await texto('#ajf-avisos'))&&await p.isDisabled('#ajf-ya'),'nómina autorizada sin terminar: espera');await p.locator('.overlay:has(#ajf) .m-head .x').click();
  await p.evaluate(()=>{_T.control_cierres_nomina=[];_sinFiscales=true;});await abreFichas(p,/Todavía/);ok(/No se pudieron leer los valores fiscales/.test(await texto('#ajf-avisos'))&&await p.isDisabled('#ajf-ya'),'sin los valores fiscales de este momento no se guarda un neto');await cerrar();}
 const {p,errores,texto,baja,cerrar}=await S.abrir(b,{gente:gente(),hoy:'2027-01-04T18:00:00Z',tablas:{control_cierres_nomina:[cierre('BORRADOR','2026-12-28','2027-01-03')]}});await abre(p);eq(await p.inputValue('#aj-fecha'),'2027-01-01','en enero sigue siendo el día primero');
 await p.click('[data-aj="automatico"]');await abreFichas(p);ok(/Sin autorizar: la S40/.test(await texto('#ajf-avisos')),'nóminas anteriores sin autorizar: se avisa');
 await p.evaluate(()=>{_T.trabajadores.find(w=>w.id==='beto').updated_at='otra';_falla=(t,op,v)=>t==='trabajadores'&&op==='update'&&v.sd===348.12?{message:'fallo de prueba'}:null;});
 await p.click('#ajf-ya');await p.waitForFunction(()=>/de 5 fichas actualizadas/.test(document.getElementById('ajf-estado')?.textContent||''));
 eq([await texto('#ajf-estado'),/102 [^0-9]*Su ficha cambió mientras tanto/.test(await texto('#ajf-avisos')),/104 [^0-9]*fallo de prueba/.test(await texto('#ajf-avisos'))],['3 de 5 fichas actualizadas.',true,true],'lo que no se pudo aplicar se dice, con su motivo');
 eq(await p.evaluate(()=>['ana','beto','dina','caro'].map(id=>{const w=_T.trabajadores.find(x=>x.id===id);return [w.sd,w.sdi];})),[[401.6,421.4049],[362,SDI0],[330,346.274],[430,451.2055]].map(x=>x),'salario y SDI en su ficha; nadie más cambia');
 ok(await p.evaluate(()=>{const w=_T.trabajadores.find(x=>x.id==='ana');return w.sal_semanal===redondearCentavos(nominaPeriodo(w,{faltas:0,fecha:'2027-01-04'}).neto);}),'neto con el mismo cálculo de la nómina');eq(await p.evaluate(()=>_cargas),[['A',{trasGuardar:['trabajadores']}]],'el padrón se vuelve a leer');
 eq([(await plan(p)).noi.ana,(await plan(p)).aplicados.ana.map(h=>[h.sd,h.sdi,h.desde,h.ap.slice(0,10)])],[{s:362,f:[362,401.6],ap:'2027-01-04'},[[401.6,421.4049,'2027-01-01','2027-01-04']]],'antes de cambiar la ficha se anotó lo que NOI tiene y desde cuándo rige');
 await p.click('#ajf-cerrar');await p.evaluate(()=>{_falla=null;});eq([(await valores(p,'ana'))[3],await texto('tr[data-aj-id="ana"] [data-aj-c="hoy"]')],['Ya está en su ficha','$401.60 Antes $362.00'],'queda señalado, con lo que gana hoy');await p.selectOption('#aj-ver','PENDIENTE');eq(await p.locator('tr[data-aj-id]').evaluateAll(xs=>xs.map(x=>x.dataset.ajId)),['beto','dina'],'los que faltan se pueden filtrar');
 await abreFichas(p);await p.click('#ajf-ya');await p.waitForSelector('#ajf',{state:'detached'});eq(await p.evaluate(()=>['beto','dina'].map(id=>_T.trabajadores.find(x=>x.id===id).sd)),[401.6,348.12],'al reintentar se completan');
 ok(/Todas las fichas ya tienen el salario nuevo/.test(await texto('#aj-pie')),'dice que ya se puede vaciar');await p.selectOption('#aj-ver','TODOS');
 // Aplicado a las fichas: repetir una acción no vuelve a subir, y quitar no pierde el renglón.
 await varios(p,'MINIMO');ok(/6 ya ganan eso o más/.test(await texto('#aj-estado')),'subir al mínimo otra vez no cambia nada');await varios(p,'QUITAR');ok(/5 ya tienen el aumento en su ficha y se conservan/.test(await texto('#aj-estado')),'quien ya lo tiene en su ficha se conserva');
 await poner(p,'ana','nuevo','');eq((await valores(p,'ana'))[1],'401.60','borrarlo tampoco');
 await abreNoi(p);const d=await baja(()=>p.click('#ajn-bajar'));eq(d.bytes.toString('latin1').split('\r\n')[1],'101\t2\t39.6\t01/01/2027','TXT de NOI después de aplicar');
 // Segundo aumento: parte de la ficha, y a NOI va todo lo que le falta.
 await poner(p,'ana','mas','4');eq([(await valores(p,'ana'))[1],/\+\$4\.00 · 1\.0 %/.test(await fila(p,'ana').innerText())],['405.60',true],'un segundo aumento parte de lo que gana hoy');
 await abreNoi(p);await p.check('input[name="ajn-imp"][value="no"]');eq((await enTxt(p))[0],'101+$43.60','no importado: el aumento completo de los dos');await p.check('input[name="ajn-imp"][value="si"]');eq(await enTxt(p),['101+$4.00'],'importado: sólo el segundo');await cierraNoi(p);
 await poner(p,'ana','nuevo','');eq((await valores(p,'ana')).slice(1),['401.60','421.4049','Ya está en su ficha'],'al quitar el segundo vuelve el primero');await guarda(p);
 // Un neto que quedó con valores viejos se recalcula sólo si se pide.
 await p.evaluate(()=>{_T.trabajadores.find(w=>w.id==='ana').sal_semanal=2000;});await abre(p);await abreFichas(p,/Todas/);eq([await p.isDisabled('#ajf-ya'),/de 1 persona que ya tiene su salario nuevo/.test(await texto('.overlay:has(#ajf-extra) .cmp-vacios'))],[true,true],'sin marcar no cambia nada');
 await p.check('#ajf-extra');await p.click('#ajf-ya');await p.waitForSelector('#ajf',{state:'detached'});ok(await p.evaluate(()=>_T.trabajadores.find(w=>w.id==='ana').sal_semanal>2000&&_T.trabajadores.find(w=>w.id==='ana').sd===401.6),'recalcula SDI y neto');
 // Con la lista abierta, otra persona cambia el ajuste: no se aplica lo viejo.
 await poner(p,'caro','nuevo','450');await abreFichas(p);const antes=await p.evaluate(()=>_esc.filter(x=>x.t==='trabajadores').length);await p.evaluate(()=>{const c=_T.config[0];c.valor={...c.valor,v:c.valor.v+1,personas:{...c.valor.personas,caro:{...c.valor.personas.caro,sd:445}}};});await p.click('#ajf-ya');await p.waitForFunction(()=>/→ \$445\.00/.test(document.getElementById('ajf-lista')?.textContent||''));
 eq([await p.evaluate(()=>_esc.filter(x=>x.t==='trabajadores').length),/Otra persona cambió este ajuste/.test(await toast(p))],[antes,true],'se vuelve a mostrar con lo último');await p.waitForSelector('#ajf-ya:not([disabled])');await p.click('#ajf-ya');await p.waitForSelector('#ajf',{state:'detached'});eq(await p.evaluate(()=>_T.trabajadores.find(w=>w.id==='caro').sd),445,'y entonces se aplica');
 // NOI ya los tiene: se contesta y se puede empezar otro ajuste.
 await abreNoi(p);await p.check('input[name="ajn-imp"][value="si"]');eq(await enTxt(p),['103+$15.00'],'sólo falta el último');await baja(()=>p.click('#ajn-bajar'));await abreNoi(p);await p.check('input[name="ajn-imp"][value="si"]');await p.click('#ajn-bajar');await p.waitForSelector('#ajn',{state:'detached'});await p.click('[data-aj="vaciar"]');await p.waitForFunction(()=>Object.keys(PLATINUM_AJUSTE._estado().plan.personas).length===0&&!PLATINUM_AJUSTE._estado().guardando);
 eq([(await plan(p)).noi,await p.isDisabled('#aj-fecha')],[{},false],'sin pendientes en NOI');
 eq(errores,[],'fichas sin errores');await cerrar();
}
/* Mientras se escriben las fichas: no se puede cambiar de centro a medias, cerrar pregunta y siempre se dice cuántas quedaron. */
async function fichasLentas(b){
 const {p,errores,preguntas,di,texto,cerrar}=await S.abrir(b,{gente:gente(),hoy:'2027-01-04T18:00:00Z'});await abre(p);await p.click('[data-aj="automatico"]');await abreFichas(p);
 await p.evaluate(()=>{window._pasan=[];_falla=null;const f=sb.from;sb.from=t=>{const x=f(t),th=x.then;let up=false;const u=x.update;x.update=v=>{up=true;return u(v);};x.then=(a,b)=>(t==='trabajadores'&&up?new Promise(r=>_pasan.push(r)):Promise.resolve()).then(()=>new Promise((r,j)=>th(r,j))).then(a,b);return x;};});
 await p.click('#ajf-ya');await p.waitForFunction(()=>_pasan.length===3);eq(await p.evaluate(()=>[document.getElementById('aj-root').inert,/Aplicando/.test(document.getElementById('aj-pie').textContent)]),[true,true],'mientras se aplican no se toca lo de abajo');
 di(false);await p.keyboard.press('Escape');eq([/Se están aplicando/.test(preguntas.at(-1)),await p.locator('#ajf').count()],[true,1],'cerrar pregunta');di(true);await p.keyboard.press('Escape');await p.waitForSelector('#ajf',{state:'detached'});await p.keyboard.press('Escape');await p.waitForSelector('#aj-root',{state:'detached'});
 await p.evaluate(()=>{for(const r of _pasan.splice(0))r();});await p.waitForFunction(()=>/3 de 5 fichas actualizadas en CENTRO UNO; 2 quedaron igual/.test(document.body.textContent));
 eq(await p.evaluate(()=>_T.trabajadores.filter(w=>w.obra_id==='A'&&w.sd===401.6||w.sd===348.12).length),3,'se detuvo donde dijo');await abre(p);eq([await p.evaluate(()=>document.getElementById('aj-root').inert),/Con aumento/.test(await texto('#aj-stats'))],[false,true],'al volver se puede seguir');
 eq(errores,[],'fichas lentas sin errores');await cerrar();
}

async function otros(b){
 {const {p,errores,texto,cerrar}=await S.abrir(b,{gente:gente(),vip:false,tablas:{config:[{clave:'salarios_plan_A',valor:{v:1,vigencia:'2027-01-01',personas:{ana:{sd:407.6,de:362,sdi_de:SDI0}}}}]}});await abre(p);
  eq([await campo(p,'ana','nuevo').isDisabled(),await campo(p,'ana','nuevo').inputValue(),await p.isVisible('#aj-botones button'),await p.isVisible('#aj-varios'),await p.isVisible('#aj-bajo'),await p.isDisabled('#aj-fecha')],[true,'407.60',false,false,false,true],'sin acceso total sólo se consulta');ok(/sólo consulta/.test(await texto('#aj-avisos')),'y se dice');eq(errores,[],'consulta sin errores');await cerrar();}
 {const {p,errores,texto,baja,preguntas,cerrar}=await S.abrir(b,{gente:gente(),vista:{width:390,height:844}});await p.evaluate(()=>{_falla=t=>t==='trabajadores'?{message:'sin conexión'}:null;PLATINUM_AJUSTE.abrir();});await p.waitForSelector('[data-aj="reintentar"]');ok(/No se pudo consultar/.test(await texto('#aj-estado')),'sin conexión: se dice y se puede reintentar');await p.evaluate(()=>{_falla=null;});await p.click('[data-aj="reintentar"]');await p.waitForSelector('tr[data-aj-id]');
  await p.click('[data-aj="automatico"]');await p.evaluate(()=>{_T.trabajadores.find(w=>w.id==='dina').curp='';});await p.click('[data-aj="idse"]');await p.waitForSelector('#idse-tabla tbody tr[data-idse-fila]');
  eq([await p.isChecked('input[name="idse-tipo"][value="AJUSTE"]'),await p.isDisabled('#idse-semana'),/desde el 01\/01\/2027/.test(await texto('#idse-estado')),/a partir del 01\/01\/2027/.test(await texto('#idse-avisos'))],[true,true,true,true],'IDSE abre con el ajuste y avisa desde cuándo se sube');
  await p.selectOption('#idse-op-trabajador','3');const d=await baja(()=>p.locator('[data-idse-rp]').first().click()),r=d.bytes.toString('latin1').split('\r\n');
  ok(/^DISPMAG_AJUSTE_X1234567890_CENTRO_UNO_2027-01-01\.txt$/.test(d.nombre),'nombre del TXT');ok(r.slice(0,-1).every(x=>x.length===168),'168 posiciones');const x=r.find(x=>x.includes('PERSONA ANA'));eq([/042140/.test(x),/01012027/.test(x),/ 07 /.test(x.slice(120))],[true,true,true],'SDI 421.40, fecha y movimiento 07');
  await p.click('.arch-sistemas button:has-text("NOI")');await p.waitForSelector('tr[data-aj-id="ana"]');eq((await valores(p,'ana'))[1],'401.60','de vuelta en NOI, el ajuste sigue');
  await p.locator('[data-aj="vaciar"]').click();await p.waitForFunction(()=>/Aún no hay/.test(document.getElementById('aj-pie').textContent)&&!PLATINUM_AJUSTE._estado().guardando);eq([(await plan(p)).personas,/Quitar a todas/.test(preguntas.at(-1))],[{},true],'vaciar empieza otro ajuste');
  await p.evaluate(()=>PLATINUM_ARCHIVOS.ir('IDSE'));await p.waitForSelector('#idse-tabla tbody tr');ok(!await p.isVisible('#idse-ajuste')&&!await p.isChecked('input[name="idse-tipo"][value="AJUSTE"]'),'sin ajuste, esa opción no aparece');eq(errores,[],'teléfono e IDSE sin errores');await cerrar();}
}
/* Ninguna ventana se desborda, tampoco las de encima, y sus botones se alcanzan. */
async function ventanas(b){
 const g=gente();for(const w of g)Object.assign(w,{primer_apellido:'APELLIDOLARGUISIMO',nombres:w.nombres+' DE LOS DOLORES'});
 const {p,errores,cerrar}=await S.abrir(b,{gente:g,hoy:'2027-01-04T18:00:00Z',tablas:{config:[{clave:'salarios_plan_A',valor:{v:1,vigencia:'2027-01-01',personas:{ana:{sd:407.6,de:362,sdi_de:SDI0},beto:{sd:407.6,de:380,sdi_de:SDI0},efra:{sd:407.6,de:362,sdi_de:SDI0}},noi:{efra:{s:380,f:[370],i:1}},txt:{f:'2026-12-29T17:00:00Z',por:'otra@example.invalid',x:{ana:[362,400,362],beto:[362,400,362]}}}}]}});
 for(const w of [390,768,1024,1366]){
  await p.setViewportSize({width:w,height:844});await abre(p);const mide=id=>p.evaluate(id=>{const x=document.getElementById(id),pie=x.closest('.modal').querySelector('.m-foot').getBoundingClientRect();return [document.documentElement.scrollWidth-innerWidth,x.scrollWidth-x.clientWidth,pie.right<=innerWidth+1];},id);
  eq(await mide('aj-root'),[0,0,true],'ajuste a '+w+' px');await abreNoi(p);await p.check('input[name="ajn-imp"][value="parte"]');eq(await mide('ajn'),[0,0,true],'TXT de NOI a '+w+' px');await cierraNoi(p);
  await abreFichas(p);eq(await mide('ajf'),[0,0,true],'fichas a '+w+' px');await p.locator('.overlay:has(#ajf) .m-head .x').click();await p.evaluate(()=>closeModal(true));
 }
 eq(errores,[],'ventanas sin errores');await cerrar();
}
