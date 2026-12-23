// Números de trabajador: aplicar los del NOI, guardar la ficha y liberar los de la papelera nunca deja a nadie sin número
// ni borra uno sin decirlo. Código real de los módulos 04, 05 y 29; base simulada con el candado uq_trab_obra_num. Datos ficticios.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),{parseHTML}=require('linkedom');
const {document}=parseHTML('<html><body><div id="modals"></div><div id="toasts"></div></body></html>');
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),b,m);n++;};
const code=[],busco=new Set(['centroDeNOI','fichaDeNOI','numeroClave','numerosPlan','numeroEspera','numeroCambiar','numeroLeer','numerosDeshacer','numerosAplicar','numerosDetalle','numerosAviso','aplicarVN',
 'restoreVersion',
 'numeroTitular','numeroOcupado','validateWorker','openPapelera','liberarNumeroPapelera','restaurarTrabajador','fullName']);
for(const p of ['00-configuracion-utilidades','04-padron-expedientes','05-alta-edicion','06-movimientos-historial','29-bajas-creditos-motor']){const s=fs.readFileSync('frontend/modulos/'+p+'.js','utf8');
 for(const x of acorn.parse(s,{ecmaVersion:'latest'}).body){const nom=x.id?.name||x.declarations?.[0]?.id?.name;if(busco.has(nom)){code.push(s.slice(x.start,x.end));busco.delete(nom);}}}
eq([...busco],[],'todas las funciones existen');
// --- Base simulada: cada escritura es atómica y respeta el candado, incluida la papelera.
const db={filas:[],escrituras:0,peticiones:0,falla:null,corte:null,lecturaFalla:false,rls:null,entre:null};
function consulta(){
 const q={f:[],val:null,sel:null,lim:null};
 const correr=()=>{
  const pet=++db.peticiones;db.entre?.(pet);
  const pasa=db.filas.filter(r=>q.f.every(f=>f(r)));if(q.ord)pasa.sort((a,b)=>b[q.ord]-a[q.ord]);
  if(!q.val){if(db.lecturaFalla||db.corte?.(pet))return {data:null,error:{message:'Failed to fetch'}};return {data:pasa.slice(0,q.lim??1e9).map(r=>({...r})),error:null};}
  const i=++db.escrituras,modo=db.falla?.(i)||db.corte?.(pet);
  if(modo==='codigo')return {data:null,error:{code:'57014',message:'canceling statement due to statement timeout'}};
  if(modo==='antes')return {data:null,error:{message:'Failed to fetch'}};
  const van=pasa.filter(r=>!db.rls||db.rls(r)),previo=van.map(r=>({...r}));
  for(const r of van){const nuevo={...r,...q.val};
   if(nuevo.no_trab!=null&&db.filas.some(o=>o!==r&&o.obra_id===nuevo.obra_id&&o.no_trab===nuevo.no_trab)){van.forEach((x,j)=>Object.assign(x,previo[j]));
    return {data:null,error:{code:'23505',message:'duplicate key value violates unique constraint "uq_trab_obra_num"'}};}
   Object.assign(r,q.val);}
  if(modo==='despues')return {data:null,error:{message:'Failed to fetch'}};
  return {data:q.sel?van.map(r=>({...r})):null,error:null};};
 const api={select(c){q.sel=c;return api;},update(v){q.val=v;return api;},eq(k,v){q.f.push(r=>v!=null&&r[k]===v);return api;},is(k,v){q.f.push(r=>(r[k]??null)===v);return api;},
  in(k,v){q.f.push(r=>v.includes(r[k]));return api;},order(k,o){if(o?.ascending===false)q.ord=k;return api;},gt(k,v){q.f.push(r=>r[k]>v);return api;},limit(l){q.lim=l;return api;},then(a,b){return Promise.resolve().then(correr).then(a,b);}};
 return api;}
const avisos=[],confirmados=[];let responder=true,admin=true;
const box={window:null,document,console,Map,Set,Number,String,Array,Object,Math,Promise,RegExp,JSON,Error,Date,
 $:id=>document.getElementById(id),esc:s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])),fmtD:s=>String(s||''),
 toast:(m,c)=>avisos.push([c||'',m]),confirm:m=>{confirmados.push(m);return responder;},markWrite(){},esAdmin:()=>admin,USER:{id:'u',email:'admin@ejemplo.test'},
 OBRA:{id:'A',nombre:'CENTRO A',empresa_codigo:'X'},OBRAS:[{id:'A',nombre:'CENTRO A'},{id:'B',nombre:'CENTRO B'}],WORKERS:[],loadObraData:async()=>{},refreshCounts(){},
 modal:h=>{document.getElementById('modals').innerHTML=h;},closeModal:()=>{if(document.getElementById('worker-form-body'))return;document.getElementById('modals').innerHTML='';},
 modal2:h=>{const d=document.createElement('div');d.innerHTML=h;document.getElementById('modals').appendChild(d);},setTimeout:f=>{f();},_HIST:[],IGNORE_H:['id','updated_at'],CHEQUE_SIN_RESTAURAR:'',
 sb:{from:t=>{assert.equal(t,'trabajadores');return consulta();}},fetchAllRows:q=>q(),
 RX:{curp:/^.{18}$/,rfc:/./,nss:/^\d{11}$/,clabe:/^\d{18}$/,cp:/^\d{5}$/,tel:/^\d{10}$/,mail:/@/},valMark(){},bankFromClabe:()=>'',nssDigitoOk:()=>true,nssDeOtraPersona:()=>null};
box.window=box;vm.createContext(box);vm.runInContext(code.join('\n'),box);
const F=(id,no,mas={})=>({id,obra_id:'A',no_trab:no,estatus:'ACTIVO',eliminado:false,primer_apellido:'PERSONA',segundo_apellido:'',nombres:id.toUpperCase(),...mas});
const poner=filas=>{db.filas=filas;db.escrituras=db.peticiones=0;db.falla=db.corte=db.entre=null;document.getElementById('modals').innerHTML='';db.lecturaFalla=false;db.rls=null;avisos.length=confirmados.length=0;responder=true;box.closeModal();};
const numeros=()=>Object.fromEntries(db.filas.map(r=>[r.id,r.no_trab]));
const texto=()=>document.getElementById('modals').textContent.replace(/\s+/g,' ');
// Marca los cambios como lo hace la ventana del verificador.
const aplicar=async pares=>{box._VN=pares.map(([id,num])=>({w:{...db.filas.find(r=>r.id===id)},e:{clave:num},numDif:true}));
 document.getElementById('modals').innerHTML='<div id="vn-out"></div>'+pares.map((_,i)=>`<input type="checkbox" id="vn-n-${i}">`).join('');pares.forEach((_,i)=>{document.getElementById('vn-n-'+i).checked=true;});
 await vm.runInContext('aplicarVN()',box);};
(async()=>{
 // 1) El caso real: 54–58 pasan a 50–54 y el 52 lo ocupa una ficha en la papelera.
 poner([F('a',54),F('b',55),F('c',56),F('d',58),F('z',52,{eliminado:true,estatus:'PENDIENTE'})]);
 await aplicar([['a',50],['b',51],['c',52],['d',54]]);
 eq(numeros(),{a:50,b:51,c:56,d:54,z:52},'los demás cambian y quien no puede conserva su número');
 ok(/PERSONA C → #52: lo tiene PERSONA Z, que está en la papelera/.test(confirmados[0]),'la confirmación dice quién lo ocupa');
 ok(/No cambiaron/.test(texto())&&/PERSONA C/.test(texto())&&/PERSONA Z, que está en la papelera/.test(texto())&&/Liberar número/.test(texto()),'el resultado queda a la vista');ok(!document.getElementById('vn-out'),'el verificador se cierra al aplicar');
 ok(!/Quedaron sin número/.test(texto()),'nadie quedó sin número');
 // 2) Sin permiso de administrador se indica a quién pedirlo.
 admin=false;poner([F('c',56),F('z',52,{eliminado:true})]);await aplicar([['c',52]]);
 eq([numeros(),db.escrituras,confirmados.length],[{c:56,z:52},0,0],'si nada procede no escribe ni pregunta');ok(document.getElementById('vn-out')&&document.getElementById('vn-n-0'),'el verificador sigue abierto debajo del aviso');ok(/sólo lo puede liberar el administrador/.test(texto()),'explica quién lo libera');admin=true;
 // 3) Cadena detenida: quien esperaba el número de la persona omitida también conserva el suyo.
 poner([F('a',1),F('b',2),F('c',3),F('z',9,{estatus:'BAJA'})]);await aplicar([['a',9],['b',1],['c',2]]);
 eq([numeros(),db.escrituras],[{a:1,b:2,c:3,z:9},0],'toda la cadena se detiene');ok(/PERSONA Z, dado de baja/.test(texto()),'identifica a la baja');
 // 4) Cadena, intercambio de dos y de tres; sin escrituras de más.
 poner([F('a',1),F('b',2),F('c',3)]);await aplicar([['b',1],['c',2],['a',4]]);eq([numeros(),db.escrituras],[{a:4,b:1,c:2},3],'cadena en una escritura por persona');
 eq(avisos,[['ok','✔ 3 cambio(s) del NOI aplicados a la base.']],'éxito');eq(texto(),'','sin ventana cuando todo quedó');
 poner([F('a',1),F('b',2)]);await aplicar([['a',2],['b',1]]);eq(numeros(),{a:2,b:1},'intercambio de dos');
 poner([F('a',1),F('b',2),F('c',3),F('d',null)]);await aplicar([['a',2],['b',3],['c',1],['d',7]]);eq(numeros(),{a:2,b:3,c:1,d:7},'círculo de tres y alguien sin número');
 // 5) Mismo número para dos personas, ficha retirada después de leer el reporte y centros distintos.
 poner([F('a',1),F('b',2)]);await aplicar([['a',7],['b',7]]);eq(numeros(),{a:1,b:2},'número repetido en el reporte');ok(/más de una persona/.test(texto()),'lo explica');
 poner([F('a',1),F('b',2,{obra_id:'B'})]);await aplicar([['a',7],['b',7]]);eq(numeros(),{a:7,b:7},'el mismo número en otro centro sí procede');
 poner([F('a',1,{eliminado:true})]);await aplicar([['a',7]]);eq(numeros(),{a:1},'no cambia fichas de la papelera');
 // 6) Cancelar y permisos: sin filas actualizadas no se cuenta como aplicado.
 poner([F('a',1)]);responder=false;await aplicar([['a',7]]);eq([numeros(),db.escrituras],[{a:1},0],'cancelar no escribe');
 poner([F('a',1)]);db.rls=()=>false;await aplicar([['a',7]]);eq(numeros(),{a:1},'sin permiso');ok(/no puede modificarla/.test(texto())&&avisos.at(-1)[0]==='err','lo informa como error');
 // 7) Si no se pueden leer los números actuales no se toca nada; si falla la lectura final, se pide revisar.
 poner([F('a',1)]);db.lecturaFalla=true;await aplicar([['a',7]]);eq([numeros(),db.escrituras],[{a:1},0],'sin lectura no escribe');
 poner([F('a',1)]);db.falla=()=>{db.lecturaFalla=true;return null;};await aplicar([['a',7]]);eq([avisos.at(-1)[0],texto()],['ok',''],'lo confirmado cuenta aunque falle la lectura final');
 poner([F('a',1)]);db.falla=()=>{db.lecturaFalla=true;return 'despues';};await aplicar([['a',7]]);ok(/No se pudo confirmar/.test(texto())&&/PERSONA A · tenía el #1/.test(texto()),'sin respuesta ni lectura: revisar');
 poner([F('c',3),F('a',1),F('b',2)]);db.corte=k=>k>=4?'antes':null;await aplicar([['c',8],['a',2],['b',1]]);eq(numeros(),{c:8,a:null,b:2},'corte total a medio intercambio');
 ok(/Quedaron sin número.*PERSONA A · tenía el #1 · en NOI #2/.test(texto())&&/1 cambio\(s\) aplicados y 2 con error/.test(texto()),'dice quién quedó sin número aunque no regrese la conexión');
 poner([F('a',1),F('b',2)]);db.corte=k=>k>=4&&k<=8?'antes':null;await aplicar([['a',2],['b',1]]);eq(numeros(),{a:1,b:2},'corte breve: recupera su número');
 poner([F('a',1),F('b',2),F('c',3),F('d',4)]);db.corte=k=>k>=3&&k<=16?'antes':null;await aplicar([['a',2],['b',1],['c',4],['d',3]]);eq(numeros(),{a:1,b:2,c:3,d:4},'la conexión vuelve después de los intentos: se devuelve y no se abren más intercambios');ok(/PERSONA C · #4 en NOI · no se intentó/.test(texto()),'lo explica');
 poner([F('a',1),F('b',2)]);db.falla=k=>[2,4,6].includes(k)?'codigo':null;await aplicar([['a',2],['b',1]]);eq(numeros(),{a:1,b:2},'la base tarda varias veces seguidas: se insiste');
 for(const c of [[['a',2],['b',1]],[['a',2],['b',3],['c',1]]])for(let i=1;i<=6;i++)for(let j=i;j<=8;j++){poner([F('a',1),F('b',2),F('c',3)]);db.falla=k=>k===i||k===j?'codigo':null;await aplicar(c);ok(Object.values(numeros()).every(x=>x!=null),'la base tarda dos veces: '+JSON.stringify([c.length,i,j,numeros()]));}
 poner([F('a',1),F('b',2)]);db.falla=k=>k===1?'despues':null;await aplicar([['a',9],['b',1]]);eq([numeros(),texto()],[{a:9,b:1},''],'respuesta perdida pero guardada: sigue la cadena');
 // 8) Una falla en cualquier escritura (antes o después de guardarse) no deja a nadie sin número.
 const casos=[[['a',2],['b',1]],[['a',2],['b',3],['c',1]],[['a',2],['b',3],['c',4],['d',1]],[['a',9],['b',1],['c',2],['d',3]],[['a',2],['b',1],['c',4],['d',3]]];
 for(const c of casos)for(let i=1;i<=10;i++)for(const modo of ['antes','despues']){
  poner([F('a',1),F('b',2),F('c',3),F('d',4)]);db.falla=k=>k===i?modo:null;await aplicar(c);
  const v=Object.values(numeros());ok(v.every(x=>x!=null)&&new Set(v).size===4,JSON.stringify([c,i,modo,numeros()]));
  const quedo=numeros(),mal=c.filter(([id,x])=>quedo[id]!==x),t=texto();
  ok(mal.every(([id])=>t.includes('PERSONA '+id.toUpperCase())),'lo que no quedó se informa: '+JSON.stringify([c,i,modo]));
  ok(mal.length?avisos.at(-1)[0]==='err':avisos.at(-1)[0]==='ok','el aviso dice lo que quedó');}
 // 9) Al azar, con conexión perdida en cualquier momento: sin duplicados, sin tocar a otros y nadie sin número en silencio.
 let semilla=7;const az=m=>{let t=semilla+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)%m;};let sinNumero=0,cortes=0;
 for(let v=0;v<15000;v++){
  const tot=3+az(6),nums=[...Array(tot+3).keys()].map(x=>x+1).sort(()=>az(3)-1);
  poner(Array.from({length:tot},(_,i)=>F('p'+i,az(8)?nums[i]:null,az(6)?{}:az(2)?{eliminado:true}:{estatus:'BAJA'})));
  const antes=numeros(),van=db.filas.filter(r=>!r.eliminado&&az(4)),rota=az(2)&&van.every(r=>r.no_trab),sel=van.map((r,i)=>[r.id,rota?van[(i+1)%van.length].no_trab:1+az(tot+3)]).filter(([id,x])=>antes[id]!==x);
  if(!sel.length)continue;
  const corte=az(3)?0:2+az(12),dura=[1,3,12,1e9][az(4)],modo=['antes','despues','codigo'][az(3)];if(corte){cortes++;db.corte=k=>k>=corte&&k<corte+dura?modo:null;}
  await aplicar(sel);
  const q=numeros(),t=texto(),vivos=Object.values(q).filter(x=>x!=null);
  assert(new Set(vivos).size===vivos.length,'duplicado');
  for(const r of db.filas){const s=sel.find(([id])=>id===r.id);
   if(!s)assert.equal(q[r.id],antes[r.id],'persona no elegida');
   else{assert([antes[r.id],s[1],null].includes(q[r.id]),'número ajeno');
    if(q[r.id]!==s[1])assert(t.includes('PERSONA '+r.id.toUpperCase()),'no informado');
    if(q[r.id]==null&&antes[r.id]!=null){sinNumero++;assert(corte&&dura>12,'sin número aunque volvió la conexión');assert(/Quedaron sin número|No se pudo confirmar/.test(t)&&t.includes('PERSONA '+r.id.toUpperCase()+' · tenía el #'+antes[r.id]),'sin número en silencio');}}}
 }
 n++;ok(cortes>1000&&sinNumero>50,'se probaron cortes a medio intercambio');
 // 10) Persona con fichas en dos centros: la del centro del reporte y la vigente antes que la baja, sin importar el orden.
 const enA=F('enA',10,{curp:'C1',nss:'1',estatus:'BAJA'}),enB=F('enB',53,{obra_id:'B',curp:'C1',nss:'1'}),gente=(o,k)=>Array.from({length:3},(_,i)=>F(k+i,i+70,{obra_id:o,curp:k+i,nss:k+i}));
 for(const fichas of [[enA,enB,...gente('A','x'),...gente('B','y')],[...gente('B','y'),...gente('A','x'),enB,enA]]){
  const elige=(clave,c)=>box.fichaDeNOI(fichas,{curp:'C1',nss:'1',clave},c)?.id;
  eq([box.centroDeNOI(fichas,[{curp:'C1'},{curp:'x0'},{curp:'x1'},{curp:'y0'}]),box.centroDeNOI(fichas,[{curp:'y0'},{curp:'y1'}]),box.centroDeNOI(fichas,[{curp:'C1'}])],['A','B','B'],'centro del reporte');
  eq([elige(12,'A'),elige(10,'B'),elige(12,'C'),elige(10,'C')],['enA','enB','enB','enB'],'ficha del centro del reporte');}
 // Personal transferido: con baja en A y vigente en B, el reporte de B se compara con B aunque A esté abierto; el viejo de A, con A.
 const trans=[1,2,3].flatMap(i=>[F('v'+i,i,{curp:'T'+i,estatus:'BAJA'}),F('n'+i,80+i,{curp:'T'+i,obra_id:'B'})]);
 eq([[11,12,13],[1,2,3],[81,12,13]].map(c=>box.centroDeNOI(trans,c.map((clave,i)=>({curp:'T'+(i+1),clave})))),['B','A','B'],'reporte de personal transferido');
 box.OBRA={id:'B'};eq(box.centroDeNOI([...trans,F('ajena',50,{curp:'X'})],[{curp:'T1',clave:9},{curp:'X',clave:50}]),'B','empate: el centro abierto');box.OBRA={id:'A',nombre:'CENTRO A',empresa_codigo:'X'};
 const doble=[F('baja',49,{curp:'C1',estatus:'BAJA'}),F('viva',53,{curp:'C1'})];eq(box.fichaDeNOI(doble,{curp:'C1',nss:'',clave:49},'A').id,'viva','la baja no oculta a la vigente');
 eq([box.fichaDeNOI([enA],{curp:'Z',nss:'1',clave:1},'A').id,box.fichaDeNOI([enA],{curp:'Z',nss:'9',clave:1},'A')??null],['enA',null],'por NSS o sin ficha');
 // 11) Guardar la ficha con un número ocupado dice quién lo tiene; otros errores siguen igual.
 poner([F('z',52,{eliminado:true}),F('y',60),F('w',61,{estatus:'BAJA'})]);const dup={code:'23505',message:'duplicate key value violates unique constraint "uq_trab_obra_num"'};
 ok(/El número 52 ya lo tiene PERSONA Z, que está en la papelera\. No se guardó ningún cambio\. Usa otro número o libéralo en 🗑 Papelera/.test(await box.numeroOcupado(dup,'A',52)),'papelera');
 admin=false;ok(/pide al administrador/.test(await box.numeroOcupado(dup,'A',52)),'papelera sin ser administrador');admin=true;
 ok(/PERSONA Y\. No se guardó/.test(await box.numeroOcupado(dup,'A',60))&&/PERSONA W, dado de baja/.test(await box.numeroOcupado(dup,'A',61)),'activo y baja');
 db.lecturaFalla=true;ok(/otra ficha de este centro \(puede estar en la papelera\)/.test(await box.numeroOcupado(dup,'A',52)),'sin poder leer quién');db.lecturaFalla=false;
 ok(/El siguiente libre es el 62\./.test(await box.numeroOcupado(dup,'A',52,true))&&/vuelve a guardar/.test(await box.numeroOcupado(dup,'A',null,true)),'alta: siguiente libre y número automático');ok(/El siguiente libre es el 63\./.test(await box.numeroOcupado(dup,'A',62,true)),'nunca sugiere el mismo número');
 eq([await box.numeroOcupado({code:'23505',message:'otra_llave'},'A',52),await box.numeroOcupado({message:'permission denied'},'A',52),await box.numeroOcupado(null,'A',52)],['','',''],'otros errores');
 // 12) Dejar vacío el número de alguien que lo tenía pide confirmación.
 const ficha={nombres:'PERSONA P',observaciones:'',forma_pago:'CHEQUE',obra_id:'A'};box.WORKERS=[F('p',53),F('s',null)];
 const avisa=(no,id)=>box.validateWorker({...ficha,no_trab:no},id,{marcar:false}).warns.filter(x=>/SIN NÚMERO/.test(x)).length;
 eq([avisa(null,'p'),avisa(53,'p'),avisa(49,'p'),avisa(null,'s'),avisa(null,null)],[1,0,0,0,0],'aviso de número vacío');
 // 13) Papelera: muestra el número, lo libera sólo el administrador y restaurar avisa si quedó sin número.
 poner([F('z',52,{eliminado:true}),F('y',null,{eliminado:true}),F('v',60)]);await box.openPapelera();
 ok(/#52 ocupado/.test(texto())&&/Sin número/.test(texto()),'papelera con números');eq((document.getElementById('modals').innerHTML.match(/liberarNumeroPapelera\('z',52,this\)/g)||[]).length,1,'un botón por número');
 admin=false;await box.liberarNumeroPapelera('z',52);eq(numeros(),{z:52,y:null,v:60},'sólo el administrador');admin=true;
 responder=false;await box.liberarNumeroPapelera('z',52);eq(numeros().z,52,'cancelar');responder=true;
 await box.liberarNumeroPapelera('z',51);ok(numeros().z===52&&/cambió/.test(avisos.at(-1)[1]),'número distinto al mostrado');
 await box.liberarNumeroPapelera('v',60);eq(numeros().v,60,'nunca a una ficha vigente');
 await box.liberarNumeroPapelera('z',52);eq([numeros(),db.filas[0].eliminado],[{z:null,y:null,v:60},true],'libera y sigue en la papelera');eq(avisos.at(-1),['ok','El número 52 quedó libre.'],'lo confirma');
 await box.restaurarTrabajador('z');ok(/sin número: asígnalo/.test(avisos.at(-1)[1]),'restaurar avisa');
 // 14) Salarios: se escriben igual que antes, junto a los números y aunque alguno se omita.
 poner([F('a',1,{sd:100,sdi:104,sal_semanal:700}),F('b',2,{sd:100,sdi:104,sal_semanal:900}),F('z',9,{eliminado:true})]);
 box._VN=['a','b'].map((id,i)=>({w:{...db.filas[i]},e:{clave:[5,9][i],sd:200,sdi:210,quincenal:3000},numDif:true,sdDif:true,sdiDif:true,quinDif:i===1}));
 document.getElementById('modals').innerHTML='<div id="vn-out"></div>'+[0,1].map(i=>['n','s','sdi','q'].map(k=>`<input type="checkbox" id="vn-${k}-${i}">`).join('')).join('');document.querySelectorAll('input').forEach(x=>{x.checked=true;});
 await Promise.all([box.aplicarVN(),box.aplicarVN()]);
 eq(db.filas.slice(0,2).map(r=>[r.no_trab,r.sd,r.sdi,r.sal_semanal]),[[5,200,210,1400],[2,200,210,3000]],'SD, SDI y sueldo; el semanal sigue al SD sólo si era SD×7');eq(db.escrituras,6,'doble clic: se aplica una sola vez');
 // 15) Otra persona corrige los números mientras se confirma: no se deshace lo suyo. Un número tomado en el instante se informa.
 poner([F('a',1),F('b',2)]);db.entre=k=>{if(k===2){db.filas[1].no_trab=9;db.filas[0].no_trab=2;}};await aplicar([['a',2],['b',1]]);eq(numeros(),{a:2,b:9},'conserva la corrección ajena');
 poner([F('a',1),F('b',2)]);db.entre=k=>{if(k===2)db.filas[0].no_trab=null;};await aplicar([['a',2],['b',1]]);eq(numeros(),{a:null,b:2},'lo que otra persona vació no se vuelve a llenar');ok(/Quedaron sin número.*PERSONA A/.test(texto()),'y se informa');
 poner([F('a',57),F('b',10)]);db.entre=k=>{if(k===3)db.filas.push(F('n',57));};await aplicar([['a',10],['b',57]]);eq(numeros(),{a:null,b:10,n:57},'número tomado en el instante');ok(/Quedaron sin número.*PERSONA A · tenía el #57/.test(texto()),'lo informa');
 poner([F('a',null),F('b',2),F('c',null),F('z',9,{eliminado:true})]);db.entre=k=>{if(k===2){db.filas[0].no_trab=99;db.filas[1].no_trab=3;}};await aplicar([['a',5],['b',6],['c',9]]);
 ok(/PERSONA A · #5 en NOI · ahora tiene el #99/.test(texto())&&/PERSONA B · #6 en NOI · ahora tiene el #3/.test(texto())&&/PERSONA C · #9 en NOI · sin número · lo tiene PERSONA Z/.test(texto()),'dice el número que tienen ahora');
 // 16) El aviso no reemplaza una ficha que se abrió mientras tanto.
 poner([F('c',56),F('d',58),F('z',52,{eliminado:true})]);db.entre=k=>{if(k===2)document.getElementById('modals').innerHTML='<div id="worker-form-body">captura</div>';};await aplicar([['c',52],['d',54]]);
 ok(document.getElementById('worker-form-body')?.textContent==='captura'&&/Resultado de los números/.test(texto()),'la captura se conserva y el aviso va encima');document.getElementById('modals').innerHTML='';
 poner([F('c',56),F('d',58),F('z',52,{eliminado:true})]);let esperas=0;const reloj=box.setTimeout;box.setTimeout=f=>{if(++esperas===3)document.getElementById('modals').innerHTML='';f();};
 db.entre=k=>{if(k===2)document.getElementById('modals').innerHTML='<div id="worker-form-body" data-busy="1"></div>';};await aplicar([['c',52],['d',54]]);box.setTimeout=reloj;ok(esperas===3&&/Resultado de los números/.test(texto()),'si se está guardando otra ficha, el aviso espera');box.closeModal();
 // 17) Historial › Restaurar no quita el número y explica si el anterior está ocupado.
 poner([F('a',2),F('b',1)]);box._HIST=[{id:1,trabajador_id:'a',datos_antes:{obra_id:'A',no_trab:null,puesto:'X'},datos_despues:{no_trab:2},fecha:'2026-12-23'},{id:2,trabajador_id:'b',datos_antes:{obra_id:'A',no_trab:2},datos_despues:{no_trab:1},fecha:'2026-12-23'}];
 await box.restoreVersion(1);eq([numeros(),db.filas[0].puesto],[{a:2,b:1},'X'],'restaura lo demás y conserva el número');await box.restoreVersion(2);ok(/El número 2 ya lo tiene PERSONA A/.test(avisos.at(-1)[1]),'explica quién lo tiene');
 poner([F('p',81,{obra_id:'B'}),F('q',81)]);box._HIST=[{id:3,trabajador_id:'p',datos_antes:{obra_id:'A',no_trab:null},datos_despues:{obra_id:'B',no_trab:81},fecha:'2026-12-23'}];await box.restoreVersion(3);ok(/El número 81 ya lo tiene PERSONA Q/.test(avisos.at(-1)[1]),'cambio de centro sin número anterior');
 // 18) Las pantallas usan estas funciones.
 const fuente=(m,a,b)=>{const s=fs.readFileSync('frontend/modulos/'+m+'.js','utf8'),i=s.indexOf(a);return s.slice(i,s.indexOf(b,i));};
 ok(/fichaDeNOI\(allW\|\|\[\],e,centro\)/.test(fuente('29-bajas-creditos-motor','async function verificarNOI','/* --- ASISTENTE'))&&/numeroOcupado\(error,w\.obra_id,w\.no_trab,!id\)/.test(fuente('05-alta-edicion','async function saveWorker','/* Quién ocupa')),'verificador y ficha conectados');
 console.log('Números de trabajador: '+n+' comprobaciones correctas · '+cortes+' cortes de conexión simulados, '+sinNumero+' avisados');
})().catch(e=>{console.error(e);process.exit(1);});
