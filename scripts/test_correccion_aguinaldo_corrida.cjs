// Corrida de aguinaldo (72/74): nadie listo queda fuera sin aviso, un solo importe en pantalla, archivo de pago y
// conciliación, y no se vuelve a pagar lo ya pagado. Código real en DOM sintético, datos ficticios.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),XLSX=require('xlsx-js-style'),{parseHTML}=require('linkedom');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;},eq=(a,b,m)=>{const j=x=>x===undefined?x:JSON.parse(JSON.stringify(x));assert.deepStrictEqual(j(a),j(b),m);n++;};
const tick=async(k=20)=>{for(let i=0;i<k;i++)await new Promise(r=>setTimeout(r,2));};
const {window,document}=parseHTML('<html><body><div id="modals"></div></body></html>');
Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._valor??this.querySelector('option[selected]')?.getAttribute('value')??this.querySelector('option')?.getAttribute('value')??'';},set(v){this._valor=v;}});
const code=[];
for(const p of JSON.parse(fs.readFileSync('frontend/modulos.json','utf8')).modules){const s=fs.readFileSync(p,'utf8');for(const node of acorn.parse(s,{ecmaVersion:'latest'}).body)if(node.type==='FunctionDeclaration'||node.type==='VariableDeclaration'&&node.declarations.every(x=>x.init&&['ISR_M','F_SEM','PERIODOS','ISR_TABLA','MOTOR_NOMINA_VERSION','SEMANA1','ERRORES_CLAROS'].includes(x.id.name)))code.push(s.slice(node.start,node.end));}
const OBRA={id:'O',nombre:'CENTRO FICTICIO',fecha_inicio:'2026-03-30',empresa_codigo:'PLATINUM',activa:true};
const W=(id,no,o)=>({id,obra_id:'O',no_trab:no,nombres:'PERSONA '+no,primer_apellido:'FICTICIA',curp:'CURP'+no,estatus:'ACTIVO',periodo_pago:'SEMANAL',sd:500,sdi:524.65,sal_semanal:3000,fecha_alta:'2026-06-03',fecha_baja:null,fecha_reingreso:null,eliminado:false,...o});
const w1=W('w1',1,{cuenta:'1234567890',clabe:'012180012345678901',banco:'BBVA'}),w2=W('w2',2,{cuenta:'0987654321',banco:'BBVA',forma_pago:'CHEQUE'});
// Quincenal cuyo aguinaldo no pasa de la parte exenta: no necesita el cálculo de ISR para poder pagarse.
const w3=W('w3',3,{periodo_pago:'QUINCENAL',fecha_alta:'2026-10-05'}),w4=W('w4',4,{periodo_pago:'QUINCENAL',sd:2000});
const TODOS=[w1,w2,w3,w4],toasts=[],descargas=[],dialogos=[],rpcs=[];let hoy='2026-12-08',responder=()=>true,conflictos=[],expediente=null,falla=null;
const persona=w=>({trabajador_id:w.id,obra_id:'O',empresa_codigo:'PLATINUM',identidad:w.curp,huella_fuentes:'H-'+w.id,movimientos:[],calendario:[],faltas_semana:[],historicas:[],aplicaciones:[],papeles:[],finiquitos:[]});
const sb={from(){const cond=[];const q={select(){return q;},eq(k,v){cond.push(r=>r[k]===v);return q;},in(k,vs){cond.push(r=>vs.includes(r[k]));return q;},order(){return q;},range(a,b){return Promise.resolve({data:TODOS.filter(r=>cond.every(f=>f(r))).slice(a,b+1),error:null});}};return q;},
 rpc:async(fn,a)=>{rpcs.push(fn+'/'+(a.p_accion||''));const d=a.p_datos||{};if(falla&&fn===falla)return {data:null,error:{message:'sin conexión'}};
  if(fn==='control_aguinaldo'&&a.p_accion==='CONTEXTO')return {data:{ejercicio:d.ejercicio,contrato_version:'AG_CICLO_V1',salud:true,coberturas:[{obra_id:'O',inicio_centro:'2026-03-30',primera_captura_calendario:'2026-04-02',primera_semana_descuentos:1}],
   personas:d.trabajadores.map(id=>TODOS.find(w=>w.id===id)).map(w=>({...persona(w),contrato_version:'AG_CICLO_V1',ciclo:{inicio:w.fecha_reingreso||w.fecha_alta,activo:true},fiscal_anual:{exento_usado:0,pendientes:[]},evidencias_ciclo:[]}))},error:null};
  if(fn==='control_conciliador_aguinaldo_conflictos')return {data:{conflictos},error:null};
  if(fn==='control_conciliador_aguinaldo'&&a.p_accion==='ABRIR')return {data:expediente,error:null};
  return {data:null,error:{message:'RPC no simulada '+fn+' '+(a.p_accion||'')}};}};
const box={fechaMexico:require('./soporte_semana_operativa.cjs').fechaMexico,window:null,document,console,AbortController,Date,Math,JSON,Number,String,Array,Object,Set,Map,Promise,Error,RegExp,Symbol,Intl,setImmediate,setTimeout,clearTimeout,TextDecoder,Uint8Array,ES_VIP:false,ES_ADMIN:false,APP_USER:{rol:'OPERADOR'},
 OBRA,OBRAS:[OBRA],WORKERS:TODOS,EMPRESA_ACTIVA:'PLATINUM',EMPRESAS:{PLATINUM:{nombre:'PLATINUM',corto:'PLATINUM'}},CFGEMP:{fiscal:{anio:2026,sm:315.04,uma:117.31,umi:100.81}},CUADS:[],CONTRATISTAS:[],DESC:[],DIFS:[],FINTRANS:[],USER:{id:'u',email:'u@x'},sb,XLSX,crypto:require('node:crypto').webcrypto,
 ST:new Proxy({},{get:()=>({})}),confirm:m=>{dialogos.push(m);return responder(m);},prompt:()=>'Motivo',scrollTo:()=>{}};
box.window=box;box.globalThis=box;vm.createContext(box);
vm.runInContext(`const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fullName=w=>[w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' ').trim();
const money=v=>v==null||v===''?'':Number(v).toLocaleString('es-MX',{minimumFractionDigits:2,maximumFractionDigits:2});
const fmtD=v=>v?String(v).slice(0,10).split('-').reverse().join('/'):'';
`+code.join('\n'),box);
box.today=()=>hoy;
for(const m of ['58-conciliador-core','44-respaldo-recibos','72-aguinaldo-nucleo','74-aguinaldo-corrida','75-faltas-historicas','77-aguinaldo-evidencias','88-conciliador-aguinaldo'])vm.runInContext(fs.readFileSync('frontend/modulos/'+m+'.js','utf8'),box);
Object.assign(box,{toast:(s,t)=>toasts.push({s,t}),puedeEditarTrabajador:()=>true,razonSocialEmpresa:()=>'RAZÓN FICTICIA',dl:async(wb,nombre)=>descargas.push({wb,nombre})});
const UI=box.PLATINUM_AGUINALDO_UI,P=UI._pruebas,CA=box.PLATINUM_CONCILIADOR_AGUINALDO._pruebas,$=id=>document.getElementById(id),q=s=>document.querySelector(s);
const click=el=>{assert(el,'elemento inexistente');el.dispatchEvent(new window.Event('click',{bubbles:true}));},acc=(a,x='')=>click(q(`[data-agc-acc="${a}"]${x}`)),paso=i=>click(q(`[data-agc-paso="${i}"]`));
const marca=(id,v)=>{const c=q(`[data-agc-sel="${id}"]`);assert(c,'casilla de '+id);c.checked=v;c.dispatchEvent(new window.Event('change',{bubbles:true}));};
const celdas=wb=>wb.SheetNames.flatMap(s=>XLSX.utils.sheet_to_json(wb.Sheets[s],{header:1,defval:''})),r2=v=>Math.round(v*100)/100;

(async()=>{
 // 1) Toda persona lista queda seleccionada; sin parte gravada el ISR es cero y no bloquea.
 UI.abrir();acc('calcular');await tick();const S=P.estado(),de=id=>S.filas.find(f=>f.w.id===id);
 eq(S.filas.map(f=>f.w.id),['w1','w2','w3','w4'],'cuatro personas en la corrida');
 eq([de('w3').fila.fiscal.gravado,de('w3').fila.fiscal.isr,de('w3').puede_aplicar],[0,0,true],'quincenal sin parte gravada: ISR cero, lista para pagar');
 ok(!de('w4').puede_aplicar,'quincenal con parte gravada sin base de ISR: sigue pendiente, no se inventa el impuesto');
 eq([...S.sel].sort(),['w1','w2','w3'],'las tres listas quedan seleccionadas');
 ok($('agc-cuerpo').textContent.includes('con un pendiente por resolver'),'la persona pendiente se anuncia por nombre');
 // 2) Quitar a alguien se avisa y se confirma antes de generar el pago; incluirla es un solo botón.
 marca('w2',false);eq([[...S.sel].sort(),P.listasFuera().map(f=>f.w.id)],[['w1','w3'],['w2']],'quitar a una persona lista');
 paso(3);await tick();ok($('agc-cuerpo').textContent.includes('lista para pagar sin incluir'),'el paso de pago dice quién falta');
 responder=()=>false;acc('pago');await tick();
 ok(dialogos.at(-1)?.includes('PERSONA 2')&&!descargas.length,'pregunta por nombre y, sin confirmar, no genera el archivo');responder=()=>true;
 acc('incluir-listas');await tick();eq([...S.sel].sort(),['w1','w2','w3'],'se incluyen con un botón');
 // 3) El mismo importe en pantalla, archivo de pago y conciliación.
 acc('pago');await tick();const a=descargas.at(-1);
 ok(/^ARCHIVO_DE_PAGO_AGUINALDO_2026_PLATINUM_/.test(a.nombre),'archivo de pago con importes fiscales');
 const pr=P.armarProyeccion(S.filas.filter(f=>S.sel.has(f.w.id)),{p:S.p,empresa:'PLATINUM',pago:S.pago}),fotos=CA.fotografias(pr)[0].snapshot,total=r2(fotos.items.reduce((t,i)=>t+i.transferir,0)),filasA=celdas(a.wb);
 for(const i of fotos.items){const f=filasA.find(r=>r[0]===i.numero&&r.includes(i.nombre));ok(f&&f.includes(i.transferir),`#${i.numero}: el archivo de pago lleva los $${i.transferir} de la conciliación`);}
 ok(filasA.some(r=>/^TOTAL/.test(String(r[0]))&&r.includes(total)),'y el mismo total');
 ok($('agc-cuerpo').textContent.includes(total.toLocaleString('es-MX',{minimumFractionDigits:2})),'que es el de la pantalla');
 // 4) Con pagos ya registrados el archivo de aguinaldo completo no se descarga; se ofrece la segunda parte.
 conflictos=[{id:'e1',obra_id:'O',obra_pedida:'O',centro:'CENTRO FICTICIO',folio:3,estado:'ABIERTO',pagos:1,timbrados:0,cheques:0}];expediente={resumen:{personas:[{trabajador_id:'w1',pagado:1500},{trabajador_id:'w2',pagado:0}]}};
 const antes=descargas.length;acc('pago');await tick();
 ok(descargas.length===antes&&/Ya se pagaron \$1,500\.00 a 1 persona en el folio 3/.test(toasts.at(-1).s),'no genera un segundo pago completo');
 ok(q('[data-agc-acc="conciliacion"]')&&$('agc-cuerpo').textContent.includes('segunda parte'),'ofrece registrar la segunda parte');
 acc('quitar-pagados');await tick();eq([...S.sel].sort(),['w2','w3'],'o dejar sólo a quienes no han cobrado');
 // 5) Si no se puede comprobar, se dice y se pregunta: no se da por hecho que no hay pagos.
 falla='control_conciliador_aguinaldo_conflictos';responder=m=>!/No se pudo comprobar/.test(m);acc('pago');await tick();
 ok(/No se pudo comprobar/.test(dialogos.at(-1))&&descargas.length===antes,'sin respuesta del servidor pregunta antes de descargar');falla=null;responder=()=>true;
 // 6) El art. 87 obliga a pagar antes del día veinte.
 const f1=$('agc-pago1');for(const [f,x] of [['2026-12-19',false],['2026-12-21',true]]){const e=$('agc-pago1')||f1;e.value=f;e.dispatchEvent(new window.Event('change',{bubbles:true}));await tick(5);eq($('agc-cuerpo').textContent.includes('Pago fuera de plazo'),x,'plazo legal '+f);}
 // 7) Fechas propuestas: viernes o día hábil anterior, sin pasar del 19 de diciembre mientras se pueda.
 eq(['2026-12-08','2026-12-17','2026-12-21','2026-12-28'].map(P.fechaPagoSugerida),['2026-12-11','2026-12-18','2026-12-24','2026-12-31'],'fecha de pago propuesta');
 eq(['2026-12-04','2026-12-11','2026-12-18','2026-12-24'].map(P.segundaFecha),['2026-12-11','2026-12-18','2026-12-24','2026-12-31'],'segunda parte: una semana después, en día hábil');
 console.log(`PASS corrida de aguinaldo: ${n} comprobaciones; selección de personas listas, avisos por nombre, ISR sin parte gravada, importe único y pagos previos.`);
})().catch(e=>{console.error(e);process.exit(1);});
