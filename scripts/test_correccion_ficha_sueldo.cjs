// Ficha del trabajador: SDI al cambiar el sueldo, código postal, número de cuenta y restauración. Formulario real con datos ficticios, sin red.
'use strict';
const assert=require('node:assert/strict'),{crear}=require('./soporte_padron_alta.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a??null)),b,m);n++;},ok=(v,m)=>{assert(v,m);n++;};
// La fecha de hoy es la fija del soporte; «hace» cuenta años cumplidos a partir de ella.
const hoy=crear({}).c.today(),hace=anios=>new Date(Date.parse(`${Number(hoy.slice(0,4))-anios}${hoy.slice(4)}T12:00:00Z`)-20*864e5).toISOString().slice(0,10);
const ficha={id:'w1',obra_id:'A',no_trab:7,primer_apellido:'FICTICIO',segundo_apellido:'EXISTENTE',nombres:'PERSONA',estatus:'ACTIVO',
 contratista:'CONTRATISTA FICTICIO',id_cuadrilla:null,puesto:'AYUDANTE GENERAL',turno:'DIURNO',funciones:'APOYO',fecha_alta:hace(7),fecha_reingreso:null,fecha_baja:null,
 semana_ingreso:'NOMINA 23',periodo_pago:'SEMANAL',tipo_contrato:'TIEMPO DETERMINADO',fecha_fin_contrato:'2026-12-31',sd:362,sdi:382.3315,sal_semanal:2172,
 curp:'FIEP850101HHGCXR01',rfc:'FIEP850101XY1',nss:'11908511113',fecha_nacimiento:'1985-01-01',genero:'MASCULINO',estado_civil:'CASADO',escolaridad:'SECUNDARIA',
 nacionalidad:'MEXICANA',edo_nacimiento:'HIDALGO',direccion:'CALLE FICTICIA NUM. 1, COLONIA CENTRO',cp:'42000',telefono:'7710000001',correo:'persona.ficticio@example.test',
 beneficiario:'B',benef_parentesco:'ESPOSA',benef_telefono:'7710000002',benef_porcentaje:100,cuenta:'2999000101',clabe:'012180001234567897',banco:'BBVA',
 forma_pago:'TRANSFERENCIA',observaciones:'',docs:{},drive_link:'',movimiento_imss:'ALTA CON ACUSE',registro_patronal:'B0000000001',updated_at:'2026-11-01T10:00:00Z',eliminado:false};
const nuevo=(extra={})=>{const h=crear({trabajadores:[{...ficha,...extra}],cfg:{tabulador:{'AYUDANTE GENERAL':362,'OFICIAL ALBAÑIL':500}}});
 h.c.preguntas=[];h.c.confirm=m=>{h.c.preguntas.push(m);return true;};h.cargar('33-finiquitos.js',['diasVacaciones']);h.cargar('29-bajas-creditos-motor.js',['smAssist']);h.c.minimoVigente=()=>({sm:315.04,texto:'mínimo'});return h;};
const abrir=async(extra)=>{const h=nuevo(extra);h.c.openForm('w1');await h.paso();await h.paso();return h;};
const guarda=async h=>{await h.c.saveWorker('w1');const u=h.escrituras.at(-1)?.update||{};return [u.sd,u.sdi,h.c.preguntas.filter(p=>/SDI/.test(p)).length];};
const puesto=h=>{h.$('f-puesto').value='OFICIAL ALBAÑIL';h.c.tabAssist();};
(async()=>{
 // 1. El SDI estimado usa las vacaciones por años cumplidos (como NOI) y el cambio se confirma al guardar.
 {let h=await abrir();puesto(h);ok(/SDI: \$382\.3315 → \$528\.0822/.test(h.$('h-puesto').textContent)&&/22 de vacaciones/.test(h.$('h-puesto').textContent),'la ayuda enseña el SDI anterior y el nuevo');eq(await guarda(h),[500,528.0822,1],'siete años');
  h=await abrir({fecha_alta:hace(3)});puesto(h);eq(await guarda(h),[500,526.0274,1],'tres años');
  for(const [f,m] of [[{fecha_alta:hace(0)},'primer año'],[{fecha_alta:hace(1)},'un año cumplido'],[{fecha_alta:hace(9),fecha_reingreso:hace(0)},'reingreso reciente']]){h=await abrir(f);puesto(h);eq((await guarda(h)).slice(0,2),[500,524.6575],m);}
  h=await abrir();h.c.smAssist(20);const r=await guarda(h);eq([r[0],r[1],r[2]],[335.04,Number((335.04*(1+(15+22*.25)/365)).toFixed(4)),1],'SM+20 también avisa');}
 // 2. Un SD escrito a mano ya no deja en silencio el SDI anterior.
 {let h=await abrir();h.escribir('f-sd','500');h.$('f-sd').dispatchEvent(new h.window.Event('change',{bubbles:true}));eq(await guarda(h),[500,382.3315,1]);ok(/el SDI sigue siendo el anterior \(\$382\.3315\)\. Con prestaciones de ley sería \$528\.0822/.test(h.c.preguntas.join(' ')),'dice cuál sería');
  h=await abrir();h.escribir('f-sd','500');h.escribir('f-sdi','530.1234');eq(await guarda(h),[500,530.1234,0],'los dos a mano: sin pregunta');
  h=await abrir();h.escribir('f-telefono','7710000009');eq((await guarda(h))[2],0,'cambio ajeno al sueldo');
  h=await abrir();puesto(h);h.$('f-puesto').value='AYUDANTE GENERAL';h.c.tabAssist();eq(h.$('f-sdi').value,'382.3315','ida y vuelta de puesto conserva la ficha');eq((await guarda(h))[2],0);}
 // 2 bis. El orden de captura no cambia el SDI, y al volver al sueldo de la ficha regresa su SDI documentado.
 {const fecha=(h,k,v)=>{h.escribir('f-'+k,v);h.$('f-'+k).dispatchEvent(new h.window.Event('change',{bubbles:true}));},sd=(h,v)=>fecha(h,'sd',v);
  let h=nuevo();h.c.openForm();await h.paso();await h.paso();puesto(h);eq(h.$('f-sdi').value,'524.6575','alta de hoy');fecha(h,'fecha_alta',hace(7));eq([h.$('f-sdi').value,/22 de vacaciones/.test(h.$('h-puesto').textContent)],['528.0822',true],'alta: puesto y después la fecha');
  h=await abrir();puesto(h);fecha(h,'fecha_reingreso',hace(0));eq(h.$('f-sdi').value,'524.6575','edición: puesto y después un reingreso reciente');
  h=await abrir();fecha(h,'fecha_alta',hace(3));eq([h.$('f-sdi').value,h.$('f-sd').value],['382.3315','362'],'cambiar sólo la fecha no toca el SDI documentado');
  h=await abrir({sdi:400.408123});h.c.smAssist(20);sd(h,'362');eq(h.$('f-sdi').value,'400.408123');eq((await guarda(h))[2],0,'volver al sueldo de la ficha: sin pregunta');
  h=await abrir({sdi:400.408123});puesto(h);sd(h,'362');eq(h.$('f-sdi').value,'400.408123','después de probar otro puesto');
  h=await abrir({sdi:400.408123});h.c.smAssist(20);sd(h,'500');eq(h.$('f-sdi').value,'528.0822','otro sueldo a mano sigue la sugerencia');
  h=await abrir({sal_semanal:2300});puesto(h);h.escribir('f-sal_semanal','2300');fecha(h,'fecha_alta',hace(3));eq([h.$('f-sdi').value,Number(h.$('f-sal_semanal').value)],['526.0274',2300],'corregir la fecha no toca el salario que se volvió a escribir');
  h=await abrir({sal_semanal:2300});puesto(h);const est=Number(h.$('f-sal_semanal').value);sd(h,'362');eq([est!==2300,Number(h.$('f-sal_semanal').value)],[true,2300],'al volver al sueldo de la ficha regresa su salario del periodo');
  h=await abrir({sd:500,sdi:null});puesto(h);fecha(h,'fecha_alta',hace(3));eq(h.$('f-sdi').value,'526.0274','ficha sin SDI: la sugerencia sigue a la fecha');
  h=await abrir({sd:326});sd(h,'362');eq((await guarda(h))[2],0,'si el SDI ya es el de ese sueldo no pide corregirlo');
  h=await abrir({sd:null});sd(h,'500');await guarda(h);ok(/\(sin capturar → \$500\)/.test(h.c.preguntas.join(' ')),'ficha sin sueldo');
  h=await abrir();h.c.WORKERS[0]={...h.c.WORKERS[0],sd:400};h.escribir('f-telefono','7710000009');eq((await guarda(h))[2],0,'el sueldo que cambió otra persona no se atribuye a esta captura');}
 // 2 ter. Si el neto registrado no es el que da el salario diario, la ficha lo dice y ofrece usarlo; nunca lo cambia sola.
 {const sd=(h,v)=>{h.escribir('f-sd',v);h.$('f-sd').dispatchEvent(new h.window.Event('change',{bubbles:true}));},neto=h=>h.$('wf-neto')?.textContent||'',netos=h=>h.c.preguntas.filter(p=>/el neto sigue siendo el anterior/.test(p)).length,
   guardaNeto=async h=>{await h.c.saveWorker('w1');const u=h.escrituras.at(-1)?.update||{};return ['sal_semanal' in u?u.sal_semanal:'sin cambio',netos(h)];};
  let h=await abrir();eq(neto(h),'','el neto de la ficha es el calculado (362 × 6): sin aviso');
  sd(h,'500');ok(/el neto calculado es \$3,?000\.00; la nómina paga el importe de este campo\. Usar ese neto/.test(neto(h)),neto(h));eq(Number(h.$('f-sal_semanal').value),2172,'el importe registrado no se cambia solo');
  eq((await guardaNeto(h))[1],1,'al guardar pregunta: se pagaría el neto anterior');ok(/\(\$2,?172\.00\) y es lo que paga la nómina\. Con los datos nuevos corresponde \$3,?000\.00/.test(h.c.preguntas.join(' ')));
  h=await abrir();sd(h,'500');h.$('worker-form-body').dataset.dirty='';h.c.wfUsarNeto();eq([h.$('f-sal_semanal').value,neto(h),h.$('worker-form-body').dataset.dirty],['3000.00','','1'],'un clic usa el calculado y cuenta como captura');eq(await guardaNeto(h),[3000,0]);
  h=await abrir();sd(h,'500');h.c.wfUsarNeto();sd(h,'362');eq([Number(h.$('f-sal_semanal').value),neto(h)],[2172,''],'al volver al sueldo de la ficha regresa el suyo');
  h=await abrir();h.c.smAssist(20);ok(/el neto calculado es \$2,?010\.24/.test(neto(h)),'con SM+20 también');eq((await guardaNeto(h))[1],1);
  h=await abrir({sal_semanal:2100});ok(/es \$2,?172\.00/.test(neto(h)),'mismo salario diario con un neto de valores anteriores');h.c.wfUsarNeto();eq(await guardaNeto(h),[2172,0]);
  h=await abrir({sal_semanal:2100});h.escribir('f-telefono','7710000009');eq((await guardaNeto(h))[1],0,'un cambio ajeno al sueldo no pregunta');
  h=await abrir();sd(h,'500');h.escribir('f-sal_semanal','2900');eq(await guardaNeto(h),[2900,0],'un neto escrito a mano se respeta');
  h=await abrir();h.c.sueldoNetoPeriodo=()=>{throw Error('sin motor');};sd(h,'500');eq([neto(h),(await guardaNeto(h))[1]],['',0],'sin motor configurado no estorba');
  h=await abrir({sd:null});eq(neto(h),'','sin salario diario no calcula');}
 // 3. Dirección y código postal siempre coinciden, y el cambio cuenta como captura sin guardar.
 for(const [cp,campo,sucio,abierto] of [['4203','42000','',true],['','','1',false],['42184','42184','1',false]]){const h=await abrir();h.$('worker-form-body').dataset.dirty='';h.c.openDireccionAsistente();
  for(const [k,v] of Object.entries({calle:'CALLE NUEVA',ext:'9',col:'CENTRO',cp,mun:'TIZAYUCA',edo:'HIDALGO'}))h.$('da-'+k).value=v;const antes=h.$('f-direccion').value;h.c.aplicarDireccion();
  eq([h.$('f-cp').value,h.$('worker-form-body').dataset.dirty,!!h.$('da-cp'),h.$('f-direccion').value===antes],[campo,sucio,abierto,abierto],'C.P. «'+cp+'»');}
 // 4. Pasar a CREAR y volver recupera el número; uno borrado a propósito no revive.
 {const h=await abrir(),modo=m=>{h.$('f-cuenta-modo').value=m;h.c.cuentaModo();};modo('CREAR');eq(h.c.collectForm().cuenta,'CREAR');modo('NUM');eq([h.$('f-cuenta').value,h.$('f-cuenta').disabled],['2999000101',false]);
  h.escribir('f-cuenta','');modo('CREAR');modo('NUM');eq(h.$('f-cuenta').value,'');}
 // 5. Sin poder leer la ficha no se restaura: no se sabría si la persona ya tiene otra.
 for(const falla of [false,true,'buscar','sin función']){const h=nuevo({eliminado:true}),{c}=h;let escrito=0;c.esAdmin=()=>true;c.openPapelera=()=>{};
  c.sb={rpc:async f=>f==='control_buscar_persona'&&typeof falla==='string'?{data:null,error:falla==='buscar'?{message:'Failed to fetch'}:{code:'PGRST202',message:'no existe'}}:f==='control_buscar_persona'?{data:{fichas:[{id:'w2',nombre:'PERSONA FICTICIA',no_trab:9,obra:'CENTRO B',estatus:'ACTIVO'}],otros:0}}:{data:null},
   from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>falla===true?{data:null,error:{message:'Failed to fetch'}}:{data:{...ficha,eliminado:true}}})}),update:()=>({eq:()=>({select:async()=>{escrito++;return {data:[{no_trab:7}]};}})})})};
  await c.restaurarTrabajador('w1');eq([escrito,c.preguntas.length],falla===true||falla==='buscar'?[0,0]:[1,1],'lectura: '+falla);}
 console.log(`PASS ficha del trabajador · sueldo, SDI, C.P., cuenta y restauración: ${n} comprobaciones.`);
})().catch(e=>{console.error(e);process.exit(1);});
