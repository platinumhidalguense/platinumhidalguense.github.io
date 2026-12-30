// Traslados, historial, verificador contra NOI y guardados de la ficha: código real de 04, 05, 06, 23, 25 y 29 con datos ficticios.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),{parseHTML}=require('linkedom');
const DIR=path.join(__dirname,'../frontend/modulos/');
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),b,m);n++;};
/* Declaraciones reales (funciones y constantes) de un módulo; falla si alguna no existe. */
function tomar(archivo,nombres){
 const src=fs.readFileSync(DIR+archivo,'utf8'),r={};
 for(const nd of acorn.parse(src,{ecmaVersion:'latest'}).body){
  const id=nd.type==='FunctionDeclaration'?nd.id.name:nd.type==='VariableDeclaration'?nd.declarations[0].id.name:null;
  if(id&&nombres.includes(id))r[id]=src.slice(nd.start,nd.end).replace(/^(const|let) /,'var ');
 }
 for(const k of nombres)assert(r[k],'falta '+k+' en '+archivo);
 return nombres.map(k=>r[k]).join('\n');
}
/* Tabla simulada: aplica los filtros eq/is y devuelve las filas tocadas; con «consulta» responde como la base sin permiso (sin error y sin filas). */
function base(filas,{permiso=true}={}){
 const reg=[],rpcs=[];
 const from=t=>{
  const st={t,f:[]},pasa=w=>st.f.every(([k,v])=>String(w[k]??null)===String(v));
  const q={select(){st.sel=true;return q;},update(v){st.v=v;return q;},insert(v){st.ins=v;return q;},eq(k,v){st.f.push([k,v]);return q;},is(k,v){st.f.push([k,v]);return q;},
   gte:()=>q,lte:()=>q,order:()=>q,limit:()=>q,maybeSingle(){st.una=true;return q;},
   then(res,rej){return Promise.resolve().then(()=>{
    const w=filas.filter(pasa);
    if(st.v){reg.push(st);if(!permiso)return {data:[],error:null};w.forEach(x=>Object.assign(x,st.v,{updated_at:'v'+(reg.length+10)}));}
    if(st.ins){reg.push(st);return {data:[st.ins],error:null};}
    const data=JSON.parse(JSON.stringify(t==='trabajadores'?w:[]));return {data:st.una?data[0]||null:data,error:null};
   }).then(res,rej);}};
  return q;};
 return {reg,rpcs,from};
}
function caja(extra={}){
 const {document}=parseHTML('<html><body><div id="modals"></div><div id="toasts"></div></body></html>'),avisos=[];
 const c={document,console,JSON,String,Number,Math,Object,Array,Set,Map,Date,RegExp,Promise,Error,setTimeout,avisos,preguntas:[],responde:true,edita:true,
  USER:{email:'prueba@ficticio.test'},OBRA:{id:'A',nombre:'CENTRO A'},OBRAS:[{id:'A',nombre:'CENTRO A'},{id:'B',nombre:'CENTRO B'}],WORKERS:[],DESC:[],CHEQUES:[],VAC:[],PRIMAS:[],
  esc:s=>String(s??'').replace(/[&<>"]/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[x])),fmtD:v=>String(v||'').slice(0,10).split('-').reverse().join('/'),money:v=>Number(v||0).toFixed(2),
  fullName:w=>[w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' '),today:()=>'2026-12-22',markWrite(){},refreshCounts(){},loadObraData:async()=>{},cuentaDeOtraPersona:async()=>null,...extra};
 c.window=c;c.$=id=>document.getElementById(id);c.toast=(m,t)=>avisos.push([m,t]);c.confirm=m=>{c.preguntas.push(m);return c.responde;};c.puedeEditarTrabajador=()=>c.edita;
 c.modal=c.modal2=h=>{document.getElementById('modals').innerHTML=h;};c.closeModal=c.closeModal2=()=>{document.getElementById('modals').innerHTML='';};
 return vm.createContext(c);
}
const correr=(c,js)=>vm.runInContext(js,c),GUARDAS=tomar('29-bajas-creditos-motor.js',['exigeEdicion','guardadoSinConfirmar','unaVez','motivoNoGuardado','guardarCaptura'])+'\n'+fs.readFileSync(path.join(__dirname,'../frontend/modulos/121-guardado-confirmado.js'),'utf8');
(async()=>{
 // ---------- 1. Traslado: una operación del servidor, resultado por persona ----------
 {const c=caja();c.document.body.innerHTML+='<div id="tr-revision"></div>';const llamadas=[];let corte=1;
  c.sb={rpc:async(f,{p})=>{llamadas.push([f,p]);if(corte-->0)return {error:{message:'Failed to fetch'}};
   return {data:{personas:p.personas.map(x=>x.id==='w2'?{trabajador_id:'w2',ok:false,motivo:'La ficha cambió mientras la revisabas.'}:{trabajador_id:x.id,ok:true,no_trab:77,creditos:[{tipo:'INFONAVIT',numero:'1300000001',monto:412.3}]})}};},from(){throw Error('la pantalla no debe escribir tablas');}};
  c._TR=[{id:'w1',nombres:'UNO'},{id:'w2',nombres:'DOS'}];c._TRS={origen:'A',destino:'B',destinoNombre:'CENTRO B',modo:'A',fecha:'2026-12-22',op:'op-1',previos:[],revision:c._TR.map(w=>({trabajador_id:w.id,ok:true})),enviar:[{id:'w1',version:'v1'},{id:'w2',version:'v2'}]};
  correr(c,GUARDAS+'\nfunction trPie(){}\n'+tomar('29-bajas-creditos-motor.js',['trEnviar','trFila','execTransferencia']));
  await correr(c,'execTransferencia()');
  eq(llamadas.map(x=>[x[0],x[1].operacion,x[1].simular]),[['control_transferir_trabajador','op-1',false],['control_transferir_trabajador','op-1',false]],'respuesta perdida: se reenvía con la misma referencia, no con otra');
  const t=c.$('tr-revision').textContent;
  ok(/1 de 2 personas trasladadas a CENTRO B; falta 1/.test(t)&&/No se trasladó · DOS/.test(t)&&/La ficha cambió/.test(t)&&/INFONAVIT 1300000001 \$412\.30/.test(t),'dice quién quedó, quién no y por qué: '+t);
  c.edita=false;c._TRS.enviar=[{id:'w1'}];await correr(c,'execTransferencia()');ok(llamadas.length===2&&/consulta/.test(c.avisos.at(-1)[0]),'cuenta de consulta: no llega al servidor');
 }
 // ---------- 2. Restaurar del historial: sólo lo que cambió ese movimiento ----------
 {const hoy={id:'w1',nombres:'UNO',telefono:'222',cuenta:'999',sd:400,estatus:'BAJA',obra_id:'B',updated_at:'v5'},c=caja(),b=base([hoy]);c.sb=b;
  c._HIST=[{id:1,accion:'UPDATE',trabajador_id:'w1',fecha:'2026-10-05',datos_antes:{id:'w1',telefono:'111',cuenta:'888',sd:300,estatus:'ACTIVO',obra_id:'A'},datos_despues:{id:'w1',telefono:'222',cuenta:'777',sd:300,estatus:'PENDIENTE',obra_id:'B'}}];
  correr(c,"var CHEQUE_SIN_RESTAURAR='x',abrirReversionBaja=()=>{};\n"+GUARDAS+'\n'+tomar('06-movimientos-historial.js',['IGNORE_H','CAMPOS_BANCO','HIST_NO_RESTAURA','CAMPO_FICHA','campoFicha','valorFicha','histIgual','histCambios','histRestaurables','restoreVersion','confirmarRestauracion']));
  await correr(c,'restoreVersion(1,false)');const t=c.$('modals').textContent;
  ok(!b.reg.length&&/Hoy dice/.test(t)&&/222/.test(t)&&/111/.test(t),'primero muestra el valor actual y el que quedará');
  ok(/Cuenta: alguien lo cambió después/.test(t)&&/Estatus: se corrige con Baja/.test(t)&&/Centro de trabajo: se corrige con Transferir/.test(t)&&!/Salario/.test(t),'lista lo que no se toca y por qué');
  await correr(c,'confirmarRestauracion()');
  eq(b.reg.map(x=>[x.v,x.f]),[[{telefono:'111',actualizado_por:'prueba@ficticio.test'},[['id','w1'],['updated_at','v5']]]],'sólo regresa el teléfono, condicionado a la versión revisada');
  ok(hoy.estatus==='BAJA'&&hoy.cuenta==='999'&&hoy.sd===400,'no reactiva a la persona ni regresa sueldo o cuenta');
  hoy.telefono='222';await correr(c,'restoreVersion(1,false)');hoy.updated_at='otra';await correr(c,'confirmarRestauracion()');ok(hoy.telefono==='222'&&/alguien cambió la ficha/.test(c.avisos.at(-1)[0]),'si otra persona guardó entre la revisión y la confirmación, no pisa nada');
 }
 // ---------- 3. Verificador contra NOI ----------
 {const c=caja({sueldoNetoPeriodo:sd=>({neto:sd*7-100}),netoDeValoresAnteriores:w=>w.sal_semanal===1980});
  correr(c,GUARDAS+'\n'+tomar('29-bajas-creditos-motor.js',['fichaDeNOI','vnFicha','vnNeto','vnRiesgos','vnOpciones','aplicarVN']));
  const f=correr(c,`vnFicha([{id:'vieja',curp:'C',obra_id:'A',estatus:'BAJA'},{id:'otro',curp:'C',obra_id:'B',estatus:'ACTIVO'},{id:'buena',curp:'C',obra_id:'A',estatus:'ACTIVO'}],{curp:'C'},'A')`);
  eq([f.w.id,f.otras.map(x=>x.id)],['buena',['otro','vieja']],'elige la ficha activa del centro del reporte');
  eq(correr(c,`vnNeto({sd:300,sal_semanal:2000},{sd:350,sdi:360},true,true,false)`),{actual:2000,nuevo:2350,segunSalario:true},'neto actual y nuevo');
  ok(correr(c,`vnNeto({sd:300,sal_semanal:2600},{sd:350,sdi:360},true,true,false)`).segunSalario===false,'sueldo pactado: el neto no se marca solo');
  ok(correr(c,`vnNeto({sd:300,sal_semanal:1980},{sd:350,sdi:360},true,true,false)`).segunSalario===true,'neto calculado con los valores del año anterior: no es un sueldo pactado');
  const e=correr(c,`_VN=[{w:{id:'w1',nombres:'UNO',obra_id:'A',estatus:'ACTIVO',updated_at:'v1'},e:{clave:9,sd:350,sdi:360},numDif:true,sdDif:true,neto:{actual:2000,nuevo:2350,segunSalario:true}},{w:{id:'w2',nombres:'DOS',obra_id:'A',estatus:'BAJA',updated_at:'v2'},e:{clave:8},numDif:true}];_VN.map(vnOpciones).join('')`);
  c.document.body.innerHTML+=e+'<button id="vn-aplicar"></button><div id="vn-out"></div>';
  ok(/hoy \$2000\.00 → quedará \$2350\.00/.test(c.document.body.textContent)&&!c.$('vn-n-1').hasAttribute('checked')&&/CENTRO A · BAJA/.test(c.document.body.textContent),'muestra centro, estado y neto; una ficha en BAJA no va marcada');
  ['vn-n-0','vn-s-0','vn-ne-0','vn-n-1'].forEach(k=>{c.$(k).checked=true;});const envios=[];
  c.sb={rpc:async(nombre,{p})=>{envios.push([nombre,p]);return {data:{ok:1,fallas:1,personas:[{trabajador_id:'w1',ok:true,aplicado:'número #9 y salario'},{trabajador_id:'w2',ok:false,motivo:'El #8 lo tiene otra persona.'}]}};},from(){throw Error('sin escrituras directas');}};
  await correr(c,'aplicarVN()');
  eq(envios,[['control_aplicar_noi',{personas:[{id:'w1',version:'v1',no_trab:9,sd:350,sal_semanal:2350},{id:'w2',version:'v2',no_trab:8}]}]],'números, salario y neto en una sola operación');
  ok(/1 de 2 personas quedaron completas; 1 no/.test(c.$('vn-out').textContent)&&/El #8 lo tiene otra persona/.test(c.$('vn-out').textContent),'explica a quién no se le guardó');
 }
 // ---------- 4. Guardados: fila confirmada, permiso y doble clic ----------
 {const c=caja();correr(c,GUARDAS);c.sb=base([{id:'w1'}],{permiso:false});
  ok(/tu usuario no puede modificarlo/.test(await correr(c,`guardadoSinConfirmar(sb.from('trabajadores').update({a:1}).eq('id','w1'))`)),'cero filas no es un guardado');
  c.sb=base([{id:'w1'}]);ok(await correr(c,`guardadoSinConfirmar(sb.from('trabajadores').update({a:1}).eq('id','w1'))`)==='','una fila confirmada sí');
  c.veces=0;c.boton={disabled:false,textContent:'Guardar'};await correr(c,`Promise.all([1,2].map(()=>unaVez(boton,async()=>{veces++;await new Promise(r=>setTimeout(r,5));})))`);
  ok(c.veces===1&&!c.boton.disabled&&c.boton.textContent==='Guardar','dos clics guardan una vez');
  for(const [f,k] of [['23-vacaciones.js','saveVac('],['23-vacaciones.js','savePrimaPago('],['08-retenciones-incidencias.js','saveDescuento(']]){
   const src=fs.readFileSync(DIR+f,'utf8'),b=src.match(new RegExp('onclick="[^"]*'+k.replace('(','\\(')+'[^"]*"','g'))||[];ok(b.length&&b.every(x=>x.includes('unaVez(this')),'el botón de '+k+') queda ocupado mientras guarda');}
  // Dos envíos de la misma ventana llevan la misma referencia.
  const v=caja({WORKERS:[{id:'w1',obra_id:'A'}],openVacForm(){},vacEsAjuste:()=>false,saldoVac:()=>({saldo:20}),detalleDiasVac:()=>({dias:3}),_uuid:()=>'otra',today:()=>'2026-12-23',iniAntig:()=>'2020-01-15',VAC:[],_VACOP:{id:'ventana-1',enviados:[]}});correr(v,GUARDAS);v.sb=base([]);
  v.document.body.innerHTML+='<input id="vc-tipo" value="VACACIONES"><input id="vc-d1" value="2026-12-01"><input id="vc-d2" value="2026-12-03"><input id="vc-dias" value="3"><input id="vc-notas" value="">';
  correr(v,tomar('23-vacaciones.js',['detalleDiasVac','vacDiasConFalta','saveVac']));await correr(v,"saveVac('w1')");await correr(v,"saveVac('w1')");eq(v.sb.reg.map(x=>x.ins.id),['ventana-1','ventana-1'],'vacaciones: una referencia por ventana');
 }
 // ---------- 5. Alta y edición ----------
 {const c=caja();const RX=fs.readFileSync(DIR+'00-configuracion-utilidades.js','utf8').match(/const RX = \{[^\n]*\};/)[0].replace('const','var');
  correr(c,RX+'\n'+tomar('05-alta-edicion.js',['CAMPOS_ALTA','fechasIncongruentes','curpSospechosa','edoNacimientoComparable','personaPintar','personaFichas'])+'\n'+tomar('06-movimientos-historial.js',['IGNORE_H','CAMPO_FICHA','campoFicha','valorFicha','histIgual'])+'\n'+GUARDAS+'\n'+tomar('05-alta-edicion.js',['compararFichaCambiada','guardarSobreFichaNueva']));
  const mal=(w,p)=>correr(c,`fechasIncongruentes(${JSON.stringify(w)},${JSON.stringify(p||null)}).map(x=>x.k)`);
  eq(mal({fecha_nacimiento:'1990-01-01',fecha_alta:'2026-01-05',estatus:'ACTIVO'}),[],'fechas en orden');
  eq(mal({fecha_nacimiento:'2015-01-01',fecha_alta:'2026-01-05'}),['fecha_nacimiento'],'menor de 15 años al ingresar');
  eq(mal({fecha_alta:'2026-01-05',fecha_baja:'2025-12-01',estatus:'BAJA'}),['fecha_baja'],'baja antes del ingreso');
  eq(mal({fecha_alta:'2026-01-05',estatus:'BAJA'}),['fecha_baja'],'BAJA sin fecha');
  eq(mal({fecha_reingreso:'2026-05-01'},{fecha_alta:'2026-01-05',fecha_baja:'2026-06-01',estatus:'ACTIVO'}),['fecha_reingreso'],'reingreso antes de la baja anterior');
  eq(mal({fecha_alta:'2206-01-05'}),['fecha_alta'],'año equivocado');
  ok(!correr(c,'CAMPOS_ALTA').some(([k])=>k==='correo'),'el correo no detiene el alta');
  ok(correr(c,`edoNacimientoComparable('Michoacán')`)==='MICHOACAN'&&correr(c,`edoNacimientoComparable('CDMX')`)==='CIUDAD DE MEXICO','acentos y nombres equivalentes no son discrepancia');
  ok(/RFC/.test(correr(c,`curpSospechosa({curp:'XEXX900101HHGRLHA2',rfc:'XEXX850101AB1'})`))&&correr(c,`curpSospechosa({curp:'XEXX900101HHGRLHA2',rfc:'XEXX900101AB1'})`)==='','CURP que no corresponde al RFC');
  // La misma persona en otro centro.
  c.document.body.innerHTML+='<div id="wf-persona"></div><input id="cf-x">';
  correr(c,`personaPintar({fichas:[{id:'p1',obra_id:'B',obra:'CENTRO B',no_trab:5,nombre:'UNO',estatus:'ACTIVO'},{id:'p2',obra_id:'A',obra:'CENTRO A',no_trab:6,nombre:'UNO',estatus:'BAJA',fecha_baja:'2026-05-01'},{id:'p3',obra_id:'B',obra:'CENTRO B',nombre:'UNO',estatus:'BAJA'}],otros:0})`);
  eq([...c.$('wf-persona').querySelectorAll('button')].map(b=>b.textContent),['Abrir ficha','Transferir a este centro','Abrir ficha','Reingresar','Abrir ficha','Reingresar en este centro'],'ofrece abrir, transferir o reingresar según el caso');
  // Edición simultánea: se conserva lo del otro y sólo se envía lo propio.
  const ficha={id:'w1',nombres:'UNO',telefono:'1',contratista:'A',direccion:'X',obra_id:'A',docs:{INE:'ENTREGADO'},updated_at:'v1'},hoy={...ficha,telefono:'2',contratista:'B',docs:{INE:'ENTREGADO',CURP:'ENTREGADO'},updated_at:'v2'};
  c.sb=base([hoy]);c.trasGuardarTrabajador=async()=>{};c.errorGuardarTrabajador=async e=>e.message;c.document.body.innerHTML+='<div id="worker-form-body"></div>';
  const raiz=c.$('worker-form-body');raiz._wfOriginal=ficha;raiz._wfInicial={telefono:'1',contratista:'A',direccion:'X',docs:{INE:'ENTREGADO'}};
  c.mio={telefono:'3',contratista:'A',direccion:'Y',docs:{INE:'ENTREGADO',NSS:'ENTREGADO'}};
  ok(await correr(c,`compararFichaCambiada(mio,'w1',{})`),'muestra la comparación');const t=c.$('modals').textContent;
  ok(!c.sb.reg.length&&/Contratista: ahora dice B/.test(t)&&/Domicilio: Y/.test(t)&&/elige cuál queda/.test(t)&&/Teléfono/.test(t),'dice qué cambió cada quien y pide elegir en lo que choca');
  c.document.querySelector=s=>/:checked/.test(s)?{value:'mio'}:null;await correr(c,'guardarSobreFichaNueva()');
  eq(c.sb.reg.map(x=>[x.v,x.f]),[[{docs:{INE:'ENTREGADO',CURP:'ENTREGADO',NSS:'ENTREGADO'},direccion:'Y',telefono:'3',actualizado_por:'prueba@ficticio.test'},[['id','w1'],['updated_at','v2']]]],'envía sólo lo que esta persona cambió, sobre la versión revisada');
  ok(hoy.contratista==='B','no borra lo que guardó la otra persona');
 }
 // ---------- 6. Papelera y RENAPO ----------
 {const c=caja({CHEQUES:[{id:'q1',trabajador_id:'w1',num_cheque:'501',importe:900,estatus:'EXPEDIDO'},{id:'q2',trabajador_id:'w1',estatus:'CANCELADO'}],DESC:[{trabajador_id:'w1',tipo:'INFONAVIT',numero_credito:'13',monto:412.3,activo:true,recurrente:true},{trabajador_id:'w2',activo:true}]});
  correr(c,tomar('04-padron-expedientes.js',['pendientesDeTrabajador']));
  eq(correr(c,`pendientesDeTrabajador({id:'w1'})`),['Cheque 501 de $900.00 · expedido','INFONAVIT 13 activo de $412.30'],'eliminar avisa de cheques vivos y créditos');
  const src=fs.readFileSync(DIR+'25-validaciones-cfdi.js','utf8'),f=src.match(/const oficial=(s=>String\(s\|\|''\)\.toUpperCase\(\)[^;]*);/);
  ok(f&&correr(c,'('+f[1]+')("Peña-López  Ruiz")')==='PEÑA-LÓPEZ RUIZ','el nombre oficial conserva Ñ y guion');
 }
 console.log('PASS traslado, historial, NOI y guardados de la ficha: '+n+' comprobaciones.');
})().catch(e=>{console.error(e);process.exit(1);});
