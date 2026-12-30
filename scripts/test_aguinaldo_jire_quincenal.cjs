// Aguinaldo en un centro JIRE sólo quincenal (como ADMINISTRATIVOS JIRE) (12/12/2026). Su calendario NOI sólo documenta
// quincenas; la ayuda del paso 1 leía el periodo como semana («Calendario semanal inválido») y la ventana quedaba en blanco.
// Ahora: parámetros visibles (calendario cargado, cargando o sin periodo), destino por la periodicidad de cada persona y
// cálculo completo con y sin diferencial, también con «todos los centros» junto a un centro JIRE semanal.
// Código real de la plataforma, DOM sintético (linkedom) y datos ficticios. Sin red ni escrituras.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),{parseHTML}=require('linkedom');
const {window,document}=parseHTML('<html><body><div id="modals"></div></body></html>');
Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._valor??this.querySelector('option[selected]')?.getAttribute('value')??this.querySelector('option')?.getAttribute('value')??'';},set(v){this._valor=v;}});
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{const j=x=>x===undefined?x:JSON.parse(JSON.stringify(x));assert.deepStrictEqual(j(a),j(b),m);n++;};
const tick=async(k=6)=>{for(let i=0;i<k;i++)await new Promise(r=>setImmediate(r));};

const code=[],mods=JSON.parse(fs.readFileSync('frontend/modulos.json','utf8')).modules;
for(const p of mods){
 const s=fs.readFileSync(p,'utf8');
 for(const node of acorn.parse(s,{ecmaVersion:'latest'}).body)if(node.type==='FunctionDeclaration'||node.type==='VariableDeclaration'&&node.declarations.every(x=>x.init&&['ERRORES_CLAROS','ESTADOS_CLAROS','ISR_M','F_SEM','PERIODOS','ISR_TABLA','MOTOR_NOMINA_VERSION','SEMANA1'].includes(x.id.name)))code.push(s.slice(node.start,node.end));
}
// Centro sólo quincenal y centro semanal de la misma razón social con calendario NOI (estricto).
const obras=[{id:'J',nombre:'ADMINISTRATIVOS FICTICIOS',fecha_inicio:'2025-01-01',empresa_codigo:'JIRE',activa:true},{id:'B',nombre:'OBRA FICTICIA SEMANAL',fecha_inicio:'2025-01-06',empresa_codigo:'JIRE',activa:true}];
const W=(id,no,o)=>({id,obra_id:'J',no_trab:no,nombres:'PERSONA '+no,primer_apellido:'FICTICIA',curp:'CURP'+no,estatus:'ACTIVO',periodo_pago:'QUINCENAL',sd:900,sdi:950,registro_patronal:'R0000000001',fecha_alta:'2024-02-01',fecha_baja:null,fecha_reingreso:null,contratista:'JIRE',eliminado:false,cuenta:'12345678'+no,banco:'BBVA',...o});
const q1=W('q1',1),q2=W('q2',2,{sd:650}),q3=W('q3',3,{fecha_alta:'2026-06-16'}),s1=W('s1',4,{obra_id:'B',periodo_pago:'SEMANAL',sd:400,sdi:420});
const bdd={trabajadores:[q1,q2,q3,s1]};
const quincenas=[['2026-11-01','2026-11-15',22],['2026-11-16','2026-11-30',23],['2026-12-01','2026-12-15',24],['2026-12-16','2026-12-31',25]].map(([desde,hasta,noi])=>({periodo_id:'J'+noi,anio:2026,periodicidad:'QUINCENAL',clase:'ORDINARIO',numero_noi:noi,desde,hasta,semana:noi,claves_compatibles:[]}));
const semanas=[['2026-11-30','2026-12-06',49],['2026-12-07','2026-12-13',50],['2026-12-14','2026-12-20',51]].map(([desde,hasta,noi])=>({periodo_id:'B'+noi,anio:2026,periodicidad:'SEMANAL',clase:'ORDINARIO',numero_noi:noi,desde,hasta,semana:noi,claves_compatibles:[]}));
const llamadas=[];let retenerCalendario=null;
const sb={from(tabla){const cond=[];const q={select(){return q;},eq(k,v){cond.push(r=>r[k]===v);return q;},in(k,vs){cond.push(r=>vs.includes(r[k]));return q;},order(){return q;},
  range(a,b){return Promise.resolve({data:(bdd[tabla]||[]).filter(r=>cond.every(f=>f(r))).slice(a,b+1),error:null});}};return q;},
 rpc:async(fn,args)=>{llamadas.push({fn,accion:args.p_accion});return servidor(fn,args);}};
const fuente={estado:'DETERMINADO',fuente:'SUELDO_INTERNO',monto:3042,divisor:15.21,periodicidad:'QUINCENAL',huella:'F',vigente_desde:'2026-01-01',sueldo_real:16731,sueldo_imss:13689};
async function servidor(fn,a){
 const d=a.p_datos||{};
 if(fn==='control_periodos_nomina'&&a.p_accion==='LISTAR'){if(retenerCalendario)await retenerCalendario;return {data:{obra_id:d.obra_id,empresa_codigo:'JIRE',estricto:true,periodos:d.obra_id==='J'?quincenas:semanas},error:null};}
 if(fn==='control_aguinaldo'&&a.p_accion==='CONTEXTO')return {data:{ejercicio:d.ejercicio,contrato_version:'AG_CICLO_V1',salud:true,coberturas:[],personas:d.trabajadores.map(id=>bdd.trabajadores.find(w=>w.id===id)).map(w=>({trabajador_id:w.id,obra_id:w.obra_id,empresa_codigo:'JIRE',identidad:w.curp,huella_fuentes:'H-'+w.id,movimientos:[],calendario:[],faltas_semana:[],historicas:[],aplicaciones:[],papeles:[],finiquitos:[],
  contrato_version:'AG_CICLO_V1',ciclo:{inicio:w.fecha_alta,activo:true},fiscal_anual:{exento_usado:0,pendientes:[]},evidencias_ciclo:[]}))},error:null};
 if(fn==='control_aguinaldo'&&a.p_accion==='DIFERENCIALES')return {data:{personas:d.trabajadores.map(id=>id==='q2'
  ?{trabajador_id:id,fuente:{estado:'NO_DETERMINADO',motivo:'Diferencial no determinado: falta control salarial interno completo'},opciones:[]}
  :{trabajador_id:id,fuente:id==='s1'?{...fuente,monto:700,divisor:7,periodicidad:'SEMANAL',sueldo_real:3500,sueldo_imss:2800}:fuente,opciones:[{fuente:'SUELDO_INTERNO',fuente_id:id,monto:3042,huella:'F'}]})},error:null};
 throw Error('RPC no esperada '+fn+' '+a.p_accion);
}
const perfil={dias_fiscales:15.21,divisor_isr:30.4,factor_falta:1,criterio_limite_inferior:'TARIFA_SAT'};
const box={ES_VIP:true,APP_USER:{rol:'ADMIN'},window:null,document,console,AbortController,Date,Math,JSON,Number,String,Array,Object,Set,Map,Promise,Error,RegExp,Symbol,Intl,setImmediate,
 OBRA:obras[0],OBRAS:obras,WORKERS:bdd.trabajadores,EMPRESA_ACTIVA:'JIRE',EMPRESAS:{PLATINUM:{nombre:'PLATINUM',corto:'PLATINUM'},JIRE:{nombre:'JIRE',corto:'JIRE'}},
 CFGEMP:{fiscal:{anio:2026,sm:315.04,uma:117.31,umi:100.81},motores_nomina:{QUINCENAL:{por_obra:{J:perfil},por_registro:{}}}},CUADS:[],CONTRATISTAS:[],DESC:[],DIFS:[],FINTRANS:[],USER:{id:'u',email:'u@x.invalid'},sb,
 ST:Object.fromEntries(['title','sub','head','cell','cellC','money','fin','finMoney','total','totalMoney','sect'].map(k=>[k,{}])),
 confirm:()=>true,scrollTo:()=>{},
 XLSX:{utils:{encode_col:i=>{let s='';for(i++;i;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s;},encode_range:()=>'A1',book_new:()=>({SheetNames:[],Sheets:{}}),book_append_sheet:(wb,ws,name)=>{wb.SheetNames.push(name);wb.Sheets[name]=ws;}}}};
box.window=box;box.globalThis=box;vm.createContext(box);
vm.runInContext(`const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fullName=w=>[w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' ').trim();
const money=v=>v==null||v===''?'':Number(v).toLocaleString('es-MX',{minimumFractionDigits:2,maximumFractionDigits:2});
const fmtD=v=>{if(!v)return'';const[y,m,d]=String(v).slice(0,10).split('-');return d+'/'+m+'/'+y;};
const today=()=>'2026-12-12';
`+code.join('\n'),box);
for(const m of ['98-periodos-noi','72-aguinaldo-nucleo','74-aguinaldo-corrida','75-faltas-historicas','77-aguinaldo-evidencias'])vm.runInContext(fs.readFileSync('frontend/modulos/'+m+'.js','utf8'),box);
const descargas=[];
Object.assign(box,{fechaMexico:require('./soporte_semana_operativa.cjs').fechaMexico,toast:(s,t)=>{(box.avisos=box.avisos||[]).push({s,t});},puedeEditarTrabajador:()=>false,razonSocialEmpresa:()=>'RAZÓN FICTICIA',dl:async(wb,name)=>{descargas.push({wb,name});},esVip:()=>true,
 buildSheet:(rows,styles,widths,merges)=>{const ws={_rows:rows};rows.forEach((row,r)=>row.forEach((v,c)=>ws[box.XLSX.utils.encode_col(c)+(r+1)]={t:typeof v==='number'?'n':'s',v}));return ws;}});
const UI=box.PLATINUM_AGUINALDO_UI,P=box.PLATINUM_PERIODOS,$=id=>document.getElementById(id);
const click=el=>{assert(el,'elemento inexistente');el.dispatchEvent(new window.Event('click',{bubbles:true}));};
const valor=(id,v)=>{const el=$(id);assert(el,id);el.value=v;el.setAttribute?.('value',v);};
const cuerpo=()=>$('agc-cuerpo')?.innerHTML||'';

(async()=>{
 /* ---------- 1) Parámetros con el calendario NOI quincenal ya cargado ---------- */
 await P.cargar('J');
 UI.abrir();
 ok($('agc-ejercicio')&&$('agc-componentes')&&document.querySelector('[data-agc-acc="calcular"]'),'la ventana muestra los parámetros (antes quedaba en blanco)');
 const ref=$('agc-ref-centro').textContent;
 ok(ref.includes('quincenal 01/12/2026–15/12/2026')&&!ref.includes('semanal'),'referencia: sólo la quincena NOI documentada del centro');
 valor('agc-fecha_destino','2026-12-20');$('agc-fecha_destino').dispatchEvent(new window.Event('change',{bubbles:true}));
 ok($('agc-ref-centro').textContent.includes('16/12/2026–31/12/2026'),'cambiar la fecha actualiza la referencia');
 valor('agc-fecha_destino','2027-03-01');$('agc-fecha_destino').dispatchEvent(new window.Event('change',{bubbles:true}));
 ok(/sin periodo NOI documentado/.test($('agc-ref-centro').textContent)&&$('agc-ejercicio'),'fecha sin periodo documentado: aviso, sin dejar la ventana en blanco');
 box.closeModal();

 /* ---------- 2) Calendario aún cargando al abrir ---------- */
 P.invalidar();let soltar;retenerCalendario=new Promise(r=>{soltar=r;});
 UI.abrir();
 ok($('agc-ejercicio')&&/cargando su calendario NOI/.test($('agc-ref-centro').textContent),'calendario cargando: parámetros visibles y aviso de carga');
 soltar();retenerCalendario=null;await tick(10);
 ok($('agc-ref-centro').textContent.includes('quincenal 01/12/2026–15/12/2026'),'al terminar la carga la referencia se completa sola');

 /* ---------- 3) Cálculo del centro quincenal: con y sin diferencial ---------- */
 valor('agc-componentes','AMBOS');valor('agc-hasta','2026-12-12');valor('agc-fecha_destino','2026-12-12');
 click(document.querySelector('[data-agc-acc="calcular"]'));await tick(40);
 let S=UI._pruebas.estado();
 ok(S.calculado,'cálculo completo: '+(box.avisos||[]).map(a=>a.s).join(' | '));
 eq(S.filas.map(f=>[f.w.id,f.fila.estado,f.puede_aplicar]),[['q1','LISTA',true],['q2','LISTA',true],['q3','LISTA',true]],'los 3 quincenales listos para pagar');
 eq(S.filas.map(f=>[f.dest.periodicidad,f.dest.desde,f.dest.hasta,f.dest.semana]),Array(3).fill(['QUINCENAL','2026-12-01','2026-12-15',24]),'destino: la quincena NOI documentada del centro');
 const [f1,f2,f3]=S.filas;
 eq([f1.fila.integro.origen,Math.round(f1.fila.integro.base*100)/100,f1.fila.integro.divisor],['SUELDO_REAL',1100,15.21],'con diferencial: base sueldo real quincenal 16,731 ÷ 15.21');
 ok(f1.fila.integro.diferencial>0&&Math.abs(f1.fila.integro.causado_imss+f1.fila.integro.diferencial-f1.fila.fiscal.neto)<0.005,'causado IMSS + diferencial = depósito íntegro');
 eq([f2.fila.sin_diferencial,f2.fila.componentes,f2.fila.integro.origen,f2.fila.integro.diferencial],[true,undefined,'REGISTRADO',0],'sin diferencial: su SD IMSS, íntegro');
 ok(f3.fila.derecho.dias_computables<365&&f3.fila.integro.causado_imss<f3.fila.integro.causado,'ingreso en el año: mismos días para IMSS y real');
 ok(S.filas.every(f=>f.fila.fiscal&&f.fila.fiscal.isr>=0&&Math.abs(f.fila.bruto_a_pagar-f.fila.fiscal.exento-f.fila.fiscal.gravado)<0.005&&Math.abs(f.fila.bruto_a_pagar-f.fila.fiscal.isr-f.fila.fiscal.neto)<0.005),'ISR quincenal art. 96 calculado para todos (bruto = exento + gravado; neto = bruto − ISR)');
 ok(S.sel.size===3,'las 3 personas quedan seleccionadas');

 /* ---------- 4) Excel para firmas por columnas: los 3, totales completos ---------- */
 click(document.querySelector('#agc-pie [data-agc-acc="excel"]'));await tick();
 const rows=descargas.at(-1).wb.Sheets[descargas.at(-1).wb.SheetNames[0]]._rows,personas=rows.slice(3,6);
 eq(personas.map(r=>r[0]),[1,2,3],'Excel: las 3 personas');
 eq([typeof personas[0][15],personas[1][15],personas[1][11],typeof personas[1][20]],['number',0,'Sin diferencial registrado','number'],'con diferencial: diferencial (real − IMSS); sin diferencial: 0 y su total');
 ok(personas[0][15]>0&&typeof rows[6][20]==='number'&&Math.abs(rows[6][20]-personas.reduce((s,r)=>s+r[20],0))<0.01,'total a dispersar con todos');

 /* ---------- 5) Todos los centros de la razón social (quincenal + semanal) ---------- */
 box.closeModal();UI.abrir();valor('agc-centro','');valor('agc-componentes','AMBOS');valor('agc-hasta','2026-12-12');valor('agc-fecha_destino','2026-12-12');
 click(document.querySelector('[data-agc-acc="calcular"]'));await tick(40);S=UI._pruebas.estado();
 eq(S.filas.map(f=>[f.w.id,f.fila.estado,f.dest.periodicidad,f.dest.desde,f.dest.hasta]),[['q1','LISTA','QUINCENAL','2026-12-01','2026-12-15'],['q2','LISTA','QUINCENAL','2026-12-01','2026-12-15'],['q3','LISTA','QUINCENAL','2026-12-01','2026-12-15'],['s1','LISTA','SEMANAL','2026-12-07','2026-12-13']],'cada persona con el periodo NOI de su periodicidad y su centro');
 ok(llamadas.filter(c=>c.fn==='control_periodos_nomina').length>=2,'carga el calendario de cada centro antes de calcular');

 /* ---------- 6) Un fallo al dibujar no deja la ventana en blanco ---------- */
 box.closeModal();const original=box.OBRAS;box.OBRAS=null;UI.abrir();box.OBRAS=original;
 ok(/No se pudo mostrar «Parámetros»/.test(cuerpo()),'error visible en lugar de ventana en blanco');
 box.closeModal();

 console.log(`PASS aguinaldo JIRE quincenal: ${n} comprobaciones (parámetros visibles con calendario NOI quincenal, cargando o sin periodo; destino por periodicidad; con y sin diferencial; Excel completo; todos los centros; error visible).`);
})().catch(e=>{console.error(e);process.exit(1);});
