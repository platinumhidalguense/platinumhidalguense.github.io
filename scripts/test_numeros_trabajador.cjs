// Números de trabajador: aplicar los del NOI, guardar la ficha y liberar los de la papelera nunca deja a nadie sin número
// ni borra uno sin decirlo. Código real de los módulos 04, 05, 06 y 29; base simulada con el candado uq_trab_obra_num y con la
// operación única del servidor que intercambia los números del NOI (aquí un modelo de su contrato). Datos ficticios.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),{parseHTML}=require('linkedom');
const {document}=parseHTML('<html><body><div id="modals"></div><div id="toasts"></div></body></html>');
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),b,m);n++;};
const code=[],busco=new Set(['centroDeNOI','fichaDeNOI','vnFicha','vnNeto','vnRiesgos','vnOpciones','aplicarVN','exigeEdicion','unaVez','motivoNoGuardado','guardarCaptura',
 'IGNORE_H','CAMPOS_BANCO','HIST_NO_RESTAURA','CAMPO_FICHA','campoFicha','valorFicha','histIgual','histCambios','histRestaurables','restoreVersion','confirmarRestauracion',
 'numeroTitular','esNumeroOcupado','numeroOcupado','errorGuardarTrabajador','fechasIncongruentes','sueldoIncongruente','validateWorker','openPapelera','liberarNumeroPapelera','restaurarTrabajador','personaFichas','personaTexto','fullName']);
for(const p of ['00-configuracion-utilidades','04-padron-expedientes','05-alta-edicion','06-movimientos-historial','29-bajas-creditos-motor']){const s=fs.readFileSync('frontend/modulos/'+p+'.js','utf8');
 for(const x of acorn.parse(s,{ecmaVersion:'latest'}).body){const nom=x.id?.name||x.declarations?.[0]?.id?.name;if(busco.has(nom)){code.push(s.slice(x.start,x.end).replace(/^(const|let) /,'var '));busco.delete(nom);}}}
eq([...busco],[],'todas las funciones existen');
// --- Base simulada: cada escritura es atómica y respeta el candado, incluida la papelera.
const db={filas:[],escrituras:0,peticiones:0,falla:null,corte:null,lecturaFalla:false,rls:null,entre:null,rpc:[],servidor:null,sinRpc:false};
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
  in(k,v){q.f.push(r=>v.includes(r[k]));return api;},order(k,o){if(o?.ascending===false)q.ord=k;return api;},gt(k,v){q.f.push(r=>r[k]>v);return api;},limit(l){q.lim=l;return api;},maybeSingle(){q.una=true;return api;},or(){return api;},neq(k,v){q.f.push(r=>r[k]!==v);return api;},then(a,b){return Promise.resolve().then(correr).then(r=>q.una?{...r,data:r.data?.[0]||null}:r).then(a,b);}};
 return api;}
/* Contrato de control_aplicar_noi: todos los números juntos; quien no puede recibir el suyo conserva el que tenía y se dice
   por qué; el salario de cada persona se guarda completo. Una ficha que cambió desde que se leyó no se toca. */
function aplicarEnServidor({personas}){
 const falla={},pide={},de=id=>db.filas.find(r=>r.id===id);
 for(const p of personas){const w=de(p.id);if(!w||w.eliminado)falla[p.id]='La ficha ya no existe o está en la papelera.';else if(p.version!==w.updated_at)falla[p.id]='Alguien cambió su ficha mientras revisabas. Vuelve a cargar el reporte.';else if(p.no_trab!=null&&p.no_trab!==w.no_trab)pide[p.id]=p.no_trab;}
 for(let hubo=true;hubo;){hubo=false;for(const [id,num] of Object.entries(pide)){const w=de(id),o=db.filas.find(o=>o.id!==id&&o.obra_id===w.obra_id&&(o.id in pide?pide[o.id]===num:o.no_trab===num));if(!o)continue;
  delete pide[id];hubo=true;falla[id]=o.eliminado?`El #${num} lo conserva ${o.nombres} ${o.primer_apellido}, que está en la papelera. Pide al administrador que libere ese número.`:`El #${num} lo tiene ${o.nombres} ${o.primer_apellido}, que no está entre los cambios marcados.`;}}
 for(const [id,num] of Object.entries(pide))de(id).no_trab=num;
 const res=personas.map(p=>{const hecho=p.id in pide?['número #'+pide[p.id]]:[],motivo=falla[p.id]||null;if((p.sd||p.sdi||p.sal_semanal)&&(!motivo||/^El #/.test(motivo))){for(const k of ['sd','sdi','sal_semanal'])if(p[k])de(p.id)[k]=p[k];hecho.push('salario');}return {trabajador_id:p.id,ok:!motivo,aplicado:hecho.join(' y '),motivo};});
 return {ok:res.filter(r=>r.ok).length,fallas:res.filter(r=>!r.ok).length,personas:res};}
async function rpc(nombre,args){
 db.rpc.push([nombre,JSON.parse(JSON.stringify(args))]);
 if(nombre==='control_numero_centro'){if(db.sinRpc)return {data:null,error:{message:'Failed to fetch'}};const del=db.filas.filter(r=>r.obra_id===args.p_obra),o=del.find(r=>r.no_trab===args.p_numero);
  return {data:{siguiente:Math.max(0,...del.map(r=>r.no_trab||0))+1,...(o?{ocupado:true,papelera:!!o.eliminado,nombre:o.nombres+' '+o.primer_apellido,estatus:o.estatus}:{ocupado:false})},error:null};}
 assert.equal(nombre,'control_aplicar_noi');await db.entre?.();const r=db.servidor?.(args.p);return r||{data:aplicarEnServidor(args.p),error:null};}
const avisos=[],confirmados=[];let responder=true,admin=true,edita=true;
const box={window:null,document,console,Map,Set,Number,String,Array,Object,Math,Promise,RegExp,JSON,Error,Date,
 $:id=>document.getElementById(id),esc:s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])),fmtD:s=>String(s||''),
 toast:(m,c)=>avisos.push([c||'',m]),confirm:m=>{confirmados.push(m);return responder;},markWrite(){},esAdmin:()=>admin,USER:{id:'u',email:'admin@ejemplo.test'},
 OBRA:{id:'A',nombre:'CENTRO A',empresa_codigo:'X'},OBRAS:[{id:'A',nombre:'CENTRO A'},{id:'B',nombre:'CENTRO B'}],WORKERS:[],loadObraData:async()=>{},refreshCounts(){},
 modal:h=>{document.getElementById('modals').innerHTML=h;},closeModal:()=>{if(document.getElementById('worker-form-body'))return;document.getElementById('modals').innerHTML='';},
 modal2:h=>{const d=document.createElement('div');d.innerHTML=h;document.getElementById('modals').appendChild(d);},closeModal2:()=>{document.getElementById('modals').lastElementChild?.remove();},setTimeout:f=>{f();},today:()=>'2026-12-23',_HIST:[],CHEQUE_SIN_RESTAURAR:'x',abrirReversionBaja(){},textoError:e=>String(e?.message||e),money:x=>Number(x||0).toFixed(2),puedeEditarTrabajador:()=>edita,sueldoNetoPeriodo:sd=>({neto:sd*7-100}),
 sb:{rpc,from:t=>{assert.equal(t,'trabajadores');return consulta();}},fetchAllRows:q=>q(),
 RX:{curp:/^.{18}$/,rfc:/./,nss:/^\d{11}$/,clabe:/^\d{18}$/,cp:/^\d{5}$/,tel:/^\d{10}$/,mail:/@/},valMark(){},bankFromClabe:()=>'',nssDigitoOk:()=>true,nssDeOtraPersona:()=>null};
box.window=box;vm.createContext(box);vm.runInContext(code.join('\n')+'\n'+fs.readFileSync('frontend/modulos/121-guardado-confirmado.js','utf8'),box);
const F=(id,no,mas={})=>({id,obra_id:'A',no_trab:no,estatus:'ACTIVO',eliminado:false,primer_apellido:'PERSONA',segundo_apellido:'',nombres:id.toUpperCase(),updated_at:'v-'+id,...mas});
const poner=filas=>{db.filas=filas;db.escrituras=db.peticiones=0;db.falla=db.corte=db.entre=db.servidor=null;db.rpc=[];db.sinRpc=false;document.getElementById('modals').innerHTML='';db.lecturaFalla=false;db.rls=null;avisos.length=confirmados.length=0;responder=true;box.closeModal();};
const numeros=()=>Object.fromEntries(db.filas.map(r=>[r.id,r.no_trab]));
const texto=()=>document.getElementById('modals').textContent.replace(/\s+/g,' ');
// Marca los cambios como lo hace la ventana del verificador.
const aplicar=async pares=>{box._VN=pares.map(([id,num])=>({w:{...db.filas.find(r=>r.id===id)},e:{clave:num},numDif:true}));
 document.getElementById('modals').innerHTML='<div id="vn-out"></div><button id="vn-aplicar"></button>'+pares.map((_,i)=>`<input type="checkbox" id="vn-n-${i}">`).join('');pares.forEach((_,i)=>{document.getElementById('vn-n-'+i).checked=true;});
 await vm.runInContext('aplicarVN()',box);};
(async()=>{
 const enviado=()=>db.rpc.filter(x=>x[0]==='control_aplicar_noi').map(x=>x[1].p.personas);
 // 1) El caso real: 54–58 pasan a 50–54 y el 52 lo ocupa una ficha en la papelera.
 poner([F('a',54),F('b',55),F('c',56),F('d',58),F('z',52,{eliminado:true,estatus:'PENDIENTE'})]);
 await aplicar([['a',50],['b',51],['c',52],['d',54]]);
 eq([numeros(),db.escrituras,enviado()],[{a:50,b:51,c:56,d:54,z:52},0,[[{id:'a',version:'v-a',no_trab:50},{id:'b',version:'v-b',no_trab:51},{id:'c',version:'v-c',no_trab:52},{id:'d',version:'v-d',no_trab:54}]]],'todos los números van en una sola operación, con la versión revisada; quien no puede conserva el suyo');
 ok(/3 de 4 personas quedaron completas; 1 no/.test(texto())&&/No quedó completo · PERSONA C.*El #52 lo conserva Z PERSONA, que está en la papelera.*libere ese número/.test(texto()),'dice quién no cambió y quién ocupa su número');
 eq(avisos.at(-1),['err','1 persona(s) no quedaron completas: revisa la lista.'],'el aviso remite a la lista');
 // 2) Cadena detenida, intercambio de dos y círculo de tres.
 poner([F('a',1),F('b',2),F('c',3),F('z',9,{estatus:'BAJA'})]);await aplicar([['a',9],['b',1],['c',2]]);eq([numeros(),/0 de 3 personas/.test(texto())],[{a:1,b:2,c:3,z:9},true],'quien esperaba el número de la persona omitida también conserva el suyo');
 poner([F('a',1),F('b',2)]);await aplicar([['a',2],['b',1]]);eq([numeros(),enviado().length,avisos.at(-1)],[{a:2,b:1},1,['ok','Cambios de NOI guardados.']],'intercambio de dos');
 poner([F('a',1),F('b',2),F('c',3),F('d',null)]);await aplicar([['a',2],['b',3],['c',1],['d',7]]);eq(numeros(),{a:2,b:3,c:1,d:7},'círculo de tres y alguien sin número');
 // 3) Cancelar, no marcar nada o entrar con cuenta de consulta: no se envía nada.
 poner([F('a',1)]);responder=false;await aplicar([['a',7]]);eq([numeros(),db.rpc.length],[{a:1},0],'cancelar no envía');
 poner([F('a',1)]);box._VN=[];await vm.runInContext('aplicarVN()',box);eq([db.rpc.length,avisos.at(-1)],[0,['err','No hay cambios marcados.']],'sin marcas');
 poner([F('a',1)]);edita=false;await aplicar([['a',7]]);eq([db.rpc.length,/consulta/.test(avisos.at(-1)[1])],[0,true],'cuenta de consulta');edita=true;
 // 4) Doble clic: una sola operación.
 poner([F('a',1),F('b',2)]);{let suelta;db.entre=()=>new Promise(r=>{suelta=r;});const uno=aplicar([['a',2],['b',1]]);await new Promise(r=>setImmediate(r));ok(document.getElementById('vn-aplicar').disabled,'el botón queda ocupado');await vm.runInContext('aplicarVN()',box);suelta();await uno;eq([numeros(),enviado().length,document.getElementById('vn-aplicar').disabled],[{a:2,b:1},1,false],'dos clics, un envío');}
 // 5) El servidor rechaza: no se guardó nada y se dice. Sin respuesta: no se afirma ni una cosa ni la otra.
 poner([F('a',1)]);db.servidor=()=>({data:null,error:{code:'P0001',message:'Sin acceso al centro'}});await aplicar([['a',7]]);eq([avisos.at(-1),box._VN.length],[['err','No se guardó ningún cambio: Sin acceso al centro'],1],'rechazo del servidor: las marcas se conservan');
 for(const r of [{data:null,error:{message:'Failed to fetch'}},{data:null,error:null}]){poner([F('a',1)]);db.servidor=()=>r;await aplicar([['a',7]]);ok(/^No se confirmó el guardado: no hubo respuesta del servidor\. Vuelve a cargar el reporte/.test(avisos.at(-1)[1])&&avisos.at(-1)[0]==='err','sin respuesta: se pide revisar');}
 // 6) Otra persona cambió la ficha entre la lectura y el guardado: no se pisa.
 poner([F('a',1),F('b',2)]);db.entre=()=>Object.assign(db.filas[1],{no_trab:9,updated_at:'otra'});await aplicar([['a',5],['b',6]]);eq(numeros(),{a:5,b:9},'conserva la corrección ajena');ok(/PERSONA B.*Alguien cambió su ficha/.test(texto()),'y se informa');
 // 7) Salarios: SD, SDI y neto de cada persona viajan juntos, aunque su número no proceda.
 poner([F('a',1,{sd:100,sdi:104,sal_semanal:600}),F('b',2,{sd:100,sdi:104,sal_semanal:900}),F('z',9,{eliminado:true})]);
 box._VN=['a','b'].map((id,i)=>({w:{...db.filas[i]},e:{clave:[5,9][i],sd:200,sdi:210,quincenal:3000},numDif:true,sdDif:true,sdiDif:true,quinDif:i===1,neto:i?null:{actual:600,nuevo:1300,segunSalario:true}}));
 document.getElementById('modals').innerHTML='<div id="vn-out"></div>'+[0,1].map(i=>['n','s','sdi','q','ne'].map(k=>`<input type="checkbox" id="vn-${k}-${i}">`).join('')).join('');document.querySelectorAll('input').forEach(x=>{x.checked=true;});
 await box.aplicarVN();eq(db.filas.slice(0,2).map(r=>[r.no_trab,r.sd,r.sdi,r.sal_semanal]),[[5,200,210,1300],[2,200,210,3000]],'salario completo y número sólo a quien procede');ok(/PERSONA B.*Se guardó: salario\..*El #9 lo conserva/.test(texto()),'dice qué sí se guardó');
 poner([F('a',1,{sd:100,sdi:104,sal_semanal:700})]);box._VN=[{w:{...db.filas[0]},e:{clave:1,sd:200,sdi:210},sdDif:true,neto:{actual:700,nuevo:1300}}];document.getElementById('modals').innerHTML='<div id="vn-out"></div><input type="checkbox" id="vn-s-0"><input type="checkbox" id="vn-ne-0">';document.getElementById('vn-s-0').checked=true;await box.aplicarVN();ok(/seguirá pagando el neto de antes: PERSONA A/.test(confirmados.at(-1)),'avisa si cambia el salario y no el neto');
 // 8) Si la ventana del verificador ya se cerró, el resultado no se pierde ni reemplaza lo que esté abierto.
 poner([F('c',56),F('d',58),F('z',52,{eliminado:true})]);db.entre=()=>{document.getElementById('modals').innerHTML='<div id="worker-form-body">captura</div>';};await aplicar([['c',52],['d',54]]);
 ok(document.getElementById('worker-form-body')?.textContent==='captura'&&/Resultado de los cambios de NOI/.test(texto())&&/PERSONA C/.test(texto()),'la captura se conserva y la lista va encima');document.getElementById('modals').innerHTML='';
 // 9) Lo que se marca solo: sólo fichas activas; el neto, sólo si seguía al salario diario.
 {const d=box.vnFicha([F('v',1,{curp:'C',estatus:'BAJA'}),F('w',2,{curp:'C'})],{curp:'C',nss:'',clave:1},'A');eq([d.w.id,d.otras.map(x=>x.id)],['w',['v']],'se corrige la vigente y se muestra la otra');
  const caja=(w,neto)=>box.vnOpciones({w,e:{clave:9,sd:200,sdi:210},numDif:true,sdDif:true,neto},0);ok(/id="vn-n-0"[^>]*checked/.test(caja(F('w',2)))&&!/checked/.test(caja(F('v',1,{estatus:'BAJA'}))),'una ficha en BAJA no va marcada');
  ok(!/id="vn-ne-0"[^>]*checked/.test(caja(F('w',2),{actual:900,nuevo:1300,segunSalario:false}))&&/sueldo pactado/.test(caja(F('w',2),{actual:900,nuevo:1300,segunSalario:false})),'neto pactado: se avisa y no se marca');}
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
 eq(box.fichaDeNOI([F('sin',5,{curp:'',nss:''})],{curp:'Z',nss:'',clave:5},'A')??null,null,'un reporte sin NSS no se empareja con una ficha sin NSS');
 eq([box.fichaDeNOI([enA],{curp:'Z',nss:'1',clave:1},'A').id,box.fichaDeNOI([enA],{curp:'Z',nss:'9',clave:1},'A')??null],['enA',null],'por NSS o sin ficha');
 // 11) Guardar la ficha con un número ocupado dice quién lo tiene; otros errores siguen igual.
 poner([F('z',52,{eliminado:true}),F('y',60),F('w',61,{estatus:'BAJA'})]);const dup={code:'23505',message:'duplicate key value violates unique constraint "uq_trab_obra_num"'};
 for(const sinRpc of [false,true]){db.sinRpc=sinRpc;const de=x=>sinRpc?'PERSONA '+x:x+' PERSONA',m=sinRpc?' (sin la consulta del servidor)':'';
  ok(new RegExp('El número 52 ya lo tiene '+de('Z')+', que está en la papelera\\. No se guardó ningún cambio\\..*Usa otro número o libéralo en 🗑 Papelera').test(await box.numeroOcupado(dup,'A',52)),'papelera'+m);
  admin=false;ok(/pide al administrador/.test(await box.numeroOcupado(dup,'A',52)),'papelera sin ser administrador'+m);admin=true;
  ok(new RegExp(de('Y')+'\\. No se guardó').test(await box.numeroOcupado(dup,'A',60))&&new RegExp(de('W')+', dado de baja').test(await box.numeroOcupado(dup,'A',61)),'activo y baja'+m);
 }
 db.sinRpc=db.lecturaFalla=true;ok(/otra ficha de este centro \(puede estar en la papelera\)/.test(await box.numeroOcupado(dup,'A',52)),'sin poder leer quién');db.lecturaFalla=false;
 ok(/El siguiente libre es el 62\./.test(await box.numeroOcupado(dup,'A',52,true))&&/vuelve a guardar/.test(await box.numeroOcupado(dup,'A',null,true)),'alta: siguiente libre y número automático');ok(/El siguiente libre es el 63\./.test(await box.numeroOcupado(dup,'A',62,true)),'nunca sugiere el mismo número');
 eq([await box.numeroOcupado({code:'23505',message:'otra_llave'},'A',52),await box.numeroOcupado({message:'permission denied'},'A',52),await box.numeroOcupado(null,'A',52)],['','',''],'otros errores');
 eq(await box.errorGuardarTrabajador({message:'sin conexión'},{obra_id:'A',no_trab:52}),'No se guardó: sin conexión','los demás errores se muestran tal cual');db.sinRpc=false;
 // 12) Dejar vacío el número de alguien que lo tenía pide confirmación.
 const ficha={nombres:'PERSONA P',observaciones:'',forma_pago:'CHEQUE',obra_id:'A'};box.WORKERS=[F('p',53),F('s',null)];
 const avisa=(no,id)=>box.validateWorker({...ficha,no_trab:no},id,{marcar:false}).warns.filter(x=>/SIN NÚMERO/.test(x)).length;
 eq([avisa(null,'p'),avisa(53,'p'),avisa(49,'p'),avisa(null,'s'),avisa(null,null)],[1,0,0,0,0],'aviso de número vacío');
 // 13) Papelera: muestra el número, lo libera sólo el administrador y restaurar avisa si quedó sin número.
 poner([F('z',52,{eliminado:true}),F('y',null,{eliminado:true}),F('v',60)]);await box.openPapelera();
 ok(/#52 PERSONA Z/.test(texto())&&/Sin número · PERSONA Y/.test(texto()),'papelera con números');eq((document.getElementById('modals').innerHTML.match(/liberarNumeroPapelera\('z',52,this\)/g)||[]).length,1,'un botón por número');
 admin=false;await box.liberarNumeroPapelera('z',52);eq(numeros(),{z:52,y:null,v:60},'sólo el administrador');admin=true;
 responder=false;await box.liberarNumeroPapelera('z',52);eq(numeros().z,52,'cancelar');responder=true;
 await box.liberarNumeroPapelera('z',51);ok(numeros().z===52&&/cambió/.test(avisos.at(-1)[1]),'número distinto al mostrado');
 await box.liberarNumeroPapelera('v',60);eq(numeros().v,60,'nunca a una ficha vigente');
 await box.liberarNumeroPapelera('z',52);eq([numeros(),db.filas[0].eliminado],[{z:null,y:null,v:60},true],'libera y sigue en la papelera');eq(avisos.at(-1),['ok','El número 52 quedó libre.'],'lo confirma');
 await box.restaurarTrabajador('z');ok(/sin número: asígnalo/.test(avisos.at(-1)[1]),'restaurar avisa');
 // 14) Historial › Restaurar nunca regresa ni borra un número: se corrige en la ficha, donde se revisa si está ocupado.
 poner([F('a',2,{puesto:'Y'})]);box._HIST=[{id:1,accion:'UPDATE',trabajador_id:'a',datos_antes:{id:'a',obra_id:'A',no_trab:null,puesto:'X'},datos_despues:{id:'a',obra_id:'A',no_trab:2,puesto:'Y'},fecha:'2026-12-23'}];
 await vm.runInContext('restoreVersion(1,false)',box);ok(/se corrige en Modificar/.test(texto()),'lo explica');await vm.runInContext('confirmarRestauracion()',box);eq([numeros(),db.filas[0].puesto],[{a:2},'X'],'restaura lo demás y conserva el número');
 // 15) Las pantallas usan estas funciones.
 const fuente=(m,a,b)=>{const s=fs.readFileSync('frontend/modulos/'+m+'.js','utf8'),i=s.indexOf(a);return s.slice(i,s.indexOf(b,i));};
 ok(/vnFicha\(allW\|\|\[\],e,centro\)/.test(fuente('29-bajas-creditos-motor','async function verificarNOI','/* --- ASISTENTE'))&&/errorGuardarTrabajador\(error,w,!id\)/.test(fuente('05-alta-edicion','async function saveWorker','/* Quién ocupa')),'verificador y ficha conectados');
 console.log('Números de trabajador: '+n+' comprobaciones correctas · una sola operación, sin pisar cambios ajenos ni dejar a nadie sin número');
})().catch(e=>{console.error(e);process.exit(1);});
