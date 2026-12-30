// «Faltan comprobantes bancarios» (103-faltan-comprobantes-bancarios.js): por semana, quién cobra por transferencia y aún
// no tiene su comprobante bancario importado/leído. Código real del módulo, DOM sintético (linkedom) y datos ficticios.
// Sin red ni escrituras.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{parseHTML}=require('linkedom');
const fuente=fs.readFileSync('frontend/modulos/103-faltan-comprobantes-bancarios.js','utf8');
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)),m);n++;};

const OBRA={id:'OBRA-1',nombre:'CENTRO DE PRUEBA'};
const w=(id,no,ap,nom,datos={})=>({id,no_trab:no,primer_apellido:ap,segundo_apellido:'',nombres:nom,estatus:'ACTIVO',contratista:'CONTRATISTA A',cuenta:'00001111'+no,...datos});
const A=w('a',1,'ALFA','ANA'),B=w('b',2,'BETA','BRUNO'),C=w('c',3,'GAMA','CARLA'),D=w('d',4,'DELTA','DIEGO'),E=w('e',5,'EPSILON','ELENA'),F=w('f',6,'ZETA','FABIAN',{cuenta:''}),G=w('g',7,'ETA','GLORIA');
const esperados=[{w:A,metodo:'TRANSFERENCIA'},{w:B,metodo:'TRANSFERENCIA'},{w:C,metodo:'TRANSFERENCIA'},{w:D,metodo:'TRANSFERENCIA'},{w:E,metodo:'TRANSFERENCIA'},
 {w:E,metodo:'TRANSFERENCIA',tipo:'AGUINALDO'},{w:F,metodo:'CHEQUE'},{w:G,metodo:'TRANSFERENCIA'}];
const rango=['2026-12-05','2026-12-11'];
const rec=(trabajador_id,extra={})=>({titular:'TITULAR FICTICIO',mask:'9999',importe:1500,fecha:'2026-12-11',estado:'EXITOSO',trabajador_id,...extra});
const originales=[
 // Original de la semana: cuenta completo.
 {id:'o1',nombre:'S37 NOMINA.pdf',estado:'LEIDO',padre_id:null,contexto:{anio:2026,semana:37,periodicidad:'SEMANAL'},records:[rec('b'),rec('c',{estado:'RECHAZADO'}),rec(null,{titular:'BENEFICIARIO SIN FICHA',mask:'4321',importe:2100}),rec(null,{estado:'RECHAZADO'})]},
 // «Varios periodos» (sin semana): sólo operaciones con fecha dentro del periodo.
 {id:'o2',nombre:'TODOS.pdf',estado:'LEIDO',padre_id:null,contexto:{anio:2026,periodicidad:'SEMANAL'},records:[rec('d',{fecha:'2026-12-08'}),rec('g',{fecha:'2026-11-20'})]},
 // Otra semana, fragmento, original con error y periodicidad quincenal sin semana: no cuentan.
 {id:'o3',nombre:'S36 NOMINA.pdf',estado:'LEIDO',padre_id:null,contexto:{anio:2026,semana:36},records:[rec('g')]},
 {id:'o4',nombre:'S37 parte 2.pdf',estado:'LEIDO',padre_id:'o1',contexto:{anio:2026,semana:37},records:[rec('g')]},
 {id:'o5',nombre:'ERROR.pdf',estado:'ERROR',padre_id:null,contexto:{anio:2026,semana:37},records:[rec('g')]},
 {id:'o6',nombre:'QUINCENA.pdf',estado:'LEIDO',padre_id:null,contexto:{anio:2026,periodicidad:'QUINCENAL'},records:[rec('g',{fecha:'2026-12-10'})]},
 {id:'o7',nombre:'S37 2025.pdf',estado:'LEIDO',padre_id:null,contexto:{anio:2025,semana:37},records:[rec('g')]}];
const pagos=[{id:'p1',trabajador_id:'a',semana:'S37',estado:'EXITOSO',medio:'TRANSFERENCIA'},
 {id:'p2',trabajador_id:'b',semana:'S36',estado:'EXITOSO',medio:'TRANSFERENCIA'},
 {id:'p3',trabajador_id:'g',semana:'S37',estado:'EXITOSO',medio:'CHEQUE'}];

function contexto({originalesLeidos=originales,error=null}={}){
 const {document}=parseHTML('<!doctype html><html><body><div id="modals"></div></body></html>');
 const ctx={console,Date,Math,Number,String,Array,Object,Set,Map,JSON,Promise,Error,RegExp,parseInt,document};
 ctx.globalThis=ctx;ctx.window=ctx;ctx.OBRA=OBRA;ctx.PAGOS=pagos;ctx.avisos=[];ctx.consultas=[];ctx.importar=[];ctx.descargas=[];
 ctx.$=id=>document.getElementById(id);ctx.esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 ctx.fullName=x=>[x.primer_apellido,x.segundo_apellido,x.nombres].filter(Boolean).join(' ');ctx.money=x=>Number(x).toFixed(2);ctx.today=()=>'2026-12-11';
 ctx.toast=(m,c)=>ctx.avisos.push([m,c]);
 ctx.modal=html=>{document.getElementById('modals').innerHTML=`<div class="overlay"><div class="modal lg">${html}</div></div>`;};
 ctx.closeModal=()=>{document.getElementById('modals').innerHTML='';};
 ctx.concSemanaDefault=()=>37;ctx.semRange=()=>rango;ctx.ctrlEsperadosPagoSemana=sem=>{ctx.semanaPedida=sem;return esperados;};
 ctx.aguinaldoLeerLineas=async()=>[];ctx.jornadaLeerEventos=async()=>[];ctx.aguinaldoEnPeriodo=ctx.jornadaEnPeriodo=(x,w,s)=>x.trabajador_id===w.id&&x.semana===s;
 ctx.PLATINUM_CIERRES={asegurarSemana:async sem=>{ctx.asegurada=sem;}};
 ctx.openImportPago=o=>ctx.importar.push(o);
 const q={filtros:[],select(c){this.cols=c;return this;},eq(k,v){this.filtros.push(['eq',k,v]);return this;},is(k,v){this.filtros.push(['is',k,v]);return this;},gte(k,v){this.filtros.push(['gte',k,v]);return this;}};
 ctx.sb={from(t){ctx.consultas.push(t);q.tabla=t;q.filtros=[];return q;}};
 ctx.fetchAllRows=async(fn,orden,_x,op)=>{const r=fn();ctx.lectura={tabla:r.tabla,cols:r.cols,filtros:r.filtros,orden,op};return error?{data:null,error:{message:error}}:{data:originalesLeidos,error:null};};
 ctx.ST={title:'T',head:'H',cellC:'cc',cell:'c'};ctx.buildSheet=(rows)=>{ctx.hoja=rows;return {};};
 ctx.XLSX={utils:{encode_range:()=>'A2:G9',book_new:()=>({}),book_append_sheet:(wb,ws,nom)=>{ctx.nombreHoja=nom;}}};ctx.dl=(wb,nom)=>ctx.descargas.push(nom);
 vm.createContext(ctx);vm.runInContext(fuente,ctx);return ctx;
}

(async()=>{
 /* ---------- Núcleo ---------- */
 const api=contexto().PLATINUM_FALTAN_COMPROBANTES;
 const ops=api.operacionesDeSemana(originales,37,2026,rango);
 eq(ops.map(o=>o.archivo_id+':'+o.fila),['o1:1','o1:2','o1:3','o1:4','o2:1'],'semana completa + «Varios periodos» dentro del periodo; sin fragmentos, errores, otra semana, otro año ni quincena');
 eq(api.operacionesDeSemana(originales,37,2026,null).map(o=>o.archivo_id),['o1','o1','o1','o1'],'sin rango, los originales sin semana no aportan operaciones');

 // Una nómina semanal con parámetros puede tener hasta trece días: no es quincena. La quincena sí conserva la suya.
 const varios=p=>[{id:'v',nombre:'v',estado:'REVISION',contexto:{periodicidad:p,anio:2026},records:[{fecha:'2026-12-22',estado:'EXITOSO'}]}],n=(p,r)=>api.operacionesDeSemana(varios(p),52,2026,r).length;
 eq([n('SEMANAL',['2026-12-21','2026-12-31']),n('QUINCENAL',['2026-12-21','2026-12-31'])],[1,0],'once días de nómina semanal');
 eq([n('SEMANAL',['2026-12-16','2026-12-31']),n('QUINCENAL',['2026-12-16','2026-12-31'])],[0,1],'segunda quincena');
 const r=api.clasificar({esperados,pagos,originales,sem:'S37',anio:2026,rango});
 const estado=Object.fromEntries(r.filas.map(f=>[f.w.id,f.estado]));
 eq(estado,{a:'REGISTRADO',b:'LEIDO',c:'RECHAZADO',d:'LEIDO',e:'FALTA',g:'FALTA'},'precedencia: pago registrado > leído > rechazado > falta');
 eq(r.faltan.map(f=>f.w.id),['e','g','c'],'faltan: sin comprobante primero (por número) y luego rechazadas');
 eq(r.totales,{esperados:6,REGISTRADO:1,LEIDO:2,BANCO_PENDIENTE:0,RECHAZADO:1,FALTA:2},'totales por estado');
 eq(r.otrosMedios.map(x=>[x.w.id,x.metodo]),[['f','CHEQUE']],'quien cobra con cheque no requiere comprobante bancario');
 eq(r.filas.find(f=>f.w.id==='e').tipos.sort(),['AGUINALDO','NOMINA'],'una fila por persona aunque tenga nómina y aguinaldo');
 eq(r.sinTrabajador.map(x=>[x.titular,x.cuenta,x.importe,x.archivo,x.fila]),[['BENEFICIARIO SIN FICHA','4321',2100,'S37 NOMINA.pdf',3]],'operación leída sin trabajador (rechazadas aparte)');
 eq(r.operaciones,5,'operaciones del periodo');
 eq(r.filas.find(f=>f.w.id==='g').origen,null,'el pago con cheque no cuenta como comprobante bancario');
 const conPago=api.clasificar({esperados:[{w:F,metodo:'CHEQUE'}],pagos:[{id:'p9',trabajador_id:'f',semana:'S37',estado:'PENDIENTE',medio:'TRANSFERENCIA'}],originales:[],sem:37,anio:2026,rango});
 eq([conPago.filas.map(f=>f.estado),conPago.otrosMedios.length],[['BANCO_PENDIENTE'],0],'sin transferencia esperada, pero con evidencia bancaria: se muestra');
 const todo=api.clasificar({esperados:[{w:A,metodo:'TRANSFERENCIA'}],pagos,originales:[],sem:37,anio:2026,rango});
 eq([todo.faltan.length,todo.totales.REGISTRADO],[0,1],'todos con comprobante: nada falta');
 // Con todas las faltas del periodo el neto queda en cero: no hay transferencia que comprobar (30/12/2026).
 const T='TRANSFERENCIA',enCero=esp=>{const r=api.clasificar({esperados:esp,pagos:[],originales:[],sem:37,anio:2026,rango});return [r.filas.map(f=>f.w.id),r.enCero.map(x=>x.w.id)];};
 eq(enCero([{w:E,metodo:T,monto:0,prevision:0},{w:A,metodo:T,monto:1200,prevision:0}]),[['a'],['e']],'neto en cero: no se le pide comprobante');
 eq(enCero([{w:E,metodo:T,monto:0,prevision:500}]),[['e'],[]],'si cobra previsión social, sí hay transferencia');
 eq(enCero([{w:E,metodo:T,monto:0},{w:E,metodo:T,tipo:'AGUINALDO',monto:900}]),[['e'],[]],'nómina en cero con aguinaldo por pagar: se pide');
 eq([enCero([{w:E,metodo:T,monto:null,revisar:'Sin sueldo'}]),enCero([{w:E,metodo:T,monto:0,revisar:'Sin sueldo'}]),enCero([{w:E,metodo:T}])],[[['e'],[]],[['e'],[]],[['e'],[]]],'un importe sin calcular no se toma como cero');
 eq(api.clasificar({esperados:[{w:A,metodo:T,monto:0}],pagos,originales:[],sem:37,anio:2026,rango}).totales.REGISTRADO,1,'si aun así hubo pago, se muestra');

 /* ---------- Vista ---------- */
 const ctx=contexto();await ctx.PLATINUM_FALTAN_COMPROBANTES.abrir();
 const $=id=>ctx.document.getElementById(id);
 eq([ctx.asegurada,ctx.semanaPedida,$('fc-sem').value],[37,37,'S37'],'abre en la semana del conciliador y asegura su cierre');
 eq(ctx.lectura.tabla,'control_importaciones_bancarias','lee los originales bancarios del centro');
 ok(/propuesta->records/.test(ctx.lectura.cols)&&!/paginas|propuesta(,|$)/.test(ctx.lectura.cols),'sólo las operaciones, sin el texto de las páginas');
 eq(ctx.lectura.filtros,[['eq','obra_id','OBRA-1'],['is','padre_id',null],['gte','created_at','2026-12-05T00:00:00']],'filtra centro, originales y fecha');
 const filas=[...ctx.document.querySelectorAll('[data-fc-estado]')].map(x=>x.getAttribute('data-fc-estado'));
 eq(filas,['FALTA','FALTA','RECHAZADO'],'la lista muestra sólo a quien falta');
 const html=$('fc-out').innerHTML;
 ok(html.includes('EPSILON ELENA')&&html.includes('ETA GLORIA')&&!html.includes('BETA BRUNO</b>'),'nombres faltantes visibles; los leídos no van en la lista principal');
 ok(/2 faltante\(s\)/.test(html)&&/1 con pago registrado/.test(html)&&/2 leído\(s\) sin registrar/.test(html),'etiquetas de totales');
 ok($('fc-out').querySelector('[data-fc-sin-trabajador]')?.hasAttribute('open'),'operaciones sin trabajador visibles de inicio');
 ok(/BENEFICIARIO SIN FICHA/.test(html)&&/Resolver operación/.test(html),'indica dónde asignarlas');
 ok($('fc-out').querySelector('[data-fc-leidos]')&&/Registrar lo listo/.test(html),'leídos sin registrar con su indicación');
 ok($('fc-out').querySelector('[data-fc-otros]'),'aviso de quienes no cobran por transferencia');
 ok(!$('fc-export').classList.contains('hide'),'exportar visible cuando hay faltantes');

 $('fc-export').onclick();
 eq(ctx.hoja[1],['NO.','TRABAJADOR','ESTATUS','CONTRATISTA','CUENTA','SEMANA','COMPROBANTE'],'encabezados del Excel');
 eq(ctx.hoja.slice(2).map(x=>x[6]),['FALTA','FALTA','Rechazada por el banco','LEÍDA SIN TRABAJADOR · S37 NOMINA.pdf'],'filas del Excel');
 ok(ctx.nombreHoja==='FALTAN COMPROBANTES'&&/^COMPROBANTES_FALTANTES_S37_/.test(ctx.descargas[0]),'hoja y archivo');

 $('fc-sem').value='S36';$('fc-importar').onclick();
 eq([ctx.importar,$('fc-sem')],[[{semana:36}],null],'«Importar» cierra y abre la importación en la semana elegida');

 const vacio=contexto({originalesLeidos:[]});vacio.PAGOS=[];await vacio.PLATINUM_FALTAN_COMPROBANTES.abrir(37);
 eq(vacio.document.querySelectorAll('[data-fc-estado]').length,6,'sin originales: todos los de transferencia faltan');
 const cero=contexto({originalesLeidos:[]});cero.PAGOS=[];cero.ctrlEsperadosPagoSemana=()=>[{w:E,metodo:T,monto:0,prevision:0}];await cero.PLATINUM_FALTAN_COMPROBANTES.abrir(37);
 ok(cero.document.querySelectorAll('[data-fc-estado]').length===0&&/1 persona\(s\) con neto en cero/.test(cero.document.querySelector('[data-fc-cero]').textContent)&&/nadie tiene una transferencia por comprobar/.test(cero.document.getElementById('fc-out').textContent),'la lista lo explica y no lo deja pendiente');
 // Sueldo en cero, pero con aguinaldo u horas extra que se pagan en esa nómina: sí hay transferencia que comprobar.
 const pide=async(ag,he,esp=[{w:E,metodo:T,monto:0,prevision:0}])=>{const c=contexto({originalesLeidos:[]});c.PAGOS=[];c.ctrlEsperadosPagoSemana=()=>esp;if(ag instanceof Error)c.aguinaldoLeerLineas=async()=>{throw ag;};else c.aguinaldoLeerLineas=async()=>ag;c.jornadaLeerEventos=async()=>he;await c.PLATINUM_FALTAN_COMPROBANTES.abrir(37);return c.document.querySelectorAll('[data-fc-estado]').length;};
 const linea=(x={})=>({trabajador_id:'e',semana:'S37',estado:'APLICADO',...x});
 eq([await pide([linea()],[]),await pide([],[linea()]),await pide([linea({estado:'CANCELADO'})],[linea({semana:'S36'})]),await pide([linea({trabajador_id:'a'})],[])],[1,1,0,0],'sólo si es suyo, está aplicado y se paga esa semana');
 eq(await pide(Error('sin conexión'),[]),1,'si no se pudo consultar, se pide');eq(await pide([linea()],[],[{w:E,metodo:T,monto:0,prevision:0,cierre:{id:'c'}}]),0,'con la nómina autorizada vale su fotografía');
 const falla=contexto({error:'sin permiso'});await falla.PLATINUM_FALTAN_COMPROBANTES.abrir(37);
 ok(/No se pudo revisar: sin permiso/.test(falla.document.getElementById('fc-out').innerHTML)&&!falla.document.getElementById('fc-btn').disabled,'error visible y el botón vuelve a habilitarse');
 const semMala=contexto();await semMala.PLATINUM_FALTAN_COMPROBANTES.abrir();semMala.document.getElementById('fc-sem').value='';await semMala.document.getElementById('fc-btn').onclick();
 eq(semMala.avisos.at(-1),['Indica una semana válida.','err'],'semana vacía: aviso');

 console.log(`PASS test_faltan_comprobantes_bancarios (${n} comprobaciones)`);
})().catch(e=>{console.error(e);process.exit(1);});
