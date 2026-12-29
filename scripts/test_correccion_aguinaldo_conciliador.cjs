// Conciliador de aguinaldo (88): archivo por parte, varios comprobantes a la vez, cheques en serie, envío por centro y
// finiquitos por tandas. Código real en DOM sintético; el servidor se simula. Datos ficticios.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),XLSX=require('xlsx-js-style'),{parseHTML}=require('linkedom');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;},eq=(a,b,m)=>{const j=x=>x===undefined?x:JSON.parse(JSON.stringify(x));assert.deepStrictEqual(j(a),j(b),m);n++;};
const tick=async(k=12)=>{for(let i=0;i<k;i++)await new Promise(r=>setTimeout(r,4));};
const {window,document}=parseHTML('<html><body><div id="modals"></div></body></html>');
const OBRA={id:'O1',nombre:'CENTRO UNO',empresa_codigo:'PLATINUM',fecha_inicio:'2026-03-30',activa:true},OTRA={...OBRA,id:'O2',nombre:'CENTRO DOS'};
const NOMBRES=['PEREZ JUAN','LOPEZ ANA','GARCIA LUIS','RUIZ EVA','SOTO RAUL','MORA INES'];
const WS=NOMBRES.map((x,i)=>({id:'t'+(i+1),obra_id:'O1',no_trab:i+1,estatus:'ACTIVO',eliminado:false,primer_apellido:x.split(' ')[0],nombres:x.split(' ')[1],curp:'CURP'+i,cuenta:i<4?'012345100'+i:null,clabe:i<4?'01218000123451000'+i:null,banco:i<4?'BBVA':null}));
const code=[];
for(const p of JSON.parse(fs.readFileSync('frontend/modulos.json','utf8')).modules){const s=fs.readFileSync(p,'utf8');for(const node of acorn.parse(s,{ecmaVersion:'latest'}).body)if(node.type==='FunctionDeclaration'||node.type==='VariableDeclaration'&&node.declarations.every(x=>x.init&&['ERRORES_CLAROS','ESTADOS_CLAROS','ISR_M','F_SEM','PERIODOS','ISR_TABLA','SEMANA1','ERRORES_CLAROS'].includes(x.id.name)))code.push(s.slice(node.start,node.end));}
const toasts=[],llamadas=[],descargas=[];let pagos=[],cheques=[],responder=()=>null;
const importe=i=>1000+i*100+0.01*i,items=WS.map((w,i)=>({trabajador_id:w.id,numero:w.no_trab,nombre:NOMBRES[i],pago:i<4?'TRANSFERENCIA':'CHEQUE',transferir:importe(i)*2,bruto:importe(i)*2,neto:importe(i)*2,isr:0,partes:[1,2].map(parte=>({parte,fecha:parte===1?'2026-12-04':'2026-12-18',transferir:importe(i)}))}));
const exp={id:'exp1',folio:1,ejercicio:2026,revision:3,paso_actual:4,estado:'ABIERTO',empresa_codigo:'PLATINUM',snapshot:{partes:2,fechas:['2026-12-04','2026-12-18'],items},snapshot_sha256:'c'.repeat(64),noi:null};
const abrirResp=()=>({expediente:exp,resumen:{noi:{cero:true,guardado:true,diferencias:0},personas:items.map(i=>{const p=[1,2].map(k=>pagos.filter(x=>x.trabajador_id===i.trabajador_id&&x.parte===k).reduce((t,x)=>t+x.importe,0));return {...i,pagado:p[0]+p[1],pagado_partes:p,estado_pago:p[0]+p[1]?'PARCIAL':'PENDIENTE',estado_timbrado:'COINCIDE',cfdi:[],cheques:cheques.filter(q=>q.trabajador_id===i.trabajador_id)};}),
  totales:{personas:6,transferir:0,isr:0,neto:0,pagado:0,pagados:0,timbrados_coinciden:6}},pagos,archivos:[],timbrados:[],cheques,permisos:{aprobar:true},solo_lectura:false});
const propuestas=new Map(),estado=new Map();
const sb={storage:{from:()=>({upload:async()=>({error:null})})},rpc:async(fn,a)=>{const acc=a.p_accion||'',d=a.p_datos||{};llamadas.push({fn,acc,d:JSON.parse(JSON.stringify(d))});
 const propia=responder(fn,acc,d);if(propia)return propia;
 if(fn==='control_conciliador_aguinaldo_conflictos')return {data:{conflictos:[]},error:null};
 if(fn==='registrar_descarga')return {data:null,error:null};
 if(fn!=='control_conciliador_aguinaldo')return {data:null,error:{message:'RPC no simulada '+fn+'/'+acc}};
 if(acc==='ABRIR')return {data:abrirResp(),error:null};if(acc==='CANDIDATOS')return {data:{filas:[]},error:null};if(acc==='PASO')return {data:{revision:3},error:null};
 if(acc==='ARCHIVO_INICIAR')return {data:{id:'a-'+d.nombre,estado:estado.get(d.nombre)||'ARCHIVADO',revision:1,ruta:'r'},error:null};
 if(acc==='PROPUESTA'){propuestas.set(d.archivo_id,d.propuesta);return {data:{id:d.archivo_id,estado:'LEIDO',revision:2},error:null};}
 if(acc==='IMPORTAR_BANCO'){const rs=propuestas.get(d.archivo_id).records.filter(r=>r.seleccionado);pagos=[...pagos,...rs.map((r,i)=>({id:d.archivo_id+i,trabajador_id:r.trabajador_id,parte:r.parte,importe:Number(r.importe),estado:'EXITOSO',fecha_pago:r.fecha,medio:'TRANSFERENCIA'}))];return {data:{archivo_id:d.archivo_id,importados:rs.length,reutilizados:0},error:null};}
 if(acc==='EXPEDIR_CHEQUE'){cheques=cheques.map(q=>q.id===d.cheque_id?{...q,estatus:'EXPEDIDO',num_cheque:d.num_cheque,consecutivo:d.consecutivo}:q);return {data:{},error:null};}
 return {data:null,error:{message:'Acción no simulada '+acc}};}};
const box={window:null,document,console,Date,Math,JSON,Number,String,Array,Object,Set,Map,Promise,Error,RegExp,Symbol,Intl,setImmediate,setTimeout,clearTimeout,TextDecoder,TextEncoder,Uint8Array,DOMParser:window.DOMParser,XLSX:{...XLSX,writeFile:(wb,nombre)=>descargas.push({wb,nombre})},
 crypto:require('node:crypto').webcrypto,OBRA,OBRAS:[OBRA,OTRA],WORKERS:WS,USER:{id:'u'},EMPRESA_ACTIVA:'PLATINUM',EMPRESAS:{PLATINUM:{nombre:'PLATINUM'}},CFGEMP:{fiscal:{anio:2026,sm:315.04,uma:117.31,umi:100.81}},confirm:()=>true,prompt:()=>null,scrollTo:()=>{},sb};
box.window=box;box.globalThis=box;vm.createContext(box);
vm.runInContext(`const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fullName=w=>[w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' ').trim();
const money=v=>v==null||v===''?'':Number(v).toLocaleString('es-MX',{minimumFractionDigits:2,maximumFractionDigits:2});
const fmtD=v=>v?String(v).slice(0,10).split('-').reverse().join('/'):'';
const today=()=>'2026-12-10';
`+code.join('\n'),box);
for(const m of ['58-conciliador-core','44-respaldo-recibos','72-aguinaldo-nucleo','74-aguinaldo-corrida','88-conciliador-aguinaldo'])vm.runInContext(fs.readFileSync('frontend/modulos/'+m+'.js','utf8'),box);
Object.assign(box,{toast:(s,t)=>toasts.push({s,t}),puedeEditarTrabajador:()=>true,razonSocialEmpresa:()=>'RAZÓN FICTICIA',pdfBytesToText:async b=>{const t=new TextDecoder().decode(b);if(t==='DAÑADO')throw Error('El PDF está dañado');return t;}});
const CA=box.PLATINUM_CONCILIADOR_AGUINALDO,P=CA._pruebas,$=id=>document.getElementById(id),q=s=>document.querySelector(s);
const click=el=>{assert(el,'elemento inexistente');el.dispatchEvent(new window.Event('click',{bubbles:true}));},cag=(a,x='')=>click(q(`[data-cag="${a}"]${x}`));
const imp=v=>Number(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}),r2=v=>Math.round(v*100)/100;
const comprobante=(nombre,is,dif=0)=>{const xs=is.map((i,k)=>[i,r2(importe(i)+(k?0:dif))]),texto=`Resumen general Número de registros: ${xs.length} Importe total: ${imp(xs.reduce((t,x)=>t+x[1],0))} `+xs.map(([i,v])=>`04/12/2026 *${WS[i].cuenta.slice(-4)} ${NOMBRES[i]} EXITOSO ${imp(v)} MXP`).join(' ');return archivo(nombre,texto);};
const archivo=(name,texto)=>({name,size:texto.length,type:'application/pdf',arrayBuffer:async()=>new TextEncoder().encode(texto).buffer});
const subir=async files=>{const el=$('cag-banco');Object.defineProperty(el,'files',{value:files,configurable:true});el.dispatchEvent(new window.Event('change',{bubbles:true}));await tick(40);};
const filas=wb=>XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,defval:''}),total=(fs,re)=>fs.find(r=>re.test(String(r[0])))?.find((v,i)=>i&&typeof v==='number');

(async()=>{
 await CA.abrirExpediente('exp1',2);await tick();
 // 1) Archivo para pagar cada parte, separado por forma de pago y con los importes de la conciliación.
 cag('excel-parte','[data-parte="1"]');await tick(40);let f=filas(descargas.at(-1).wb);const s=(a,b)=>r2([0,1,2,3,4,5].slice(a,b).reduce((t,i)=>t+importe(i),0));
 ok(/PARTE_1/.test(descargas.at(-1).nombre),'archivo de la primera parte');
 eq([total(f,/^SUBTOTAL.*TRANSFERENCIA/i),total(f,/^SUBTOTAL.*CHEQUE/i),total(f,/^TOTAL/)],[s(0,4),s(4,6),s(0,6)],'transferencias y cheques por separado, con su total');
 // 2) Varios comprobantes a la vez: uno dañado no detiene a los demás y los completos se registran juntos.
 await subir([comprobante('uno.pdf',[0,1]),archivo('malo.pdf','DAÑADO'),comprobante('dos.pdf',[2],5),comprobante('tres.pdf',[3])]);
 let u=P.estado();eq([[u.banco?.nombre,...(u.cola||[]).map(x=>x.nombre)].sort(),(u.fallidos||[]).map(x=>x.file.name)],[['dos.pdf','tres.pdf','uno.pdf'],['malo.pdf']],'se leen los tres buenos y se conserva el dañado para reintentar');
 const t=$('cag-panel').textContent;ok(u.banco.nombre==='dos.pdf'&&t.includes('importe distinto al esperado')&&t.includes('El PDF está dañado'),'se muestra primero el que hay que revisar, con su motivo');
 responder=(fn,acc,d)=>acc==='IMPORTAR_BANCO'&&d.archivo_id==='a-tres.pdf'?{data:null,error:{message:'El renglón 1 ya fue registrado'}}:null;
 cag('lecturas-registrar');await tick(40);responder=()=>null;
 eq(pagos.map(p=>p.trabajador_id),['t1','t2'],'se registran juntos los que coinciden; el de importe distinto no');
 u=P.estado();ok($('cag-panel').textContent.includes('El renglón 1 ya fue registrado')&&[u.banco,...u.cola].some(b=>b?.nombre==='tres.pdf'),'el que falló sigue en la lista con su motivo');
 // 3) El archivo ya no trae a quien cobró esa parte.
 cag('excel-parte','[data-parte="1"]');await tick(40);f=filas(descargas.at(-1).wb);
 ok(!f.some(r=>[1,2].includes(r[0]))&&total(f,/^TOTAL/)===s(2,6),'quien ya cobró la parte no vuelve a salir en el archivo');
 // 4) Cheques: se numera uno y los demás continúan; se expiden juntos.
 eq(['0099','N-501','A-009'].map(P.siguienteFolio),['0100','N-502','A-010'],'siguiente folio conserva letras y ceros');ok(!P.siguienteFolio('SERIE'),'sin dígitos no inventa folio');
 cheques=[['q5','t5',4],['q6','t6',5]].map(([id,trabajador_id,i])=>({id,trabajador_id,parte:1,importe:importe(i),estatus:'PENDIENTE',num_cheque:null,consecutivo:null}));
 await CA.abrirExpediente('exp1',4);await tick();
 for(const [a,v] of [['num','8101'],['con','N-501']]){const el=q(`[data-cag-${a}]`);el.value=v;el.dispatchEvent(new window.Event('input',{bubbles:true}));el.dispatchEvent(new window.Event('change',{bubbles:true}));}
 cag('cheques-numerar');await tick(2);cag('cheques-expedir');await tick(20);
 eq(llamadas.filter(x=>x.acc==='EXPEDIR_CHEQUE').map(x=>[x.d.cheque_id,x.d.num_cheque,x.d.consecutivo,x.d.fecha]),[['q5','8101','N-501','2026-12-10'],['q6','8102','N-502','2026-12-10']],'dos cheques expedidos con su folio consecutivo');
 // 5) Finiquitos por tandas: si una tanda no termina se divide; una persona con error no detiene a las demás.
 const tandas=[],r=await P.porTandas(['a','b','c','d','e'],async xs=>{tandas.push(xs.length);if(xs.length>1)throw Error('tiempo agotado');if(xs[0]==='c')throw Error('sin papel de finiquito');return xs[0];});
 eq([r.hechas,r.fallas],[['a','b','d','e'],[{id:'c',motivo:'sin papel de finiquito'}]],'todas se intentan y se dice cuál falló y por qué');
 eq(await P.porTandas(['a'],async()=>1,{vivo:()=>false}),null,'si se cierra la ventana se detiene');
 // 5b) «3. Actualizar finiquitos»: primero las bajas más recientes, cada una aparece en cuanto se calcula y se actualiza sin
 // esperar al resto; la revisión sigue después con las que faltan y no repite a nadie.
 {const bajas={t1:'2026-12-07',t2:'2026-12-07',t3:'2026-12-14',t4:'2026-12-28',t5:'2026-12-21',t6:'2026-12-28'};
  for(const w of WS)Object.assign(w,{estatus:'BAJA',fecha_baja:bajas[w.id],monto_finiquito:603.32});
  const vistos=[],confirmados=[];let soltar=null;
  const filaDe=id=>({trabajador_id:id,numero:Number(id[1]),nombre:NOMBRES[id[1]-1],fecha_baja:bajas[id],pagado_extraordinaria:476.06,aguinaldo_antes:178.52,aguinaldo_despues:0,monto_actual:603.32,monto_nuevo:424.8,huella:'h-'+id,estado:id==='t6'?'ACTUALIZAR':'AL_CORRIENTE'});
  responder=(fn,acc,d)=>{if(acc==='LISTAR')return {data:{expedientes:[]},error:null};if(fn!=='control_finiquitos_aguinaldo_pagado')return null;
   if(acc==='CANDIDATOS')return {data:{trabajadores:WS.map(w=>w.id),puede_confirmar:true},error:null};
   if(acc==='CONFIRMAR'){confirmados.push(d);return {data:{actualizados:d.trabajadores.length,trabajadores:d.trabajadores},error:null};}
   vistos.push(d.trabajadores);
   if(d.trabajadores.includes('t2')&&d.trabajadores.length>1)return {data:null,error:{message:'canceling statement due to statement timeout'}};
   if(d.trabajadores[0]==='t2')return {data:null,error:{message:'sin papel de finiquito'}};
   const r={data:{filas:d.trabajadores.map(filaDe)},error:null};return d.trabajadores[0]==='t5'&&!soltar?new Promise(x=>{soltar=()=>x(r);}):r;};
  CA.abrirFiniquitos();await tick();cag('finiquitos-revisar');await tick();
  eq(vistos[0],['t4','t6'],'la primera tanda son las bajas más recientes');
  const panel=()=>$('cag-panel').textContent,boton=q('[data-cag="finiquitos-actualizar"]');
  ok(soltar&&$('cag-msg').textContent.includes('2 de 6')&&panel().includes('424.80')&&boton?.textContent.includes('Actualizar 1 finiquito'),'lo ya revisado se ve y se puede actualizar mientras sigue la revisión');
  ok(!q('[data-cag="finiquitos-revisar"]')&&panel().includes('sin esperar a que termine'),'durante la revisión no se ofrece empezar otra');
  ok(panel().indexOf('MORA INES')<panel().indexOf('RUIZ EVA'),'lo que se puede actualizar va arriba');
  cag('finiquitos-actualizar');await tick();
  eq(confirmados.map(d=>[d.trabajadores,d.huellas]),[[['t6'],{t6:'h-t6'}]],'se actualiza sólo esa persona, con su huella');
  ok(toasts.at(-1).s.includes('1 finiquito(s) actualizados')&&panel().includes('Actualizado ahora'),'se avisa y queda señalado');
  soltar();await tick(30);
  eq([...new Set(vistos.flat())].sort(),['t1','t2','t3','t4','t5','t6'],'la revisión siguió con las que faltaban');
  ok(vistos.slice(1).every(x=>!x.includes('t4')&&!x.includes('t6')),'sin repetir a las ya revisadas');
  eq(document.querySelectorAll('#cag-fin-tabla tbody tr').length,6,'cada persona sale una sola vez aunque la tanda interrumpida contestó tarde');
  ok(panel().includes('sin papel de finiquito')&&panel().includes('Volver a revisar')&&!q('[data-cag="finiquitos-actualizar"]')&&!$('cag-msg').textContent,'la que falla dice su motivo y al terminar se puede volver a revisar');
  box.closeModal?.();responder=()=>null;for(const w of WS){w.estatus='ACTIVO';delete w.fecha_baja;delete w.monto_finiquito;}}
 // 6) Envío de varios centros: el que falla se dice y sólo ése se reintenta.
 const w2={...WS[0],id:'z1',obra_id:'O2',no_trab:50},entrada={ejercicio:2026,salario_base:400,dias_pactados:15,corte:'2026-12-31',hoy:'2026-12-10',tramos:[{desde:'2026-08-01',hasta:null}],ausencias:{digitales:[],rangos:[],historicas:[]},fiscal_anual:{exento_usado:0,pendientes:[]},fecha_pago:'2026-12-11',metodo_isr:'ART174',ingreso_mensual_ordinario:12160,tarifa_mensual:[[0.01,1e12,0,10]]};
 const fila=box.PLATINUM_AGUINALDO.calcularComponentes(entrada,null,'REGISTRADO',[]),pr=box.PLATINUM_AGUINALDO_UI._pruebas.armarProyeccion([WS[0],w2].map(w=>({w,fila,x:{},dest:{fecha_pago:'2026-12-11'},puede_aplicar:true})),{p:{ejercicio:2026,centro:'EMPRESA',metodo_isr:'ART174',componentes:'REGISTRADO'},empresa:'PLATINUM',pago:{partes:1,fecha1:'2026-12-11'}});
 let falla=true;responder=(fn,acc,d)=>acc!=='CREAR'?null:d.obra_id==='O2'&&falla?{data:null,error:{message:'Se agotó el tiempo'}}:{data:{id:'exp1',folio:d.obra_id==='O1'?1:4,personas:1},error:null};
 llamadas.length=0;const envio=CA.enviar(pr);await tick(20);
 const res=$('cagr')?.textContent||'';ok(res.includes('Listo · folio 1')&&res.includes('CENTRO DOS')&&res.includes('Se agotó el tiempo'),'resultado por centro');
 falla=false;click($('cagr-ok'));const hechos=await envio;await tick(10);
 eq(llamadas.filter(x=>x.acc==='CREAR').map(x=>x.d.obra_id),['O2','O1','O2'],'reintentar no vuelve a enviar el centro que ya quedó');eq(hechos.map(x=>x.folio),[1,4],'los dos centros quedan listos');
 // 7) En qué va el centro, para no buscarlo.
 responder=(fn,acc)=>acc==='LISTAR'?{data:{expedientes:[{id:'exp1',folio:1,ejercicio:2026,estado:'ABIERTO',personas:6,transferir:12000,partes:2,paso_actual:2}]},error:null}:null;
 ok(/folio 1 abierto, 6 persona\(s\) por \$12,000\.00\. Sigue: Pagos BBVA/.test(await CA.estadoCentro()),'renglón con el estado y el paso que sigue');
 console.log(`PASS conciliador de aguinaldo (correcciones): ${n} comprobaciones; archivo por parte, comprobantes juntos, cheques en serie, finiquitos por tandas y envío por centro.`);
})().catch(e=>{console.error(e);process.exit(1);});
