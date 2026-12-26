// Aguinaldo: corrida en cuatro pasos, faltas históricas en la ficha, panel de
// finiquito y post-proceso de proyección. Datos ficticios; no usa Supabase.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),{parseHTML}=require('linkedom');
const {window,document}=parseHTML('<html><body><div id="modals"></div><div id="ficha"></div></body></html>');
Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._valor??this.querySelector('option[selected]')?.getAttribute('value')??this.querySelector('option')?.getAttribute('value')??'';},set(v){this._valor=v;}});
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{const j=x=>x===undefined?x:JSON.parse(JSON.stringify(x));assert.deepStrictEqual(j(a),j(b),m);n++;};
const tick=async(k=6)=>{for(let i=0;i<k;i++)await new Promise(r=>setImmediate(r));};

// ---------- Código real de la plataforma ----------
const code=[],mods=JSON.parse(fs.readFileSync('frontend/modulos.json','utf8')).modules;
for(const p of mods){
 const s=fs.readFileSync(p,'utf8');
 for(const node of acorn.parse(s,{ecmaVersion:'latest'}).body)if(node.type==='FunctionDeclaration'||node.type==='VariableDeclaration'&&node.declarations.every(x=>x.init&&['ERRORES_CLAROS','ESTADOS_CLAROS','ISR_M','F_SEM','PERIODOS','ISR_TABLA','MOTOR_NOMINA_VERSION','SEMANA1','ERRORES_CLAROS'].includes(x.id.name)))code.push(s.slice(node.start,node.end));
}
const obras=[{id:'O',nombre:'OBRA FICTICIA',fecha_inicio:'2026-03-30',empresa_codigo:'PLATINUM',activa:true}];
const W=(id,no,o)=>({id,obra_id:'O',no_trab:no,nombres:'PERSONA '+no,primer_apellido:'FICTICIA',curp:'CURP'+no,estatus:'ACTIVO',periodo_pago:'SEMANAL',sd:500,sdi:524.65,sal_semanal:3000,fecha_alta:'2026-06-03',fecha_baja:null,fecha_reingreso:null,contratista:'MG',eliminado:false,...o});
const w1=W('w1',1,{cuenta:'1234567890',clabe:'012180012345678901',banco:'BBVA'}),w2=W('w2',2,{cuenta:'0987654321',banco:'BBVA',forma_pago:'CHEQUE'}),w3=W('w3',3,{fecha_alta:'2026-10-28'}),w4=W('w4',4,{estatus:'BAJA',fecha_baja:'2026-09-30'}),w5=W('w5',5,{periodo_pago:'QUINCENAL'});
const bdd={trabajadores:[w1,w2,w3,w4,w5],control_aguinaldo_lineas:[]};
const llamadas=[],toasts=[],descargas=[];let editar=true,rpc=null;
const sb={from(tabla){const cond=[];const q={select(){return q;},eq(k,v){cond.push(r=>r[k]===v);return q;},in(k,vs){cond.push(r=>vs.includes(r[k]));return q;},order(){return q;},
  range(a,b){return Promise.resolve({data:(bdd[tabla]||[]).filter(r=>cond.every(f=>f(r))).slice(a,b+1),error:null});}};return q;},
 rpc:async(fn,args)=>{llamadas.push({fn,args:JSON.parse(JSON.stringify(args))});return rpc(fn,args);},
 storage:{from:()=>({upload:async()=>({error:null}),createSignedUrl:async()=>({data:{signedUrl:'about:blank'}})})}};
const box={fechaMexico:require('./soporte_semana_operativa.cjs').fechaMexico,ES_VIP:false,APP_USER:{rol:'CONSULTA'},window:null,document,console,AbortController,Date,Math,JSON,Number,String,Array,Object,Set,Map,Promise,Error,RegExp,Symbol,Intl,setImmediate,
 ES_ADMIN:false,OBRA:obras[0],OBRAS:obras,WORKERS:[w1,w2,w3,w4,w5],EMPRESA_ACTIVA:'PLATINUM',EMPRESAS:{PLATINUM:{nombre:'PLATINUM',corto:'PLATINUM'},JIRE:{nombre:'JIRE',corto:'JIRE'}},
 CFGEMP:{fiscal:{anio:2026,sm:315.04,uma:117.31,umi:100.81}},CUADS:[],CONTRATISTAS:[],DESC:[],DIFS:[],FINTRANS:[],USER:{id:'u',email:'u@x'},sb,
 ST:Object.fromEntries(['title','sub','head','cell','cellC','money','fin','finMoney','total','totalMoney','sect'].map(k=>[k,{}])),
 crypto:{randomUUID:(()=>{let i=0;return()=>'00000000-0000-4000-8000-'+String(++i).padStart(12,'0');})()},
 confirm:()=>true,prompt:()=>'Motivo de prueba suficiente',scrollTo:()=>{},
 XLSX:{utils:{encode_col:i=>{let s='';for(i++;i;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s;},book_new:()=>({SheetNames:[],Sheets:{}}),book_append_sheet:(wb,ws,name)=>{wb.SheetNames.push(name);wb.Sheets[name]=ws;}}}};
box.window=box;box.globalThis=box;vm.createContext(box);
vm.runInContext(`const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fullName=w=>[w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' ').trim();
const money=v=>v==null||v===''?'':Number(v).toLocaleString('es-MX',{minimumFractionDigits:2,maximumFractionDigits:2});
const fmtD=v=>{if(!v)return'';const[y,m,d]=String(v).slice(0,10).split('-');return d+'/'+m+'/'+y;};
const today=()=>'2026-11-10';
const dmyAiso=v=>{const m=String(v||'').trim().match(/^(\\d{1,2})\\/(\\d{1,2})\\/(\\d{4})$/);return m?m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'):null;};
`+code.join('\n'),box);
for(const m of ['72-aguinaldo-nucleo','74-aguinaldo-corrida','75-faltas-historicas','77-aguinaldo-evidencias'])vm.runInContext(fs.readFileSync('frontend/modulos/'+m+'.js','utf8'),box);
Object.assign(box,{toast:(s,t)=>toasts.push({s,t}),puedeEditarTrabajador:()=>editar,razonSocialEmpresa:()=>'RAZÓN FICTICIA',dl:async(wb,name)=>{descargas.push({wb,name});},
 buildSheet:(rows,styles,widths,merges)=>{const ws={_rows:rows,_widths:widths,_merges:merges};rows.forEach((row,r)=>row.forEach((v,c)=>ws[box.XLSX.utils.encode_col(c)+(r+1)]={t:typeof v==='number'?'n':'s',v}));return ws;}});
const A=box.PLATINUM_AGUINALDO,UI=box.PLATINUM_AGUINALDO_UI,FH=box.PLATINUM_FALTAS_HIST,$=id=>document.getElementById(id);
const click=el=>{assert(el,'elemento inexistente');el.dispatchEvent(new window.Event('click',{bubbles:true}));};
const valor=(id,v)=>{const el=$(id);assert(el,id);el.value=v;el.setAttribute?.('value',v);};

// ---------- Contexto ficticio del servidor ----------
const persona=(w,o={})=>({trabajador_id:w.id,obra_id:w.obra_id,empresa_codigo:'PLATINUM',identidad:w.curp,huella_fuentes:'H-'+w.id,movimientos:[],calendario:[],faltas_semana:[],historicas:[],aplicaciones:[],papeles:[],finiquitos:[],...o});
let ctx={w1:persona(w1),w2:persona(w2,{calendario:[{id:'c1',fecha:'2026-07-07',id_incidencia:2},{id:'c2',fecha:'2026-08-11',id_incidencia:9}]}),w3:persona(w3),
 w4:persona(w4,{finiquitos:[{id:'f4',periodo:'2026-09-30',monto_aplicado:5200,aguinaldo:null}]}),w5:persona(w5)};
const servidor=(fn,a)=>{
 const d=a.p_datos||{};
 if(fn==='control_aguinaldo'&&a.p_accion==='CONTEXTO')return {data:{ejercicio:d.ejercicio,contrato_version:'AG_CICLO_V1',salud:true,coberturas:[{obra_id:'O',inicio_centro:'2026-03-30',primera_captura_calendario:'2026-04-02',primera_semana_descuentos:1}],personas:d.trabajadores.map(id=>ctx[id]).filter(Boolean).map(x=>d.alcance!=='CICLO_VIGENTE_V1'?x:({...x,contrato_version:'AG_CICLO_V1',ciclo:{inicio:coalesceInicio(x.trabajador_id),activo:true},fiscal_anual:x.fiscal_anual||{exento_usado:0,pendientes:[]},evidencias_ciclo:x.evidencias_ciclo||[]}))}};
 throw Error('RPC no esperada '+fn+' '+a.p_accion);
};
rpc=servidor;
function coalesceInicio(id){const w=bdd.trabajadores.find(w=>w.id===id);return w.fecha_reingreso||w.fecha_alta;}

(async()=>{
 // ---------- 1. Corrida: parámetros y cálculo ----------
 UI.abrir();ok($('agc'),'abre la corrida');
 eq([...document.querySelectorAll('[data-agc-paso]')].map(b=>b.disabled),[false,true,true,true],'pasos 2 a 4 bloqueados hasta calcular');
 valor('agc-centro','O');valor('agc-desde','2026-03-30');valor('agc-hasta','2026-10-27');valor('agc-fecha_destino','2026-12-09');
 valor('agc-hasta','2026-03-01');click(document.querySelector('[data-agc-acc="calcular"]'));await tick();
 ok(toasts.at(-1).s.includes('invertido'),'rango invertido rechazado');
 valor('agc-hasta','2026-10-27');valor('agc-dias_pactados','20');click(document.querySelector('[data-agc-acc="calcular"]'));await tick();
 ok(toasts.at(-1).s.includes('respalda más de 15'),'días superiores a 15 exigen respaldo');
 valor('agc-dias_pactados','15');click(document.querySelector('[data-agc-acc="calcular"]'));await tick(20);
 const S=UI._pruebas.estado();
 eq(S.paso,1,'pasa a personal y cálculo');
 eq(S.filas.map(f=>f.w.no_trab),[1,2,5],'incluidos: vínculo en el rango y activos hoy');
 const f1=S.filas[0],f2=S.filas[1],f5=S.filas[2];
 eq([f1.fila.derecho.dias_computables,f1.fila.bruto_causado],[212,4356.16],'caso de referencia: 212 días, $500, 15 días');
 const r4=v=>Math.round(v*1e4)/1e4;
 eq([r4(f2.fila.derecho.faltas_afectan),r4(f2.fila.derecho.dias_computables),f2.fila.bruto_causado,f2.fila.derecho.faltas_dias_naturales],[2.1667,209.8333,4311.64,2],'dos faltas: catálogo 2 con séptimo proporcional NOI (7/6) y catálogo 9 sin séptimo (1) → 209.83 días');
 eq([f1.dest.semana,f1.dest.desde,f1.dest.hasta,f1.dest.fecha_pago],[37,'2026-12-07','2026-12-13','2026-12-11'],'nómina destino por calendario del centro');
 eq([f1.fila.fiscal.exento,f1.fila.fiscal.gravado],[3519.3,836.86],'exento 30 UMA 2026 por fecha de pago');
 const N=box.nominaSemanal(w1,{faltas:0}),i96=A.isrArt96Semanal({bruto_ordinario:N.bruto,dias:7,gravado:836.86},box.FISC(),box.isrPeriodo);
 eq([f1.fila.fiscal.isr,f1.fila.fiscal.neto],[i96.isr,Math.round((4356.16-i96.isr)*100)/100],'ISR incremental art. 96 del motor semanal');
 ok(i96.isr>0&&i96.isr<836.86,'ISR acotado al gravado');
 ok(f5.fila.estado==='BLOQUEADA'&&f5.fila.observaciones.some(o=>o.codigo==='FISCAL_INCOMPLETO'),'quincenal sin perfil validado: fiscal incompleto, no se aplica');
 eq(S.fuera.map(f=>[f.w.no_trab,f.motivo]),[[3,'EXCLUIDO_POR_FILTRO']],'alta posterior al filtro; las bajas se excluyen antes de consultar contexto');
 ok(S.fuera[0].sel.detalle.includes('2026-10-27'),'explica el límite del rango');
 ok([...S.sel].length===2,'preselecciona sólo filas listas');
 const tabla=$('agc-cuerpo').textContent;
 ok(tabla.includes('4,356.16')&&tabla.includes('4,311.64')&&tabla.includes('Fuera de esta corrida'),'tabla con bruto causado y sección de excluidos');
 ok(tabla.includes('8,667.80'),'total de filas seleccionadas');
 // Cambiar el rango a 28/10 incluye el alta del 28; FECHA_ALTA desde 30/03 sólo altas del rango.
 const p={...S.p,hasta:'2026-10-28'};
 eq(UI._pruebas.calcularPersona(w3,ctx.w3,p).sel.incluido,true,'mover el límite un día incluye el alta del 28/10');
 eq(UI._pruebas.calcularPersona(w1,ctx.w1,{...p,modo:'FECHA_ALTA',desde:'2026-06-04'}).sel.incluido,false,'FECHA_ALTA: sólo altas dentro del rango');
 eq(UI._pruebas.calcularPersona(w1,ctx.w1,{...p,modo:'FECHA_ALTA',desde:'2026-06-04'}).fila.bruto_causado,4356.16,'el filtro no cambia lo causado');
 // Baja con saldo: va al finiquito; finiquito global = evidencia pendiente.
 const b4=UI._pruebas.calcularPersona(w4,ctx.w4,{...p,estatus:'BAJAS_CON_SALDO',fecha_estatus:'2026-11-10'});
 ok(b4.sel.incluido&&b4.fila.observaciones.some(o=>o.codigo==='BAJA_FINIQUITO')&&b4.fila.observaciones.some(o=>o.codigo==='EVIDENCIA_PENDIENTE'),'baja: saldo por finiquito y finiquito global pendiente de desglose');
 // Segunda quincena con ajuste mensual: art. 96 bloqueado; art. 174 permitido.
 const q2=UI._pruebas.calcularPersona(w5,ctx.w5,{...p,fecha_destino:'2026-12-23'});
 ok(q2.dest.desde==='2026-12-16'&&q2.fila.observaciones.some(o=>o.codigo==='FISCAL_INCOMPLETO'&&o.texto.includes('174')),'Q2 con ajuste mensual exige art. 174');
 const q2b=UI._pruebas.calcularPersona(w5,ctx.w5,{...p,fecha_destino:'2026-12-23',metodo_isr:'ART174'});
 ok(q2b.fila.estado==='LISTA'&&q2b.fila.fiscal.isr_detalle.metodo==='ART174'&&q2b.dest.fecha_pago==='2026-12-31','art. 174: quincena 16–31, pago al cierre');
 // Pagos anteriores: aplicación autorizada acredita; CFDI y pago de la misma operación una vez.
 const pre=persona(w1,{aplicaciones:[{id:'L0',estado:'APLICADO',estado_destino:'PAGADO',bruto:2000,exento:2000,fecha_pago:'2026-11-06',semana:32,obra_id:'O'}]});
 const r1=UI._pruebas.calcularPersona(w1,pre,p);
 eq([r1.fila.conciliacion.acreditado,r1.fila.saldo,r1.fila.fiscal.exento,r1.fila.fiscal.gravado],[2000,2356.16,1519.3,836.86],'parcialidad: saldo y exención restante');
 eq(UI._pruebas.importesDe(r1).bruto,2356.16,'la proyección paga sólo el saldo: causado − acreditado');
 const dup=UI._pruebas.evidenciasDe(persona(w1,{finiquitos:[{id:'a',periodo:'2026-05-31',aguinaldo:900,exento_ag:900}],papeles:[{id:'p',fecha_baja:'2026-05-31',revision:2,aguinaldo:900,exento_ag:900}]}),[],2026);
 eq(A.conciliar(4000,dup,'2026').acreditado,900,'finiquito y sus papeles: la misma operación cuenta una vez');
 eq(UI._pruebas.cantidadFaltas({tipo:'FALTA',motivo:'2 faltas sueltas'}),null,'no infiere faltas de notas libres');
 eq(UI._pruebas.cantidadFaltas({tipo:'FALTA',calculo:{modo:'AUTOMATICO',faltas:2,incapacidad_imss:0}}).faltas,2,'usa el desglose del motor');

 // ---------- 2. Desglose y conciliación ----------
 click(document.querySelector('[data-agc-acc="desglose"][data-i="0"]'));
 const des=document.querySelectorAll('.overlay')[1].textContent;
 ok(des.includes('500.00 × 15 × 212 ÷ 365')&&des.includes('3,519.30')&&des.includes('Art. 96'),'desglose individual: fórmula, exención e ISR');
 box.closeModal2();
 click(document.querySelector('[data-agc-paso="2"]'));ok($('agc-cuerpo').textContent.includes('Acreditado'),'paso de conciliación');

 // ---------- 3. Excel para firmas ----------
 click(document.querySelector('[data-agc-acc="ir"][data-paso="3"]'));await tick();
 click(document.querySelector('#agc-pie [data-agc-acc="excel"]'));await tick();
 const xl=descargas.at(-1).wb.Sheets['AGUINALDO 2026']._rows;
 ok(xl[2].includes('FIRMA DE RECIBIDO')&&xl.filter(r=>typeof r[0]==='number').length===2,'Excel para firmas con las filas seleccionadas');

 // ---------- 4. Proyección de pago (nómina extraordinaria) ----------
 ok(!document.querySelector('[data-agc-acc="aplicar"]')&&!document.querySelector('[data-agc-acc="historial"]'),'sin «Aplicar a nómina» ni historial de aplicaciones');
 ok(document.querySelector('[data-agc-paso="3"]').textContent.includes('Proyección de pago'),'el paso 4 es la proyección de pago');
 eq([S.pago.partes,S.pago.fecha1,S.pago.fecha2],[1,'2026-11-13','2026-11-20'],'por omisión: un pago el viernes de esta semana; la 2.ª parte se propone el viernes siguiente');
 eq([UI._pruebas.viernesDesde('2026-11-13'),UI._pruebas.viernesDesde('2026-11-14'),UI._pruebas.viernesDesde('2026-12-03')],['2026-11-13','2026-11-20','2026-12-04'],'viernes de la semana (incluye el mismo viernes)');
 ok(!$('agc-pago2'),'un solo pago: sin segunda fecha');
 const antesProy=descargas.length;click(document.querySelector('[data-agc-acc="proyeccion"]'));await tick();
 eq(descargas.length,antesProy+1,'genera la proyección');
 {const d=descargas.at(-1);eq(d.wb.SheetNames,['PAGO 13-11-2026','REFERENCIA FISCAL'],'un pago y referencia fiscal separada');ok(/^PROYECCION_INTERNA_AGUINALDO_2026_PLATINUM_PAGO_2026-11-13\.xlsx$/.test(d.name),'nombre del archivo');
  const hoja=d.wb.Sheets['PAGO 13-11-2026'],r=hoja._rows;
  eq(r[2],['NO.','NOMBRE COMPLETO','CENTRO','CUENTA','CLABE','BANCO','AGUINALDO\nCAUSADO','BASE INTERNA\n30 UMA','EXCEDENTE\nINTERNO','ISR ESTIMADO\nINTERNO','NETO DE\nPROYECCIÓN','FORMA DE PAGO'],'columnas de la proyección interna');
  ok(r[0][0].includes('CÁLCULO INTERNO')&&r[0][0].includes('13/11/2026'),'título: nómina extraordinaria y fecha de pago');
  const x1=f1.fila.fiscal,x2=f2.fila.fiscal,a=r.find(v=>v[0]===1),b=r.find(v=>v[0]===2);
  eq(a,[1,'FICTICIA PERSONA 1','OBRA FICTICIA','1234567890','/012180012345678901','BBVA',f1.fila.bruto_a_pagar,x1.exento,x1.gravado,x1.isr,x1.neto,'TRANSFERENCIA'],'renglón por transferencia = cálculo de la pantalla');
  eq([b[3],b[4],b[11],b[10]],['0987654321','—','CHEQUE',x2.neto],'cheque: su sección y su neto');
  ok(r.some(v=>String(v[0]).startsWith('AGUINALDO POR TRANSFERENCIA · 1'))&&r.some(v=>String(v[0]).startsWith('AGUINALDO POR CHEQUE · 1')),'secciones por forma de pago');
  const tot=r.find(v=>String(v[0]).startsWith('TOTAL ·'));eq(tot.slice(6,11),[f1.fila.bruto_a_pagar+f2.fila.bruto_a_pagar,x1.exento+x2.exento,x1.gravado+x2.gravado,x1.isr+x2.isr,x1.neto+x2.neto].map(v=>Math.round(v*100)/100),'total general');
  const fila1=r.indexOf(a)+1;eq([hoja['G'+fila1].f,hoja['K'+fila1].f],[`H${fila1}+I${fila1}`,`G${fila1}-J${fila1}`],'fórmulas: causado = exento + gravado; neto = causado − ISR');
  ok(!r[2].some(c=>/INCIDENCIA|CRÉDITO|FALTAS/.test(c)),'sin columnas de incidencias ni créditos');}
 // Dos partes iguales.
 const radio2=$('agc-partes-2');radio2.checked=true;radio2.dispatchEvent(new window.Event('change',{bubbles:true}));
 ok($('agc-pago2')&&$('agc-pago2').value==='2026-11-20'&&$('agc-cuerpo').textContent.includes('Parte 2'),'dos partes: segunda fecha el viernes siguiente y resumen por parte');
 valor('agc-pago1','2026-12-04');$('agc-pago1').dispatchEvent(new window.Event('change',{bubbles:true}));
 eq([S.pago.fecha1,S.pago.fecha2],['2026-12-04','2026-12-11'],'mover la 1.ª fecha arrastra la 2.ª propuesta');
 click(document.querySelector('[data-agc-acc="proyeccion"]'));await tick();
 {const d=descargas.at(-1);eq(d.wb.SheetNames,['CONCENTRADO','PARTE 1 04-12-2026','PARTE 2 11-12-2026','REFERENCIA FISCAL'],'dos partes con referencia fiscal separada');ok(d.name.endsWith('2_PARTES_2026-12-04_Y_2026-12-11.xlsx'),'nombre con ambas fechas');
  const p1=d.wb.Sheets['PARTE 1 04-12-2026']._rows,p2=d.wb.Sheets['PARTE 2 11-12-2026']._rows,con=d.wb.Sheets.CONCENTRADO._rows;
  ok(p1[0][0].includes('PARTE 1 DE 2')&&p2[0][0].includes('PARTE 2 DE 2')&&p2[0][0].includes('11/12/2026'),'títulos por parte');
  for(const f of [f1,f2]){const a=p1.find(v=>v[0]===f.w.no_trab),b=p2.find(v=>v[0]===f.w.no_trab),x=f.fila.fiscal,tot=[f.fila.bruto_a_pagar,x.exento,x.gravado,x.isr,x.neto];
   eq([6,7,8,9,10].map(c=>Math.round((a[c]+b[c])*100)/100),tot,`#${f.w.no_trab}: parte 1 + parte 2 = total en cada concepto`);
   ok([6,7,8,9,10].every(c=>Math.abs(a[c]-b[c])<=0.011),`#${f.w.no_trab}: partes iguales (diferencia máxima 1 centavo)`);
   ok([a,b].every(v=>Math.round((v[7]+v[8])*100)===Math.round(v[6]*100)&&Math.round((v[6]-v[9])*100)===Math.round(v[10]*100)),`#${f.w.no_trab}: cada parte cuadra (causado = exento + gravado; neto = causado − ISR)`);
   const c=con.find(v=>v[0]===f.w.no_trab);eq([c[8],c[9],c[10]],[x.neto,a[10],b[10]],`#${f.w.no_trab}: concentrado con neto total y de cada parte`);}}
 {const [a,b]=UI._pruebas.partesDe({bruto:100.01,exento:50.01,gravado:50,isr:5.01,neto:95,dif:0,transferir:95},2);
  eq([a.exento,b.exento,a.isr,b.isr,a.bruto,b.bruto,a.neto,b.neto],[25.01,25,2.51,2.5,50.01,50,47.5,47.5],'centavo impar: va en la 1.ª parte y la suma es exacta');}
 // Ruta real del botón: el presupuesto interno no entra a la conciliación fiscal.
 const enviadasFiscal=[];box.PLATINUM_CONCILIADOR_AGUINALDO={enviar:pr=>enviadasFiscal.push(pr)};
 $('agc-pago1').dispatchEvent(new window.Event('change',{bubbles:true}));
 ok(document.querySelector('[data-agc-acc="conciliacion"]').textContent.includes('cálculo fiscal'),'Botón explica el contexto fiscal');
 click(document.querySelector('[data-agc-acc="conciliacion"]'));await tick();
 eq(enviadasFiscal.length,1,'Se envía una sola propuesta');eq([enviadasFiscal[0].interna,enviadasFiscal[0].criterio],[false,'FISCAL_ANUAL'],'Se conserva el acumulado fiscal al conciliar');
 ok(enviadasFiscal[0].filas.every(x=>!x.criterio_interno&&!x.referencia_fiscal),'No se propagan metadatos internos como exento fiscal');
 ok(UI._pruebas.filasProyeccion().interna,'El presupuesto de la pantalla continúa interno tras enviar el fiscal');
 // Validaciones con función real.
 valor('agc-pago2','2026-12-04');$('agc-pago2').dispatchEvent(new window.Event('change',{bubbles:true}));
 ok(document.querySelector('[data-agc-acc="proyeccion"]').disabled&&$('agc-cuerpo').textContent.includes('después de la primera'),'la 2.ª parte debe ser posterior');
 valor('agc-pago1','2027-01-08');$('agc-pago1').dispatchEvent(new window.Event('change',{bubbles:true}));valor('agc-pago2','2027-01-15');$('agc-pago2').dispatchEvent(new window.Event('change',{bubbles:true}));
 ok(document.querySelector('[data-agc-acc="proyeccion"]').disabled&&$('agc-cuerpo').textContent.includes('otro ejercicio fiscal'),'pago en otro año: exige recalcular la exención');
 valor('agc-pago1','2026-12-04');$('agc-pago1').dispatchEvent(new window.Event('change',{bubbles:true}));
 const radio1=$('agc-partes-1');radio1.checked=true;radio1.dispatchEvent(new window.Event('change',{bubbles:true}));
 ok(!$('agc-pago2')&&!document.querySelector('[data-agc-acc="proyeccion"]').disabled,'regresar a un solo pago');
 eq(llamadas.filter(c=>c.args.p_accion==='APLICAR').length,0,'la proyección no aplica nada a la nómina');
 click(document.querySelector('[data-agc-paso="1"]'));click(document.querySelector('[data-agc-acc="calcular"]'));await tick(20);
 ok(UI._pruebas.estado().paso===1&&UI._pruebas.estado().filas.length===3,'recalcular desde el paso 2 usa los parámetros vigentes');
 eq(UI._pruebas.estado().pago.fecha1,'2026-12-04','recalcular conserva las opciones de pago');
 box.closeModal();

 // Reingreso pendiente seleccionable, resolución por fila, importes indeterminados y paginación.
 const rev=W('rev',77,{fecha_alta:'2026-04-20',fecha_baja:'2026-05-25',fecha_reingreso:'2026-08-31'});
 bdd.trabajadores.push(rev);ctx.rev=persona(rev,{movimientos:[
  {id:'alta',accion:'ALTA',fecha_alta:'2026-04-20',fecha:'2026-04-20T12:00:00Z'},
  {id:'baja',accion:'BAJA',fecha_baja:'2026-05-25',fecha:'2026-05-25T12:00:00Z'},
  {id:'reing',accion:'REACTIVACION',fecha_reingreso:'2026-08-31',fecha:'2026-09-01T12:00:00Z'}],fiscal_anual:{exento_usado:0,pendientes:[{motivo:'BAJA_ANTERIOR_SIN_FUENTE_FISCAL_VERIFICADA',fecha_baja:'2026-05-25'},{motivo:'CFDI_UUID_IMPORTES_CONTRADICTORIOS',documento_id:'DOC-CONTRADICTORIO'}]}});
 UI.abrir();valor('agc-texto','77');valor('agc-fecha_destino','2026-12-09');
 click(document.querySelector('[data-agc-acc="calcular"]'));await tick(20);
 const revision=UI._pruebas.estado(),rv=revision.filas[0];
 eq([rv.estado_revision,rv.puede_revisar,rv.puede_aplicar],['FISCAL_PENDIENTE',true,false],'bruto del ciclo disponible; acumulado fiscal contradictorio impide aplicar neto');
 const casilla=document.querySelector('[data-agc-sel="rev"]');
 ok(casilla&&!casilla.disabled,'casilla del pendiente disponible');
 casilla.checked=true;casilla.dispatchEvent(new window.Event('change',{bubbles:true}));
 ok(revision.sel.has('rev'),'selección estable por ID');
 ok($('agc-cuerpo').textContent.includes('2026-05-25')&&$('agc-cuerpo').textContent.includes('Por confirmar'),'motivo concreto y saldo indeterminado');
 assert.throws(()=>UI._pruebas.filasProyeccion(),/Selecciona en el paso 2/);n++;
 click(document.querySelector('[data-agc-acc="analisis"]'));await tick();
 const analisis=descargas.at(-1).wb.Sheets['ANÁLISIS']._rows[3];
 ok(analisis[9]>0&&analisis[12]===''&&analisis[15]===''&&analisis[16]==='','análisis exporta bruto calculable y saldo/ISR/neto pendientes vacíos');
 const descargasAntes=descargas.length;
 click(document.querySelector('#agc-pie [data-agc-acc="excel"]'));await tick();
 eq(descargas.length,descargasAntes,'el pendiente no pasa al Excel para firmas');
 click(document.querySelector('[data-agc-paso="3"]'));
 ok(document.querySelector('[data-agc-acc="proyeccion"]').disabled&&$('agc-cuerpo').textContent.includes('1 pendiente'),'la proyección explica la fila pendiente');
 click(document.querySelector('[data-agc-paso="1"]'));
 ok(!document.querySelector('[data-agc-acc="evidencia"]'),'la corrida normal no exige vincular el finiquito del ciclo anterior');
 // Resuelta la contradicción, la baja anterior sin fuente fiscal queda como dato desconocido: exención usada $0, no bloquea.
 ctx.rev.fiscal_anual={exento_usado:0,pendientes:[{motivo:'BAJA_ANTERIOR_SIN_FUENTE_FISCAL_VERIFICADA',fecha_baja:'2026-05-25'}]};
 ctx.rev.huella_fuentes='H-rev-2';
 const parametrosAntes=JSON.stringify(revision.p),lecturasAntes=llamadas.length;
 await UI.recalcularTrabajador('rev');await tick();
 ok(revision.sel.has('rev')&&JSON.stringify(revision.p)===parametrosAntes,'resolver conserva selección y filtros');
 ok(revision.filas[0].puede_aplicar,'el dato fiscal desconocido se toma como $0 y la fila queda aplicable sin cambiar el derecho');
 {const r0=revision.filas[0];eq([r0.estado_revision,r0.fila.fiscal.exento_usado,r0.fila.conciliacion.exento_sin_dato],['LISTA',0,1],'exención usada desconocida = $0');
  ok(r0.fila.observaciones.some(o=>o.codigo==='EXENTO_SIN_DATO_CERO'&&!o.bloquea&&o.texto.includes('2026-05-25')),'aviso con el motivo concreto, sin bloqueo');
  eq(UI._pruebas.importesDe(r0).exento,r0.fila.fiscal.exento,'la proyección usa la exención calculada con usado $0');
  const antes=descargas.length;click(document.querySelector('#agc-pie [data-agc-acc="excel"]'));await tick();
  eq(descargas.length,antes+1,'ahora sí pasa al Excel para firmas');
  const xr=descargas.at(-1).wb.Sheets['AGUINALDO 2026']._rows,fila=xr.find(x=>x[0]===77);
  ok(fila,'la persona aparece en el Excel para firmas');
  eq([fila[10],fila[11],fila[12],fila[13],fila[14]],[r0.fila.bruto_a_pagar,r0.fila.fiscal.exento,r0.fila.fiscal.gravado,r0.fila.fiscal.isr,r0.fila.fiscal.neto],'Excel para firmas = cálculo (bruto, exento, gravado, ISR, neto)');
  click(document.querySelector('[data-agc-paso="2"]'));ok($('agc-cuerpo').textContent.includes('Sin dato verificado: tomado como $0')&&!$('agc-cuerpo').textContent.includes('Desconocido'),'conciliación: $0 con leyenda, ya no «Desconocido»');
  click(document.querySelector('[data-agc-paso="3"]'));ok(!document.querySelector('[data-agc-acc="proyeccion"]').disabled,'proyección habilitada');
  click(document.querySelector('[data-agc-paso="1"]'));}
 click(document.querySelector('[data-agc-acc="analisis"]'));await tick();
 {const fx=revision.filas[0].fila.fiscal,dx=A.desgloseExencion(revision.filas[0].fila,revision.filas[0].x.fiscal_anual,revision.filas[0].x.aplicaciones),row=descargas.at(-1).wb.Sheets['ANÁLISIS']._rows[3];
  eq([row[13],row[14],row[15],row[24],row[25],row[26],row[27],row[28]],[fx.exento,fx.gravado,fx.isr,dx.consumido,dx.reservado,dx.disponible,dx.isr_tarifa,dx.efecto_subsidio],'Excel de análisis = pantalla (exento, gravado, ISR, consumido, reservado, disponible, tarifa y subsidio)');}
 eq(llamadas.slice(lecturasAntes).filter(c=>c.args.p_accion==='CONTEXTO').map(c=>c.args.p_datos.trabajadores),[['rev']],'se recalcula únicamente la fila afectada');
 const rpcAntes=rpc;
 rpc=(fn,a)=>fn==='control_aguinaldo'&&a.p_accion==='CONTEXTO'?{error:{message:'RED_FICTICIA'}}:rpcAntes(fn,a);
 await assert.rejects(UI.recalcularTrabajador('rev'),/RED_FICTICIA/);n++;
 ok(!revision.filas[0].puede_aplicar&&$('agc-cuerpo').textContent.includes('Lectura fallida'),'la lectura fallida tiene motivo y pierde aptitud para aplicar');
 rpc=rpcAntes;await UI.recalcularTrabajador('rev');
 ok(revision.filas[0].puede_aplicar&&revision.sel.has('rev'),'el reintento recupera la fila conservando selección');
 click(document.querySelector('[data-agc-paso="0"]'));
 const textoFiltro=$('agc-texto');textoFiltro.dispatchEvent(new window.Event('change',{bubbles:true}));
 ok(document.querySelector('[data-agc-paso="3"]').disabled,'cambiar parámetros exige recálculo');
 click(document.querySelector('[data-agc-acc="calcular"]'));await tick(20);
 ok(revision.sel.has('rev')&&revision.filas[0].puede_aplicar,'recalcular mantiene la selección por ID');
 const antesRev=descargas.length;click(document.querySelector('[data-agc-paso="3"]'));click(document.querySelector('[data-agc-acc="proyeccion"]'));await tick(20);
 eq(descargas.length,antesRev+1,'la fila resuelta entra a la proyección');
 ok(descargas.at(-1).wb.Sheets[descargas.at(-1).wb.SheetNames[0]]._rows.some(v=>v[0]===77),'la persona aparece en la proyección');
 revision.filas=Array.from({length:51},(_,i)=>({...f1,w:{...f1.w,id:'pagina-'+i,no_trab:100+i}}));revision.sel=new Set();revision.paso=1;
 click(document.querySelector('[data-agc-paso="1"]'));
 eq(document.querySelectorAll('[data-agc-sel]').length,50,'la página limita el DOM a 50 filas');
 click(document.querySelector('[data-agc-acc="sel-todo"]'));
 eq(revision.sel.size,51,'Seleccionar todos abarca las páginas');
 click(document.querySelector('[data-agc-acc="pagina"][data-pagina="1"]'));
 ok(document.querySelectorAll('[data-agc-sel]').length===1&&document.querySelector('[data-agc-sel]').hasAttribute('checked'),'cambiar página conserva la selección');
 click(document.querySelector('[data-agc-acc="sel-ninguno"]'));eq(revision.sel.size,0,'quitar selección abarca todas las páginas');
 box.closeModal();

 // ---------- 5. Faltas históricas en la ficha ----------
 const fw=W('fw',7);const reg=[];let permisos={captura:true,correccion:true};
 ctx.fw=persona(fw,{calendario:['2026-07-07','2026-07-14','2026-08-04'].map((f,i)=>({id:'d'+i,fecha:f,id_incidencia:2}))});
 rpc=(fn,a)=>{
  const d=a.p_datos||{};
  if(fn==='control_faltas_historicas'&&a.p_accion==='LEER')return {data:{registros:reg,cobertura:{},permisos}};
  if(fn==='control_faltas_historicas'&&['REGISTRAR','CORREGIR'].includes(a.p_accion)){
   const x={id:'h'+(reg.length+1),cadena_id:d.id?reg.find(r=>r.id===d.id).cadena_id:'cad'+(reg.length+1),version:d.id?2:1,estado:'VIGENTE',ejercicio:d.ejercicio,modo:d.modo,rango_desde:d.rango_desde,fecha_corte:d.fecha_corte,
    fechas:d.fechas||[],total_acreditado:d.total_acreditado??null,digitales_al_registrar:3,naturaleza:d.naturaleza,motivo:d.motivo,fuente:d.fuente,referencia:d.referencia,actor_email:'u@x',created_at:'2026-11-10'};
   if(d.id)reg.find(r=>r.id===d.id).estado='SUSTITUIDA';reg.push(x);ctx.fw.historicas=reg.filter(r=>r.ejercicio===2026);return {data:x};}
  if(fn==='control_faltas_historicas'&&a.p_accion==='REVERTIR'){reg.find(r=>r.id===d.id).estado='REVERTIDA';return {data:{estado:'REVERTIDA'}};}
  return servidor(fn,a);
 };
 const host=$('ficha');await FH.montar(host,fw,()=>true);
 const txt=()=>host.textContent;
 ok(txt().includes('Faltas digitales')&&host.querySelector('#fh-resumen').textContent.includes('3'),'resumen con faltas digitales');
 click(host.querySelector('[data-fh="total"]'));
 valor('fh-desde','2026-06-03');valor('fh-corte','2026-09-30');valor('fh-total','8');valor('fh-motivo','Lista firmada de la obra');
 host.querySelector('#fh-total').dispatchEvent(new window.Event('input',{bubbles:true}));
 ok($('fh-vista').textContent.includes('complemento 5'),'8 acreditadas − 3 digitales = complemento 5');
 valor('fh-total','2');host.querySelector('#fh-total').dispatchEvent(new window.Event('input',{bubbles:true}));
 ok($('fh-vista').textContent.includes('Discrepancia')&&$('fh-vista').textContent.includes('siguen visibles'),'respaldo 2 vs sistema 3: discrepancia visible');
 valor('fh-total','200');click(host.querySelector('[data-fh="guardar"]'));await tick();ok(toasts.at(-1).s.includes('Cantidad imposible'),'cantidad imposible rechazada');
 valor('fh-total','8');valor('fh-corte','2026-05-01');click(host.querySelector('[data-fh="guardar"]'));await tick();ok(toasts.at(-1).s.includes('invertido'),'rango invertido rechazado');
 valor('fh-corte','2026-11-20');click(host.querySelector('[data-fh="guardar"]'));await tick();ok(toasts.at(-1).s.includes('futura'),'corte futuro rechazado');
 valor('fh-corte','2026-09-30');click(host.querySelector('[data-fh="guardar"]'));await tick(20);
 const alta=llamadas.filter(c=>c.fn==='control_faltas_historicas'&&c.args.p_accion==='REGISTRAR').at(-1).args.p_datos;
 eq([alta.modo,alta.total_acreditado,alta.rango_desde,alta.fecha_corte,alta.naturaleza,alta.fuente,alta.trabajador_id],['TOTAL_AL_CORTE',8,'2026-06-03','2026-09-30','FALTA_INJUSTIFICADA','RESPALDO_PAPEL','fw'],'registro auditado');
 ok(/^[0-9a-f-]{36}$/.test(alta.clave_idempotencia),'clave de idempotencia');
 const stats=()=>[...host.querySelectorAll('#fh-resumen .stat .n')].map(x=>x.textContent);
 eq(stats().slice(0,5),['161','3','5','8','153'],'al día de hoy: 161 días base, digitales 3 + complemento 5 = 8 que afectan, 153 computables');
 // Falta posterior al corte → 8 + 7/6 = 9.17; importar una antigua del rango → sigue igual (el total ya está en días).
 ctx.fw.calendario.push({id:'d9',fecha:'2026-10-06',id_incidencia:2});host.querySelector('#fh-ej').dispatchEvent(new window.Event('change',{bubbles:true}));await tick(20);
 eq(stats()[3],'9.17','falta posterior suma con su séptimo proporcional NOI (8 del total + 7/6)');
 ctx.fw.calendario.push({id:'d8',fecha:'2026-08-18',id_incidencia:2});host.querySelector('#fh-ej').dispatchEvent(new window.Event('change',{bubbles:true}));await tick(20);
 eq(stats()[3],'9.17','importar una falta antigua del rango no duplica');
 // Corrección versionada y reversión.
 click(host.querySelector('[data-fh="corregir"]'));valor('fh-total','9');valor('fh-motivo','Se encontró otra hoja firmada');click(host.querySelector('[data-fh="guardar"]'));await tick(20);
 const cor=llamadas.filter(c=>c.args.p_accion==='CORREGIR').at(-1).args.p_datos;
 eq([cor.id,cor.version,cor.total_acreditado,cor.motivo_cambio],['h1',1,9,'Se encontró otra hoja firmada'],'corrección crea versión con motivo');
 ok(txt().includes('v2')&&txt().includes('Versiones anteriores'),'historial de versiones visible');
 click(host.querySelector('[data-fh="revertir"]'));await tick(20);
 ok(llamadas.some(c=>c.args.p_accion==='REVERTIR'&&c.args.p_datos.id==='h2'),'reversión con motivo');
 permisos={captura:false,correccion:false};host.querySelector('#fh-ej').dispatchEvent(new window.Event('change',{bubbles:true}));await tick(20);
 ok(!host.querySelector('[data-fh="total"]')&&txt().includes('sólo puede consultar'),'consulta: sin captura ni corrección');
 ok(!llamadas.some(c=>/descuentos|imss|vacaciones/i.test(JSON.stringify(c))),'la captura no crea descuentos, IMSS ni vacaciones');

 // ---------- 6. Finiquito: fuente común informativa ----------
 const pf=document.createElement('div');document.body.appendChild(pf);
 await FH.panelFiniquito(pf,fw,'2026-09-30',2);
 ok(pf.textContent.includes('Días base')&&pf.textContent.includes('Faltas históricas')&&pf.textContent.includes('Aguinaldo ya acreditado'),'finiquito: días base, faltas y acreditado');
 ok(pf.textContent.includes('La fórmula del finiquito no cambia'),'advierte diferencia sin cambiar la fórmula');
 const fuente33=fs.readFileSync('frontend/modulos/33-finiquitos.js','utf8'),fuente71=fs.readFileSync('frontend/modulos/71-ficha-personal.js','utf8');
 ok(fuente71.includes("faltas:'Faltas históricas y acumulado'")&&fuente71.includes('PLATINUM_FALTAS_HIST.montar'),'sección en la ficha');
 ok(fuente33.includes('pr-faltas-hist')&&!/function calcPrestaciones[\s\S]{0,4000}PLATINUM_FALTAS_HIST/.test(fuente33),'panel fuera de calcPrestaciones');

 // Reingreso con cinco faltas: el acumulado anual y el ciclo de la baja tienen alcances propios.
 const reingreso=W('w6',6,{fecha_alta:'2026-08-10',fecha_baja:'2026-09-07',fecha_reingreso:'2026-09-21'});
 ctx.w6=persona(reingreso,{movimientos:[{accion:'BAJA',fecha_baja:'2026-09-07'},{accion:'REACTIVACION',fecha_reingreso:'2026-09-22'}],
  faltas_semana:[
   {id:'f26',tipo:'FALTA',motivo:'3 FALTAS · NETO NOI -100',periodo:{desde:'2026-09-21',hasta:'2026-09-27'}},
   {id:'f27',tipo:'FALTA',motivo:'2 FALTAS · NETO NOI -100',periodo:{desde:'2026-09-28',hasta:'2026-10-04'}}],
  papeles:[{id:'hist',fecha_baja:'2026-09-07',ejercicio:2026,revision:1,aguinaldo:null}]});
 const ciclo=await FH.resumen(reingreso,2026,'2026-11-04','2026-09-21');
 eq([r4(ciclo.d.faltas_afectan),ciclo.d.faltas_dias_naturales],[5.8333,5],'el resumen anual reconoce las cinco faltas registradas, con su séptimo proporcional NOI (5 × 7/6)');
 eq(ciclo.conc.pendiente.length,1,'el histórico sin desglose sigue visible en el acumulado anual');
 eq([r4(ciclo.ciclo.d.faltas_afectan),ciclo.ciclo.conc.pendiente.length],[5.8333,0],'la baja anterior no bloquea el finiquito del reingreso');
 ctx.w6.papeles.push({id:'actual',fecha_baja:'2026-11-04',ejercicio:2026,revision:1,aguinaldo:100});
 let delCiclo=await FH.resumen(reingreso,2026,'2026-11-04','2026-09-21');
 eq([delCiclo.conc.acreditado,delCiclo.ciclo.conc.acreditado],[0,0],'el papel abierto aporta un cálculo pendiente de vincular');
 ctx.w6.finiquitos.push({id:'futuro',periodo:'2026-11-07',monto_aplicado:150,aguinaldo:null});
 delCiclo=await FH.resumen(reingreso,2026,'2026-11-04','2026-09-21');
 eq(delCiclo.ciclo.conc.pendiente.length,0,'un movimiento posterior al corte queda fuera de la baja');
 ctx.w6.aplicaciones.push({id:'actual',estado:'APLICADO',estado_destino:'PAGADO',bruto:90,fecha_pago:'2026-10-09',periodo_desde:'2026-10-05',periodo_hasta:'2026-10-11'});
 delCiclo=await FH.resumen(reingreso,2026,'2026-11-04','2026-09-21');
 eq(delCiclo.ciclo.conc.acreditado,90,'el aguinaldo aplicado en el ciclo actual conserva su conciliación');
 ctx.w6.finiquitos.push({id:'vigente',periodo:'2026-10-12',monto_aplicado:150,aguinaldo:null});
 delCiclo=await FH.resumen(reingreso,2026,'2026-11-04','2026-09-21');
 eq(delCiclo.ciclo.conc.pendiente.length,1,'un finiquito sin desglose dentro del ciclo sí requiere revisión');
 ctx.w6.historicas.push({id:'contradictorio',estado:'VIGENTE',modo:'TOTAL_AL_CORTE',rango_desde:'2026-09-21',fecha_corte:'2026-10-04',total_acreditado:4,naturaleza:'FALTA_INJUSTIFICADA'});
 delCiclo=await FH.resumen(reingreso,2026,'2026-11-04','2026-09-21');
 eq(delCiclo.ciclo.d.ausencias.discrepancias.length,1,'cinco capturadas contra cuatro acreditadas conserva la discrepancia real');

 // Ficha con baja y reingreso en el año: el total sugerido empieza en el ciclo vigente y no puede cruzar la baja.
 ctx.w6.historicas=[];permisos={captura:true,correccion:true};
 {const viejo=$('ficha'),fh=viejo.cloneNode(false);viejo.replaceWith(fh);await FH.montar(fh,reingreso,()=>true);
  const tr=(await FH.resumen(reingreso,2026,'2026-11-10')).d.tramos;
  ok(tr.length===2,'dos periodos de vínculo en el año');
  click(fh.querySelector('[data-fh="total"]'));
  eq($('fh-desde').value,tr[1].desde,'el rango sugerido empieza en el reingreso (ciclo vigente), no en el primer periodo del año');
  valor('fh-desde','2026-08-10');valor('fh-corte','2026-11-04');valor('fh-total','1');valor('fh-motivo','Reporte de NOI del ejercicio');
  const antes=llamadas.length;click(fh.querySelector('[data-fh="guardar"]'));await tick();
  ok(/cruza la baja del 07\/09\/2026 y el reingreso del /.test(toasts.at(-1).s)&&/registra un total por ciclo/.test(toasts.at(-1).s),'un total que cruza la baja se rechaza con la indicación de separarlo por ciclo');
  ok(!llamadas.slice(antes).some(c=>c.fn==='control_faltas_historicas'&&c.args.p_accion==='REGISTRAR'),'no se registra');
  // Un registro anterior que cruza la baja se señala con la corrección a hacer.
  ctx.w6.historicas=[{id:'cruza',estado:'VIGENTE',modo:'TOTAL_AL_CORTE',rango_desde:'2026-08-10',fecha_corte:'2026-11-04',total_acreditado:1,naturaleza:'FALTA_INJUSTIFICADA'}];
  fh.querySelector('#fh-ej').dispatchEvent(new window.Event('change',{bubbles:true}));await tick(20);
  const alerta=[...fh.querySelectorAll('#fh-resumen [role="alert"]')].map(x=>x.textContent).join(' ');
  ok(/cruza la baja del 07\/09\/2026/.test(alerta)&&/«Corregir»/.test(alerta),'el registro que cruza la baja aparece con su corrección');
  ctx.w6.historicas=[];fh.replaceWith(viejo);}

 // ---------- 7. Proyección: post-proceso, Excel, fotografía y auditoría ----------
 const fila=(w,o)=>({w,fin:false,sueldo:3000,incidencias:0,creditos:0,otras:0,prevision:200,costo:3000,neto:3200,items:[],pago:'TRANSFERENCIA',...o});
 const base={sem:'S37',filas:[fila(w1),fila(w2,{prevision:0,neto:3000}),fila(w4,{fin:true,sueldo:5200,prevision:0,costo:5200,neto:5200,pago:'CHEQUE'})],items:[],neto:11400,costo:11200};
 const L=(o)=>({id:'L1',obra_id:'O',trabajador_id:'w1',estado:'APLICADO',periodicidad:'SEMANAL',ejercicio:2026,periodo_desde:'2026-12-07',periodo_hasta:'2026-12-13',fecha_pago:'2026-12-11',bruto:4356.16,exento:3519.3,gravado:836.86,isr:i96.isr,neto:Math.round((4356.16-i96.isr)*100)/100,metodo_isr:'ART96',...o});
 ok(box.aguinaldoAplicarModelo(base,[])===base,'sin aplicaciones: el modelo no cambia');
 const m=box.aguinaldoAplicarModelo(base,[L()]),r=m.filas[0];
 eq([r.sueldo,r.prevision,r.costo,r.neto],[3000,200,3000,Math.round((3200+L().neto)*100)/100],'neto con aguinaldo; sueldo, previsión y costo intactos');
 eq([m.costo,m.neto,m.aguinaldo.bruto,m.filas[1]],[11200,Math.round((11400+L().neto)*100)/100,4356.16,base.filas[1]],'totales y filas sin aguinaldo intactas');
 assert.throws(()=>box.aguinaldoAplicarModelo(base,[L({trabajador_id:'w4'})]),/finiquito/);n++;
 assert.throws(()=>box.aguinaldoAplicarModelo(base,[L({neto:1})]),/inconsistentes/);n++;
 eq(box.aguinaldoSinFila(m,[L(),L({id:'L9',trabajador_id:'w3'})],{periodo:'SEMANAL'}).map(l=>l.id),['L9'],'detecta aplicación sin fila');
 assert.throws(()=>box.aguinaldoExigirCompleto(m,[L(),L({id:'L9',trabajador_id:'w3'})],{periodo:'SEMANAL'}),/no tienen fila/);n++;
 eq(box.aguinaldoSinFila(m,[L({id:'Q',periodicidad:'QUINCENAL',periodo_desde:'2026-12-01',periodo_hasta:'2026-12-15'})],{periodo:'SEMANAL'}).length,0,'otra periodicidad no se mezcla');
 const meta={titulo:'S37',sub:'S',pie:'P',colB:'CONTRATISTA',codigo:'PLATINUM'};
 const disp=box.proyLibro(m,'DISPERSION',meta),cont=box.proyLibro(m,'CONTRATISTA',meta),dws=disp.Sheets[disp.SheetNames[0]],cws=cont.Sheets[cont.SheetNames[0]];
 const dh=dws._rows[2],ch=cws._rows[2];
 eq(dh.slice(6),['SUELDO REGISTRADO MENOS RETENCIONES','PREVISIÓN SOCIAL','NETO TOTAL A PAGAR','FORMA DE PAGO'],'con previsión sólo tres importes; el bruto queda en AGUINALDO');
 eq(dws._rows.find(r=>r[0]===1).slice(6,9),[r.neto-200,200,r.neto],'neto vigente con aguinaldo incluido una sola vez');
 const tot=dws._rows.findIndex(r=>String(r[0]).startsWith('TOTAL ·'))+1;eq(dws['I'+tot].v,m.neto,'total vigente sin sumar el aguinaldo otra vez');
 ok(!ch.includes('AGUINALDO BRUTO')&&cws._rows.find(r=>r[0]===1)[6]===r.neto-200,'contratista con previsión muestra los mismos tres importes');
 ok(disp.SheetNames.includes('AGUINALDO')&&disp.Sheets.AGUINALDO._rows[2].slice(6,12).join()===[4356.16,3519.3,836.86,i96.isr,'LISR 96',L().neto].join(),'hoja de desglose fiscal');
 const sin=box.proyLibro(base,'DISPERSION',meta);ok(!sin.SheetNames.includes('AGUINALDO')&&!sin.Sheets[sin.SheetNames[0]]._rows[2].includes('AGUINALDO BRUTO'),'sin aguinaldo: libro anterior');
 eq(box.aguinaldoCamposItem(r),{aguinaldo_bruto:4356.16,aguinaldo_exento:3519.3,aguinaldo_gravado:836.86,aguinaldo_isr:i96.isr,aguinaldo_neto:L().neto,aguinaldo_lineas:['L1']},'campos de fotografía');
 eq([box.aguinaldoCamposItem(base.filas[1]),box.aguinaldoCamposSnapshot(base.filas)],[{},{}],'fotografía sin aguinaldo conserva su forma');
 box.empresaDeTrabajador=()=> 'PLATINUM';
 const au=box.proyAuditoria(m,['DISPERSION']);ok(au[0].entradas.aguinaldo.bruto===4356.16&&!('aguinaldo' in au[1].entradas),'auditoría con desglose sólo donde aplica');
 // ---------- 8. Corrida normal: volumen, reintento, cancelación y fiscal separado ----------
 box.closeModal();bdd.trabajadores=Array.from({length:275},(_,i)=>W('mg-'+i,i+1,{sd:362,fecha_alta:'2026-04-20',fecha_baja:'2026-08-03',fecha_reingreso:'2026-08-31'}));
 ctx=Object.fromEntries(bdd.trabajadores.map(w=>[w.id,persona(w)]));
 let paralelos=0,maxParalelos=0;const lotesLeidos=[];
 rpc=async(fn,a)=>{if(a.p_accion!=='CONTEXTO')return servidor(fn,a);paralelos++;maxParalelos=Math.max(maxParalelos,paralelos);lotesLeidos.push(a.p_datos.trabajadores.length);await tick(1);paralelos--;return servidor(fn,a);};
 const iniciar=()=>{UI.abrir();valor('agc-fecha_destino','2026-12-09');valor('agc-metodo_isr','ART174');click(document.querySelector('[data-agc-acc="calcular"]'));};
 const tMG=Date.now();iniciar();await tick(80);const mg=UI._pruebas.estado();
 eq([mg.calculado,mg.filas.length,mg.filas.filter(f=>f.puede_aplicar).length],[true,275,275],'MG sintético completo, sin omisiones');
 ok(lotesLeidos.every(n=>n>=1&&n<=48)&&lotesLeidos.reduce((a,b)=>a+b,0)===275,'lotes acotados (1–48) sin repetir personas');eq(maxParalelos,1,'un solo pedido a la vez');
 ok(mg.filas.every(f=>f.fila.derecho.dias_computables===123),'todos usan el ciclo desde31agosto');
 ok(mg.metricas.every(m=>m.trabajadores<=48&&m.ms>=0),'duración y tamaño por lote registrados');
 const rNormal=mg.filas[0],externa=UI._pruebas.calcularPersona(rNormal.w,{...rNormal.x,evidencias_ciclo:[{id:'fiscal-previo',operacion:'CFDI:UNO',origen:'CFDI_DESGLOSADO',estado:'APLICADO',desglosado:true,importe_bruto:50,exento:50,fecha_pago:'2026-10-09'}],fiscal_anual:{exento_usado:550.12,pendientes:[]}},mg.p);
 eq([externa.fila.derecho.dias_computables,externa.fila.conciliacion.acreditado,externa.fila.fiscal.exento_usado],[123,50,550.12],'pago actual resta saldo; acumulado anual independiente');
 eq(UI._pruebas.importesDe(externa).bruto,Math.round((externa.fila.derecho.bruto-50)*100)/100,'la proyección paga el saldo después del importe externo exacto');
 const sinDato=UI._pruebas.calcularPersona(rNormal.w,{...rNormal.x,fiscal_anual:{exento_usado:550.12,pendientes:[{motivo:'CFDI_SAT_002_INCOMPLETO'}]}},mg.p);
 eq([sinDato.puede_aplicar,sinDato.fila.fiscal.exento_usado,sinDato.fila.fiscal.disponible],[true,550.12,2969.18],'SAT 002 incompleto: la parte desconocida vale $0; se descuenta lo verificado');
 const pendienteFiscal=UI._pruebas.calcularPersona(rNormal.w,{...rNormal.x,fiscal_anual:{exento_usado:550.12,pendientes:[{motivo:'CFDI_UUID_IMPORTES_CONTRADICTORIOS'}]}},mg.p);
 eq([pendienteFiscal.puede_revisar,pendienteFiscal.puede_aplicar,pendienteFiscal.fila.derecho.dias_computables,pendienteFiscal.fila.fiscal],[true,false,123,null],'fiscal contradictorio no elimina bruto ni posibilidad de selección');
 // Exención explicada: reingresado con aguinaldo exento consumido por un CFDI de finiquito (caso tipo Salvador).
 const salv=UI._pruebas.calcularPersona(rNormal.w,{...rNormal.x,fiscal_anual:{anio:2026,exento_usado:1772.37,pendientes:[],fuentes:[{id:'D1',uuid:'UUID-FINIQUITO',bruto:1772.37,exento:1772.37},{id:'D0',uuid:'UUID-NOMINA',bruto:0,exento:0}]}},mg.p);
 const sx=salv.fila.fiscal,sd=A.desgloseExencion(salv.fila,salv.x.fiscal_anual,salv.x.aplicaciones),sl=UI._pruebas.importesDe(salv);
 eq([sx.tope,sx.exento_usado,sx.disponible],[3519.3,1772.37,1746.93],'tope 30 UMA sin prorrateo; consumido del CFDI; disponible');
 eq([sl.exento,sl.gravado,sl.isr,sl.neto],[sx.exento,sx.gravado,sx.isr,sx.neto],'la proyección = pantalla (exento, gravado, ISR y neto)');
 const srvEx=Math.round(Math.min(sl.bruto,Math.max(0,Math.round(30*117.31*100)/100-sx.exento_usado))*100)/100;eq([srvEx,Math.round((sl.bruto-srvEx)*100)/100],[sl.exento,sl.gravado],'exención = mín(bruto, 30 UMA − consumido) en la proyección');
 const html=UI._pruebas.vistaExencion(sd,sx);ok(html.includes('UUID-FINIQUITO')&&!html.includes('UUID-NOMINA')&&html.includes('1,772.37')&&html.includes('1,746.93')&&html.includes('ni se reinicia con el reingreso'),'pantalla: consumido con referencia, sin CFDI de importe cero');
 ok(sd.isr_tarifa!=null&&Math.round((sd.isr_tarifa+sd.efecto_subsidio)*100)/100===sx.isr,'ISR atribuible = tarifa + subsidio que deja de aplicar');
 const cabe=UI._pruebas.calcularPersona(rNormal.w,{...rNormal.x,fiscal_anual:{anio:2026,exento_usado:0,pendientes:[],fuentes:[]}},mg.p),cd=A.desgloseExencion(cabe.fila,cabe.x.fiscal_anual,[]);
 ok(cd.cabe_completo&&cd.gravado===0&&cd.exento===cabe.fila.bruto_a_pagar&&UI._pruebas.vistaExencion(cd,cabe.fila.fiscal).includes('cabe completo'),'bruto dentro de la exención: todo exento y ISR atribuible cero');
 // Un 57014 divide sólo el lote afectado y conserva los confirmados.
 let falloTimeout=true;const intentos=[];
 rpc=async(fn,a)=>{if(a.p_accion==='CONTEXTO'){intentos.push(a.p_datos.trabajadores.length);if(falloTimeout&&a.p_datos.trabajadores.length===48){falloTimeout=false;return {error:{code:'57014',message:'statement timeout ficticio'}};}}return servidor(fn,a);};
 box.closeModal();iniciar();await tick(80);eq(UI._pruebas.estado().filas.length,275);ok(UI._pruebas.estado().calculado&&intentos[0]===48&&intentos[1]===24&&intentos.slice(1).reduce((a,b)=>a+b,0)===275,'timeout: un único reintento con la mitad; el resto se lee después sin duplicar personas');
 // Error no transitorio: la corrida queda explícitamente incompleta, no firmable/aplicable.
 let permitirPendiente=false;const pedidos=[];
 rpc=async(fn,a)=>{if(a.p_accion==='CONTEXTO'){pedidos.push([...a.p_datos.trabajadores]);if(!permitirPendiente&&a.p_datos.trabajadores.includes('mg-250'))return {error:{message:'RED_FICTICIA'}};}return servidor(fn,a);};
 box.closeModal();iniciar();await tick(80);let parcial=UI._pruebas.estado();
 eq([parcial.calculado,parcial.filas.length,parcial.pendientesLectura.length],[false,275,35],'las35 filas sin lectura quedan identificadas');
 ok($('agc-cuerpo').textContent.includes('Corrida incompleta'),'aviso de corrida parcial visible');
 const antesFirma=descargas.length;click(document.querySelector('#agc-pie [data-agc-acc="excel"]'));await tick();eq(descargas.length,antesFirma,'parcial nunca se exporta para firmas');
 const pedidosAntes=pedidos.length;permitirPendiente=true;click(document.querySelector('[data-agc-acc="calcular"]'));await tick(80);
 eq(pedidos.slice(pedidosAntes).map(p=>p.length),[35],'reintento conserva240 lecturas confirmadas');ok(UI._pruebas.estado().calculado,'la reanudación completa la corrida');
 // Cerrar mientras lee cancela y una respuesta tardía no invade la corrida siguiente.
 const pendientesRed=[];rpc=(fn,a)=>a.p_accion==='CONTEXTO'?new Promise(resolve=>pendientesRed.push(()=>resolve(servidor(fn,a)))):servidor(fn,a);
 box.closeModal();iniciar();await tick(8);const abandonada=UI._pruebas.estado();ok(pendientesRed.length===1,'se lanza una sola lectura a la vez');
 box.closeModal();ok(abandonada.abortLectura.signal.aborted,'salir cancela el controlador de lectura');
 rpc=servidor;iniciar();await tick(80);const vigente=UI._pruebas.estado();for(const resolver of pendientesRed)resolver();await tick(20);
 ok(UI._pruebas.estado()===vigente&&vigente.calculado&&vigente.filas.length===275,'respuestas anteriores ignoradas al reabrir');
 // Cambiar parámetros invalida la caché parcial y vuelve a leer el alcance completo.
 eq(llamadas.filter(c=>c.args.p_accion==='CONTEXTO').at(-1).args.p_datos.alcance,'CICLO_VIGENTE_V1','RPC explícita de ciclo vigente');
 console.log(`MG sintético:275 personas,6 solicitudes,concurrencia2,${Date.now()-tMG}ms incluidas pruebas de reintento; no es medición de Supabase.`);

 // Componentes en la interfaz real (DOM sintético), desde fuente a aplicación y Excel.
 box.closeModal();box.esVip=()=>true;editar=true;box.PLATINUM_FLOWS={obtenerVersiones:async()=>({cierres:[]})};
 const wc=W('dual',991,{fecha_alta:'2026-01-01'});bdd.trabajadores=[wc];box.WORKERS=[wc];ctx={dual:persona(wc)};
 // «Registrado y diferencial» (15/12/2026): causado con la base mayor (SD 500 vs sueldo real 4,000 ÷ 7), depósito íntegro por IMSS.
 const sf={estado:'DETERMINADO',fuente:'SUELDO_INTERNO',fuente_id:'dual',monto:500,divisor:7,periodicidad:'SEMANAL',huella:'FUENTE',vigente_desde:'2026-01-01',sueldo_real:4000,sueldo_imss:3500};
 let dualPayload=null;
 rpc=(fn,a)=>a.p_accion==='DIFERENCIALES'?{data:{personas:[{trabajador_id:'dual',fuente:sf,opciones:[{fuente:'SUELDO_INTERNO',fuente_id:'dual',monto:500,huella:'FUENTE'}]}]}}:servidor(fn,a);
 UI.abrir();valor('agc-centro','O');valor('agc-componentes','AMBOS');valor('agc-fecha_destino','2026-12-09');valor('agc-hasta','2026-12-31');
 click(document.querySelector('[data-agc-acc="calcular"]'));await tick(30);
 const ds=UI._pruebas.estado(),df=ds.filas[0],gi=df.fila.integro,c2=v=>Math.round(v*100)/100;
 eq([df.fila.estado,gi.origen,c2(gi.base)],['LISTA','SUELDO_REAL',571.43],'base mayor: sueldo real 4,000 ÷ 7 sobre SD 500');
 eq([gi.causado_imss,gi.causado,gi.diferencial],[7500,8571.43,1071.43],'causado IMSS, causado real y diferencial (real − IMSS)');
 eq([df.fila.fiscal.neto,c2(df.fila.bruto_a_pagar-df.fila.fiscal.isr),c2(df.fila.fiscal.exento+df.fila.fiscal.gravado)],[8571.43,8571.43,df.fila.bruto_a_pagar],'bruto NOI elevado − ISR = causado exacto');
 ok(df.fila.fiscal.isr>0&&df.fila.bruto_a_pagar>8571.43&&gi.isr_empresa===df.fila.fiscal.isr,'el ISR lo absorbe la empresa (bruto mayor al causado)');
 ok(!df.fila.componentes,'sin componentes separados: un solo depósito');
 ok(document.querySelector('[data-agc-acc="base-diferencial"]'),'fuente accesible desde la misma fila');
 ok(document.querySelector('#agc').textContent.includes('Base: sueldo real $571.43 / día ($4,000.00 ÷ 7)'),'la tabla muestra la base usada');
 click(document.querySelector('[data-agc-acc="desglose"]'));await tick();ok(document.body.textContent.includes('depósito íntegro')&&document.body.textContent.includes('Diferencial (real − IMSS, informativo)'),'desglose presenta el íntegro');box.closeModal2();
 click(document.querySelector('[data-agc-acc="analisis"]'));await tick();ok(!descargas.at(-1).wb.Sheets.COMPONENTES,'el íntegro no anexa componentes separados');
 ok(descargas.at(-1).wb.Sheets['REFERENCIA FISCAL'],'análisis conserva todas las columnas y referencias fiscales anteriores');
 const axAnalisis=descargas.at(-1).wb.Sheets['ANÁLISIS']._rows;
 eq([axAnalisis[2][13],axAnalisis[2][15],axAnalisis[2][20]],['AGUINALDO CAUSADO IMSS','DIFERENCIAL (REAL − IMSS)','A DISPERSAR POR IMSS'],'análisis con columnas del íntegro');
 eq([axAnalisis[3][13],axAnalisis[3][14],axAnalisis[3][15],axAnalisis[3][16],axAnalisis[3][19],axAnalisis[3][20]],[7500,8571.43,1071.43,df.fila.bruto_a_pagar,df.fila.fiscal.isr,8571.43],'análisis: causado IMSS + diferencial = a dispersar; bruto NOI elevado');
 const antesExportar=llamadas.filter(c=>c.args.p_accion==='APLICAR').length;
 click(document.querySelector('#agc-pie [data-agc-acc="excel"]'));await tick();
 const hx=descargas.at(-1).wb.Sheets['AGUINALDO 2026'],axPrincipal=hx._rows;
 eq([axPrincipal[2][16],axPrincipal[2][22]],['BRUTO NOI (ELEVADO)','FIRMA DE RECIBIDO'],'Excel para firmas del íntegro');eq(axPrincipal[3][20],8571.43,'firma por lo dispersado por IMSS');
 eq([hx.P4?.f,hx.Q4?.f,hx.U4?.f,hx.U5?.f],['O4-N4','R4+S4','Q4-T4','SUM(U4:U4)'],'fórmulas: diferencial = real − IMSS; bruto = exento + gravado; a dispersar = bruto − ISR; totales');
 eq(llamadas.filter(c=>c.args.p_accion==='APLICAR').length,antesExportar,'exportar no aplica ni ajusta la nómina');

 click(document.querySelector('[data-agc-paso="3"]'));await tick();
 ok(document.querySelector('#agc').textContent.includes('Registrado y diferencial · depósito íntegro.'),'la proyección explica el depósito íntegro');
 {const t=document.querySelector('#agc').textContent,k=UI._pruebas.filasProyeccion().filas[0].comparativo_isr;
  ok(t.includes('Comparativo de ISR · causado sin elevar vs bruto NOI elevado')&&t.includes('$'+vm.runInContext('money',box)(k.isr_sin))&&t.includes('$'+vm.runInContext('money',box)(k.diferencia))&&k.diferencia===c2(k.isr-k.isr_sin)&&k.diferencia>0,'pantalla: ISR sin elevar, elevado y diferencia');}
 click(document.querySelector('[data-agc-acc="proyeccion"]'));await tick(30);
 eq(descargas.at(-1).wb.SheetNames.slice(1),['COMPARATIVO ISR','REFERENCIA FISCAL'],'la proyección del íntegro incluye el comparativo de ISR');
 {const hp=descargas.at(-1).wb.Sheets[descargas.at(-1).wb.SheetNames[0]],r=hp._rows,v=r.find(x=>x[0]===991),k=r.indexOf(v)+1;
  eq(r[2].slice(6,13),['BRUTO NOI\n(ELEVADO)','BASE INTERNA\n30 UMA','EXCEDENTE\nINTERNO','ISR ESTIMADO\nINTERNO','AGUINALDO\nCAUSADO IMSS','DIFERENCIAL\n(REAL − IMSS)','A DISPERSAR\nPOR IMSS'],'proyección: a dispersar por IMSS y diferencial');
  eq([c2(v[6]-v[9]),v[10],v[11],v[12]],[8571.43,7500,1071.43,8571.43],'proyección interna: bruto elevado − ISR = causado; IMSS + diferencial = a dispersar');
  eq([hp['L'+k]?.f,hp['M'+k]?.f],['M'+k+'-K'+k,'G'+k+'-J'+k],'fórmulas de la proyección (diferencial = a dispersar − IMSS)');
  ok(r.some(x=>String(x[0]).startsWith('Cálculo interno')),'nota de la proyección interna');}
 {const pr=UI._pruebas.armarProyeccion([df],{p:ds.p,empresa:'PLATINUM',pago:{partes:2,fecha1:'2026-12-09',fecha2:'2026-12-16'},interna:false}),x=pr.filas[0];
  eq([pr.integro,pr.diferencial,x.total.dif,x.total.transferir,x.total.imss,x.total.dif_real],[true,false,0,8571.43,7500,1071.43],'proyección fiscal: sin entrega aparte; dif = 0 para el conciliador');
  eq(x.partes.map(q=>c2(q.imss+q.dif_real-q.transferir)),[0,0],'cada parte: IMSS + diferencial = a dispersar');
  eq([c2(x.partes[0].transferir+x.partes[1].transferir),c2(x.partes[0].dif_real+x.partes[1].dif_real),c2(x.partes[0].imss+x.partes[1].imss)],[8571.43,1071.43,7500],'las dos partes suman el total');}
 eq(llamadas.filter(c=>c.args.p_accion==='APLICAR').length,0,'ninguna aplicación a nómina');
 box.closeModal();box.esVip=()=>false;UI.abrir();ok(![...document.querySelectorAll('#agc-componentes option')].some(o=>o.value==='AMBOS'),'consulta sin VIP no ofrece bases internas');
 // ---------- SIROC: centro dividido en construcción y urbanización (como JARDINES) ----------
 box.closeModal();rpc=servidor;
 obras[0].sirocs=[{clave:'CONSTRUCCION',nombre:'OBRA FICTICIA CONSTRUCCION',registro:'C0000001',departamento_noi:2},{clave:'URBANIZACION',nombre:'OBRA FICTICIA URBANIZACION',registro:'C0000002',departamento_noi:1}];
 const ws1={...w1,siroc:'CONSTRUCCION'},ws2={...w2,siroc:'URBANIZACION'},ws3={...W('ws3',33),siroc:null,cuenta:'7777777777',banco:'BBVA'};
 bdd.trabajadores=[ws1,ws2,ws3];box.WORKERS=[ws1,ws2,ws3];ctx={w1:persona(ws1),w2:persona(ws2,{calendario:[{id:'c1',fecha:'2026-07-07',id_incidencia:2},{id:'c2',fecha:'2026-08-11',id_incidencia:9}]}),ws3:persona(ws3)};
 UI.abrir();valor('agc-centro','O');valor('agc-fecha_destino','2026-12-09');valor('agc-hasta','2026-12-31');
 ok($('agc-siroc')&&[...$('agc-siroc').querySelectorAll('option')].map(o=>o.value).join()===',CONSTRUCCION,URBANIZACION','paso 1: filtro SIROC con el catálogo del centro');
 click(document.querySelector('[data-agc-acc="calcular"]'));await tick(30);
 const Ss=UI._pruebas.estado();
 eq(Ss.filas.map(f=>f.w.no_trab),[1,2,33],'global: todo el centro');
 ok($('agc-cuerpo').textContent.includes('Por SIROC')&&$('agc-cuerpo').textContent.includes('OBRA FICTICIA URBANIZACION')&&$('agc-cuerpo').textContent.includes('Sin SIROC asignado'),'paso 2: totales por SIROC y aviso de quien no tiene SIROC');
 {const g=UI._pruebas.porSiroc(UI._pruebas.listasSeleccionadas());eq(g.map(x=>[x.clave,x.filas.map(f=>f.w.no_trab)]),[['CONSTRUCCION',[1]],['URBANIZACION',[2]],['',[33]]],'agrupación por SIROC');}
 click(document.querySelector('[data-agc-paso="3"]'));await tick();
 ok($('agc-sirocs')&&document.querySelectorAll('input[name="agc-siroc-proy"]').length===3,'paso 4: casillas construcción, urbanización y global');
 eq([...document.querySelectorAll('input[name="agc-siroc-proy"]')].filter(x=>x.hasAttribute('checked')).map(x=>x.value),['GLOBAL'],'por omisión sólo la global');
 click(document.querySelector('[data-agc-acc="sirocs-todas"]'));await tick();
 eq(Ss.pago.sirocs,['CONSTRUCCION','URBANIZACION','GLOBAL'],'«Las 3 juntas»');
 let antesS=descargas.length;click(document.querySelector('[data-agc-acc="proyeccion"]'));await tick(20);
 const tres=descargas.slice(antesS);eq(tres.map(d=>d.name.replace(/_PAGO_.*/,'')),['PROYECCION_INTERNA_AGUINALDO_2026_PLATINUM_CONSTRUCCION','PROYECCION_INTERNA_AGUINALDO_2026_PLATINUM_URBANIZACION','PROYECCION_INTERNA_AGUINALDO_2026_PLATINUM_GLOBAL'],'un Excel por nómina');
 {const filas=d=>{const r=d.wb.Sheets[d.wb.SheetNames[0]]._rows;return r.filter(x=>typeof x[0]==='number');};
  eq(tres.map(d=>filas(d).map(x=>x[0]).sort((a,b)=>a-b)),[[1],[2],[1,2,33]],'cada SIROC con su personal; la global con todos (incluido el sin SIROC)');
  ok(tres[1].wb.Sheets[tres[1].wb.SheetNames[0]]._rows[0][0].includes('OBRA FICTICIA URBANIZACION · SIROC C0000002'),'título con el SIROC y su registro');
  ok(filas(tres[2]).find(x=>x[0]===2)[2].includes('URBANIZACION'),'la global identifica el SIROC de cada persona');
  const neto=d=>Math.round(filas(d).reduce((s,x)=>s+x[10],0)*100)/100;eq(Math.round((neto(tres[0])+neto(tres[1])+filas(tres[2]).find(x=>x[0]===33)[10])*100)/100,neto(tres[2]),'construcción + urbanización + sin SIROC = global');}
 // Sólo urbanización: casillas reales.
 for(const c of document.querySelectorAll('input[name="agc-siroc-proy"]')){if(c.value!=='URBANIZACION'){c.checked=false;}}
 {const c=document.querySelector('input[name="agc-siroc-proy"][value="URBANIZACION"]');c.checked=true;c.dispatchEvent(new window.Event('change',{bubbles:true}));}
 eq(UI._pruebas.estado().pago.sirocs,['URBANIZACION'],'selección de una sola nómina');
 antesS=descargas.length;click(document.querySelector('[data-agc-acc="proyeccion"]'));await tick(20);eq(descargas.slice(antesS).map(d=>d.name.includes('_URBANIZACION_')),[true],'sólo urbanización');
 for(const c of document.querySelectorAll('input[name="agc-siroc-proy"]'))c.checked=false;
 {const c=document.querySelector('input[name="agc-siroc-proy"]');c.dispatchEvent(new window.Event('change',{bubbles:true}));}
 antesS=descargas.length;click(document.querySelector('[data-agc-acc="proyeccion"]'));await tick(20);
 ok(descargas.length===antesS&&toasts.at(-1).s.includes('Selecciona al menos una nómina'),'sin selección no se genera');
 // Cálculo dividido: filtro SIROC en el paso 1 → sólo construcción.
 click(document.querySelector('[data-agc-paso="0"]'));await tick();valor('agc-siroc','CONSTRUCCION');$('agc-siroc').dispatchEvent(new window.Event('change',{bubbles:true}));
 click(document.querySelector('[data-agc-acc="calcular"]'));await tick(30);
 eq(UI._pruebas.estado().filas.map(f=>f.w.no_trab),[1],'cálculo sólo de construcción');
 click(document.querySelector('[data-agc-paso="0"]'));await tick();valor('agc-siroc','NO_EXISTE');click(document.querySelector('[data-agc-acc="calcular"]'));await tick();
 ok(toasts.at(-1).s.includes('SIROC no pertenece'),'SIROC ajeno al centro rechazado');
 delete obras[0].sirocs;box.closeModal();
 console.log(`PASS aguinaldo UI: ${n} comprobaciones; filtros, ciclo vigente, fiscal anual, volumen, reintento y cancelación; SIROC (construcción/urbanización/global); regresión de ficha, finiquito y proyecciones.`);
})().catch(e=>{console.error(e);process.exit(1);});
