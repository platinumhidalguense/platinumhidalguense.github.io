// Un pago ligado a otra persona se corrige con vista previa y motivo; un préstamo mal capturado se corrige o cancela; una
// cuadrilla conserva su cabeza al editarla y se reactiva. Ejecuta los módulos reales con un servidor simulado.
'use strict';const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');const {parseHTML}=require('linkedom');
const lee=n=>fs.readFileSync(path.join(__dirname,'../frontend/modulos',n),'utf8');
function app({editor=true,filas=null,servidor=()=>({data:{},error:null}),confirmar=true}={}){
 const {document,window}=parseHTML('<html><body><div id="modals"></div><div id="modals2"></div><div id="fd-pagos"></div></body></html>'),$=id=>document.getElementById(id),rpc=[],escritos=[],avisos=[];
 Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._v??(this.querySelector('option[selected]')||this.querySelector('option'))?.getAttribute('value')??'';},set(v){this._v=v;}});
 const p=(n,no,q={})=>({id:'w'+no,no_trab:no,nombre:n,estatus:'ACTIVO',contratista:'CONTRATISTA',obra_id:'o1',...q});
 const c={console,document,$,window,Promise,Map,Set,Number,String,OBRA:{id:'o1'},USER:{id:'u',email:''},WORKERS:[p('PERSONA UNO',1),p('PERSONA DOS',2),p('PERSONA TRES',3)],CUADS:[],PAGOS:[],
  esc:x=>String(x??'').replace(/[<>"&]/g,k=>({'<':'&lt;','>':'&gt;','"':'&quot;','&':'&amp;'})[k]),argJs:x=>JSON.stringify(x),money:x=>Number(x).toFixed(2),fmtD:x=>String(x||''),fullName:x=>x.nombre,today:()=>'2026-12-22',semanaValida:n=>Number.isInteger(n)&&n>=1&&n<=520,
  toast:(m,t)=>avisos.push([m,t]),markWrite(){},confirm:()=>confirmar,puedeEditarTrabajador:()=>editor,puedeBorrarRegistros:()=>editor,cuadsDe:k=>c.CUADS.filter(x=>x.contratista===k),fichaPagosHTML:w=>'pagos de '+w.nombre,renderTable(){},loadObraData:async()=>{},
  modal:h=>{$('modals').innerHTML=h;},modal2:h=>{$('modals2').innerHTML=h;},closeModal(){$('modals').innerHTML='';},closeModal2(){$('modals2').innerHTML='';},
  sb:{rpc:async(n,d)=>{rpc.push([n,JSON.parse(JSON.stringify(d))]);return servidor(n,d);},from:t=>{const reg={t};const r={data:filas,error:null};const q={select:()=>q,eq:(k,v)=>(reg[k]=v,q),in:(k,v)=>(reg[k]=v,q),update:f=>(reg.update={...f},escritos.push(reg),q),maybeSingle:()=>q,then:(a,b)=>Promise.resolve(r).then(a,b)};return q;}}};
 c.globalThis=c;vm.createContext(c);return {c,$,rpc,escritos,avisos,carga:(...ns)=>{for(const n of ns)vm.runInContext(n,c);return this;}};
}
// Lo que las cuadrillas usan para guardar: 114 y las piezas comunes de 36.
const guardado=lee('114-guardado-confirmado.js')+require('./soporte_correccion_cheques.cjs').tomar('36-imss-sin-servicio-st7.js',['ctrlVentana','ctrlTrasGuardar','ctrlCambioConVersion']);
const bloquePagos=()=>{const s=lee('15-banca-conciliacion.js'),i=s.indexOf('/* ============ CORREGIR A QUIÉN PERTENECE');assert(i>0,'Existe la corrección de pagos');return lee('114-guardado-confirmado.js')+s.slice(i);};
(async()=>{let n=0;
 {const saldo=s=>({por_pagar:1500,saldo:s,transferencias:1500-s,cheques:0,cierre:'AUTORIZADO'});let version='v1';
  const servidor=(f,{p_accion:a,p_datos:d})=>a==='CORREGIR'?{data:{aplicado:true},error:null}:{data:{pago:{id:'p1',importe:1500,fecha:'2026-12-22',folio:'F1',titular:'PERSONA DOS',semana:39},version,aplicado:1500,bloqueos:d.trabajador_id==='w3'?['Esa persona no tiene relación con este centro.']:[],avisos:[],antes:{trabajador_id:'w1',numero:1,nombre:'PERSONA UNO',semana:39,saldos:saldo(0)},despues:d.trabajador_id?{nombre:'PERSONA DOS',semana:d.semana,saldos:saldo(1500)}:null},error:null};
  const a=app({servidor});a.carga(bloquePagos());a.c.PAGOS=[{id:'p1',trabajador_id:'w1',semana:'S39',importe:1500}];const api=a.c.window.PLATINUM_PAGO_CORREGIR;
  assert.match(api.botonFicha(a.c.WORKERS[0]),/Corregir persona o semana/);assert.equal(api.botonFicha(a.c.WORKERS[1]),'','Sin transferencias no hay botón');
  await api.deTrabajador('w1');const seguir=()=>a.$('pc-seguir').onclick();
  await seguir();assert.match(a.$('pc-error').textContent,/Elige de la lista/);assert.equal(a.rpc.length,1,'Sin persona no consulta ni escribe');
  a.$('pc-persona').value='3';a.$('pc-semana').value='39';await seguir();assert.match(a.$('pc-previa').textContent,/no tiene relación/);assert.equal(a.$('pc-seguir').textContent,'Revisar cambio','Un impedimento no deja confirmar');
  a.$('pc-persona').value='#2 · PERSONA DOS';await seguir();assert.match(a.$('pc-previa').textContent,/PERSONA UNO.*Volverá a quedar pendiente por \$1500\.00.*PERSONA DOS.*Recibe esta transferencia/s);assert.equal(a.$('pc-seguir').textContent,'Confirmar corrección');
  a.$('pc-motivo').value='corto';await seguir();assert.match(a.$('pc-error').textContent,/motivo/);assert(!a.rpc.some(r=>r[1].p_accion==='CORREGIR'));
  a.$('pc-semana').value='38';a.$('pc-semana').oninput();assert.equal(a.$('pc-seguir').textContent,'Revisar cambio','Cambiar un dato obliga a revisar otra vez');await seguir();
  a.$('pc-motivo').value='Se ligó a otra persona';await seguir();assert.deepEqual(a.rpc.at(-1)[1],{p_accion:'CORREGIR',p_datos:{pago_id:'p1',trabajador_id:'w2',semana:38,motivo:'Se ligó a otra persona',version:'v1'}});
  assert.match(a.avisos.at(-1)[0],/corregido y aplicado a PERSONA DOS/);assert.equal(a.$('modals2').innerHTML,'');n++;}
 {const a=app({servidor:()=>({data:{pago:{importe:1,semana:39},aplicado:0,bloqueos:['Sólo administración puede.'],avisos:[],antes:{},despues:null},error:null})});a.carga(bloquePagos());await a.c.window.PLATINUM_PAGO_CORREGIR.abrir('p1');
  assert.match(a.$('modals2').textContent,/Sólo administración puede/);assert.equal(a.$('pc-seguir'),null,'Sin permiso no se pide capturar nada');
  const b=app({editor:false});b.carga(bloquePagos());await b.c.window.PLATINUM_PAGO_CORREGIR.abrir('p1');assert.equal(b.rpc.length,0);assert.equal(b.c.window.PLATINUM_PAGO_CORREGIR.botonFicha(b.c.WORKERS[0]),'');n++;}
 {const a=app({filas:[{id:'c3'}]});a.carga(guardado,lee('21-cuadrillas.js'));
  a.c.CUADS=[{id:'c1',contratista:'CONTRATISTA',nombre:'UNO',lider_id:'w3',activa:true},{id:'c2',contratista:'CONTRATISTA',nombre:'DOS',activa:true},{id:'c3',contratista:'CONTRATISTA',nombre:'VIEJA',activa:false}];a.c.WORKERS[0].id_cuadrilla='c1';a.c.WORKERS[2].contratista='OTRO';
  a.c.openCuadrillas();assert.match(a.$('modals').textContent,/Ver inactivas \(1\)/);assert.doesNotMatch(a.$('modals').textContent,/VIEJA/);a.c.openCuadrillas(true);assert.match(a.$('modals').innerHTML,/reactivarCuadrilla\('c3'\)/);
  await a.c.reactivarCuadrilla('c3');assert.equal(a.c.CUADS[2].activa,true);assert.deepEqual(a.escritos.at(-1).update,{activa:true});assert.equal(a.avisos.at(-1)[1],'ok');
  const z=app({filas:[]});z.carga(guardado,lee('21-cuadrillas.js'));z.c.CUADS=[{id:'c3',contratista:'CONTRATISTA',nombre:'VIEJA',activa:false}];await z.c.reactivarCuadrilla('c3');assert.equal(z.c.CUADS[0].activa,false,'si el servidor no guardó, no se muestra activa');assert.equal(z.avisos.at(-1)[1],'err');
  a.c.openEditCuadrilla('c1');const html=a.$('modals').innerHTML+a.$('modals2').innerHTML;assert.match(html,/value="w3" selected[^>]*>[^<]*PERSONA TRES \(no está en esta cuadrilla\)/,'La cabeza actual sigue elegida aunque sea de otro contratista');assert.match(html,/¿A dónde pasan sus 1 integrantes\?/);
  const b=app({editor:false});b.carga(lee('21-cuadrillas.js'));b.c.CUADS=[{id:'c1',contratista:'CONTRATISTA',nombre:'UNO',activa:true}];b.c.openCuadrillas();assert.match(b.$('modals').textContent,/es de consulta/);assert.doesNotMatch(b.$('modals').innerHTML,/borrarCuadrilla/);n++;}
 {const s=lee('57-calendario-trabajador.js'),i=s.indexOf(' function prestamosActuales('),j=s.indexOf(' window.PLATINUM_PRESTAMOS=');assert(i>0&&j>i);let ver=3;
  const a=app({servidor:()=>({data:{},error:null})});a.c.estado={id:'w1',mes:'2026-12',w:a.c.WORKERS[0],datos:{prestamos:[{id:'l1',version:3,fecha:'2026-12-20',monto_inicial:1500,saldo:1500,reservado:0,autorizacion_referencia:'CARTA'},{id:'l2',version:1,fecha:'2026-12-01',monto_inicial:900,saldo:400,reservado:0}]}};
  a.c.exigeEdicion=()=>true;a.carga(lee('114-guardado-confirmado.js')+/async function unaVez[\s\S]*?\n}/.exec(lee('29-bajas-creditos-motor.js'))[0]);
  a.carga('let guardando=false;const el=id=>document.getElementById("cal-"+id),contexto=()=>true,montar=async()=>{window.montado=1};'+s.slice(i,j)+';window.api={prestamosActuales,corregirPrestamo};');
  assert.match(a.c.window.api.prestamosActuales(a.c.estado),/PLATINUM_PRESTAMOS\.corregir\('l1'\)/);a.c.window.api.corregirPrestamo('l2');assert.equal(a.$('cal-pc-cancelar'),null,'Con cuotas no se cancela');assert.match(a.$('modals2').textContent,/cuotas por \$500\.00/);
  a.c.window.api.corregirPrestamo('l1');await a.$('cal-pc-guardar').onclick();assert.equal(a.rpc.length,0);assert.match(a.$('cal-pc-error').textContent,/motivo/);
  a.$('cal-pc-monto').value='1800';a.$('cal-pc-fecha').value='2026-12-20';a.$('cal-pc-autorizacion').value='CARTA';a.$('cal-pc-motivo').value='Se tecleó mal';await a.$('cal-pc-guardar').onclick();
  assert.deepEqual(a.rpc[0],['control_prestamo_corregir',{p_accion:'CORREGIR',p_datos:{id:'l1',version:ver,motivo:'Se tecleó mal',fecha:'2026-12-20',monto:1800,autorizacion:'CARTA'}}]);assert.equal(a.c.window.montado,1);n++;}
 console.log(`PASS ${n} contratos de pagos, cuadrillas y préstamos corregibles.`);
})().catch(e=>{console.error(e);process.exitCode=1;});
