// Contratos PLATINUM con fecha de término configurable: término firmado, altas, renovación por centro, importe con letra,
// jornada por fecha y portal legal que omite lo incompleto sin perder el lote. Datos ficticios; sin red ni escrituras.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),{parseHTML}=require('linkedom'),JSZip=require('jszip');
const lee=m=>fs.readFileSync('frontend/modulos/'+m+'.js','utf8');let n=0;
const J=x=>JSON.parse(JSON.stringify(x)),eq=(a,b,m)=>{assert.deepEqual(J(a),J(b),m);n++;},ok=(c,m)=>{assert(c,m);n++;};
const {document,window}=parseHTML('<html><body><div id="modals"></div><div id="scr-app"></div><div id="scr-login"></div></body></html>');
Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._value||this.querySelector('option')?.getAttribute('value')||'';},set(v){this._value=v;}});
Object.defineProperty(window.HTMLInputElement.prototype,'checked',{configurable:true,get(){return this._marca??this.hasAttribute('checked');},set(v){this._marca=v;}});
const codigo=(m,filtro=()=>true)=>{const s=lee(m);return acorn.parse(s,{ecmaVersion:'latest'}).body.filter(x=>x.type!=='ExpressionStatement'&&filtro(x)).map(x=>s.slice(x.start,x.end)).join('\n');};
const empresa={razon:'EMPRESA FICTICIA',rfc:'FIC010101AAA',representante:'REPRESENTANTE',domicilio:'DOMICILIO FICTICIO'};
const contrato={razon:'EMPRESA FICTICIA, S.A. DE C.V.',representante:'APODERADO DE PRUEBA',tipo_contrato:'TIEMPO DETERMINADO',fecha_fin_contrato:'2027-12-31'};
const base={obra_id:'o',obra_nombre:'OBRA FICTICIA',empresa_codigo:'PLATINUM',primer_apellido:'PRUEBA',sd:362,periodo_pago:'SEMANAL',estatus:'ACTIVO',tipo_contrato:'TIEMPO DETERMINADO'};
let hoy='2027-01-05',avisos=[],confirma=true,preguntas=[],rpcs=[],responder,descargas=[],recargas=0;
const box={document,console,Date,Math,Number,String,Array,Object,Set,Map,JSON,Error,Promise,isNaN,today:()=>hoy,$:id=>document.getElementById(id),MES:['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE'],
 CFGEMP:{empresa_PLATINUM:empresa,contrato_empresa_PLATINUM:J(contrato)},WORKERS:[],OBRA:{id:'o',nombre:'OBRA FICTICIA',empresa_codigo:'PLATINUM'},OBRAS:[{id:'o',nombre:'OBRA FICTICIA'}],USER:{id:'u'},SOLO_CONTRATOS:true,LOGO_JIRE:'data:,',LOGO_PLATINUM:'data:,',
 fullName:w=>[w.primer_apellido,w.nombres].filter(Boolean).join(' '),money:v=>Number(v).toFixed(2),fmtD:f=>f?String(f).slice(0,10).split('-').reverse().join('/'):'',esc:v=>String(v??'').replaceAll('<','&lt;').replaceAll('"','&quot;'),
 toast:(m,t)=>avisos.push([m,t]),confirm:m=>{preguntas.push(m);return confirma;},modal:h=>{document.getElementById('modals').innerHTML=h;},closeModal(){},loadObraData:async()=>{recargas++;},doLogout(){},markWrite(){throw Error('No debe escribir');},setTimeout(){},
 ctrlTabla:(c,f,v)=>'<table>'+(f.length?f.join(''):v||'')+'</table>',Blob:class{constructor(p){descargas.push(p[0]);}},URL:{createObjectURL:()=>'blob:x',revokeObjectURL(){}},JSZip,sb:{rpc:async(f,p)=>{rpcs.push([f,J(p)]);return responder(f,p);}}};
box.window=box;vm.createContext(require('./soporte_puestos_vistas.cjs').instalar(box)||box);
vm.runInContext(lee('94-jornada-extra-core'),box);Object.assign(box,{exigeEdicion:()=>true,textoError:e=>String(e?.message??e)});vm.runInContext(lee('121-guardado-confirmado')+codigo('29-bajas-creditos-motor',x=>x.id?.name==='unaVez'),box);vm.runInContext(codigo('31-documentos-laborales'),box);vm.runInContext(lee('55-contratos-consulta'),box);
box.document.createElement=(f=>function(t){const e=f.call(document,t);if(t==='a')e.click=()=>{};return e;})(document.createElement);
const genera=(w,emp='PLATINUM',datos={})=>box.generarContrato(w.id||'x',{soloLectura:true,devolverHTML:true,trabajador:{id:'x',no_trab:7,nombres:'UNO',...base,...w},obra:box.OBRA,empresa:{...empresa,contrato:emp==='PLATINUM'?box.CFGEMP.contrato_empresa_PLATINUM:{}},datos:{emp,...datos}});
(async()=>{
 // Término: lo firmado se conserva; altas, reingresos y fichas sin fecha toman lo configurado.
 eq(box.camposContratoTrabajador({...base,fecha_alta:'2026-05-04',fecha_fin_contrato:'2026-12-31'}).fecha_fin_contrato,'2026-12-31','editar no cambia lo firmado');
 eq(box.camposContratoTrabajador({...base,fecha_alta:'2027-01-05'}).fecha_fin_contrato,'2027-12-31','alta de enero');
 eq(box.camposContratoTrabajador({...base,fecha_alta:'2026-05-04',fecha_reingreso:'2027-01-04',fecha_fin_contrato:'2026-12-31'}).fecha_fin_contrato,'2027-12-31','reingreso');
 const nuevo=await genera({fecha_alta:'2027-01-05'});ok(nuevo.includes('31 de diciembre de 2027')&&nuevo.includes('5 de enero de 2027'));ok(!nuevo.includes('2026'),'sin restos de 2026');
 // Ingreso posterior al término configurado: avisa con número, fechas y a dónde ir.
 await assert.rejects(genera({fecha_alta:'2028-01-03'}),/#7 PRUEBA UNO: el inicio del contrato \(03\/01\/2028\) es posterior al término 31\/12\/2027\. El administrador .*Sistema → Contratos PLATINUM/);n++;
 box.CFGEMP.contrato_empresa_PLATINUM.fecha_fin_contrato='';await assert.rejects(genera({fecha_alta:'2027-01-05'}),/falta la fecha de término.*Contratos PLATINUM/);n++;box.CFGEMP.contrato_empresa_PLATINUM=J(contrato);
 // Importe con letra: una sola vez los centavos y con acentos.
 ok(/\$362\.00 \(Trescientos sesenta y dos pesos 00\/100 M\.N\.\)/i.test(nuevo),'importe');eq((nuevo.match(/\/100 M\.N\./g)||[]).length,1);
 const letra=(await genera({fecha_alta:'2027-01-05',sd:421.5})).match(/\$421\.50 \(([^)]*)\)/)[1];eq(letra.toLowerCase(),'cuatrocientos veintiún pesos 50/100 m.n.');
 // Jornada máxima según la fecha del contrato (transición de la reforma, igual que en Horas extra).
 const horas=h=>h.match(/ser&aacute; de ([\s\S]*?), repartidas/)[1];
 eq(horas(nuevo),'46 horas a la semana');
 eq(horas(await genera({fecha_alta:'2026-05-04',fecha_fin_contrato:'2026-12-31'})),'48 horas a la semana','2026 sin cambio');
 eq(horas(await genera({fecha_alta:'2026-05-04',fecha_fin_contrato:'2027-12-31'})),'48 horas a la semana y, a partir del 1 de enero de 2027, de 46 horas a la semana','renovado que cruza de año');

 // Pantalla del administrador: fecha y renovación por centro con vista previa.
 const centros=[{obra_id:'o',nombre:'OBRA FICTICIA',activos:3,por_renovar:2,vencidos:2}];
 responder=(f,p)=>({error:null,data:p.p_accion==='VISTA_RENOVACION'?{fecha_fin:'2027-12-31',filas:[{id:'a',no_trab:1,nombre:'UNO',ingreso:'2026-05-04',actual:'2026-12-31',situacion:'POR_RENOVAR'},{id:'b',no_trab:2,nombre:'DOS',ingreso:'2026-05-04',actual:'2026-12-31',situacion:'POR_RENOVAR'},{id:'c',no_trab:3,nombre:'TRES',ingreso:'2027-01-04',actual:'2027-12-31',situacion:'AL_DIA'}]}
  :p.p_accion==='RENOVAR'?{renovados:p.p.ids.length}:{administrador:true,fecha_fin:p.p_accion==='GUARDAR_FECHA'?p.p.fecha:'2026-12-31',centros}});
 await box.openContratosPlatinum();ok(document.getElementById('modals').textContent.includes('ya pasó'),'avisa que la fecha venció');
 document.getElementById('cfp-fecha').value='2026-12-01';rpcs=[];await box.cfpGuardarFecha('2026-12-31');eq(rpcs,[],'no acepta una fecha pasada');
 document.getElementById('cfp-fecha').value='2027-12-31';confirma=false;await box.cfpGuardarFecha('2026-12-31');eq(rpcs,[],'pide confirmación');
 confirma=true;await box.cfpGuardarFecha('2026-12-31');eq(rpcs[0][1],{p_accion:'GUARDAR_FECHA',p:{confirmar:true,anterior:'2026-12-31',fecha:'2027-12-31'}});ok(preguntas.at(-1).includes('31/12/2027')&&preguntas.at(-1).includes('ya firmados no cambian'));ok(recargas>0);
 rpcs=[];await box.cfpRenovar('o');eq(document.querySelectorAll('.cfp-persona').length,2,'sólo se ofrecen los pendientes');ok(document.getElementById('modals').textContent.includes('Al día'));
 eq(rpcs.map(x=>x[1].p_accion),['VISTA_RENOVACION'],'la vista previa no renueva');

 // Portal legal: dos fichas incompletas no cancelan la descarga.
 const filas=[{...base,id:'1',no_trab:1,nombres:'UNO',fecha_alta:'2027-01-05'},{...base,id:'2',no_trab:2,nombres:'SIN FECHA',fecha_alta:null},{...base,id:'3',no_trab:3,nombres:'FUTURO',fecha_alta:'2028-02-01'},{...base,id:'4',no_trab:4,nombres:'CUATRO',fecha_alta:'2027-01-05'}];
 let lista=filas;responder=(f,p)=>({error:null,data:p.p_accion==='INICIO'?{obras:[{id:'o',nombre:'OBRA FICTICIA',empresa_codigo:'PLATINUM'}],empresas:{PLATINUM:{...empresa,contrato}}}:{filas:lista,total:lista.length,hay_mas:false}});
 await box.PLATINUM_CONTRATOS_CONSULTA.abrir();const settle=async()=>{for(let i=0;i<60;i++)await new Promise(r=>setImmediate(r));};
 const zip=async()=>{descargas=[];document.querySelector('[data-export="lote-zip"]').click();await settle();return descargas[0]&&JSZip.loadAsync(descargas[0]);};
 let z=await zip();assert(z,'el lote se descarga aunque haya fichas incompletas');let nombres=Object.keys(z.files).filter(k=>!z.files[k].dir);
 eq(nombres.sort(),['PLATINUM/1_1.html','PLATINUM/4_4.html','_OMITIDOS.txt'].sort());const om=await z.file('_OMITIDOS.txt').async('string');
 ok(/#2 · PRUEBA SIN FECHA · Falta la fecha de alta/.test(om)&&/#3 · PRUEBA FUTURO · el inicio del contrato \(01\/02\/2028\)/.test(om),om);
 const m=document.getElementById('legal-mensaje').textContent;ok(m.includes('2 contratos preparados · 2 omitidos')&&m.includes('#2 PRUEBA SIN FECHA')&&m.includes('#3 PRUEBA FUTURO'),'lista en pantalla');
 lista=[filas[0]];z=await zip();eq(Object.keys(z.files).filter(k=>!z.files[k].dir),['PLATINUM/1_1.html'],'sin omitidos no agrega el listado');
 lista=[filas[1]];ok(!await zip(),'si ninguno se puede preparar no descarga un ZIP vacío');ok(document.getElementById('legal-mensaje').textContent.includes('No se pudo preparar ningún contrato'));
 console.log(`PASS contratos con término configurable: ${n} comprobaciones; término firmado, alta de enero, aviso claro, importe con letra, jornada por fecha, renovación con vista previa y portal que omite lo incompleto.`);
})().catch(e=>{console.error(e);process.exitCode=1;});
