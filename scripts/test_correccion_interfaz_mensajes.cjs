// Los avisos dicen en español qué pasó y qué hacer; los errores se quedan a la vista; los periodos se leen con fechas.
'use strict';
const assert=require('node:assert/strict'),{pagina,modulo,partes,espera}=require('./soporte_interfaz.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),b,m);n++;};
(async()=>{
 const p=pagina('',{OBRA:{id:'o1',fecha_inicio:'2026-03-30'},WORKERS:[],USER:{id:'u'}});
 p.usar(modulo('00')+partes('20',['semRange'])+';Object.assign(globalThis,{toast,textoError,rotuloPeriodo,textoEstado});');
 const avisos=()=>[...p.document.querySelectorAll('.toast')].map(t=>t.textContent.replace('×',''));
 eq(p.textoError('No se pudo guardar la baja: TypeError: Failed to fetch'),'No se pudo guardar la baja: no hay conexión con el servidor. Revisa el internet y vuelve a intentar.','sin red, en claro');
 eq(p.textoError({message:'canceling statement due to statement timeout'}),'El servidor tardó demasiado en contestar. Vuelve a intentar en un momento.','servidor lento');
 eq(p.textoError('new row violates row-level security policy for table "x"'),'No se guardó: tu usuario no tiene permiso para hacer este cambio.','sin permiso');
 eq(p.textoError('Error: duplicate key value violates unique constraint "x"'),'Ese registro ya existe. Actualiza la pantalla antes de volver a guardarlo.','duplicado');
 assert.doesNotMatch(p.textoError('Falta correr el Script 65 en Supabase.'),/Script|Supabase|\.sql/);n++;
 eq(p.textoError('El monto debe ser mayor a cero.'),'El monto debe ser mayor a cero.','los mensajes propios no cambian');
 p.toast('Falta la fecha.','err');p.toast('Aviso breve');
 eq(p.document.querySelector('.toast.err').getAttribute('role'),'alert','el error se anuncia');
 eq(!!p.document.querySelector('.toast.err .toast-x'),true,'el error se cierra con ×');
 p.toast('Falta la fecha.','err');eq(avisos().filter(t=>t==='Falta la fecha.').length,1,'el mismo error no se repite');
 p.toast('Guardado.','ok');eq(avisos().includes('Falta la fecha.'),false,'al guardar bien se retira el error anterior');
 eq(p.rotuloPeriodo(39),'Semana 39 · 21 al 27 de diciembre','semana con sus fechas');
 eq(p.rotuloPeriodo(40),'Semana 40 · 28 de diciembre al 3 de enero','semana entre dos meses');
 p.PLATINUM_PERIODOS={estricto:()=>true,resolver:()=>({desde:'2026-12-01',hasta:'2026-12-15',numero_noi:23,periodicidad:'QUINCENAL'})};
 eq(p.rotuloPeriodo(23),'Quincena NOI 23 · 1 al 15 de diciembre','quincena documentada');
 eq([p.textoEstado('FALTA_COMPROBANTE'),p.textoEstado('OTRA_CLAVE_NUEVA'),p.textoEstado('Pagado')],['Falta comprobante bancario','Otra clave nueva','Pagado'],'situaciones en palabras');
 eq([p.textoEstado('POR_CLASIFICAR'),p.textoEstado('CUOTA_FIJA'),p.textoEstado('VSM_UMI')],['Por clasificar','Cuota fija','Veces UMA / VSM'],'concepto y modalidad en palabras');
 eq(/\$\{esc\(textoEstado\(d\.concepto\|\|'concepto pendiente'\)\)\}/.test(modulo('84')),true,'el recibo sin concepto dice «Por clasificar»');
 // Un pago registrado por Captura espera a un conciliador: se dice en palabras, no con la clave del servidor, y una sola vez.
 {const q=pagina('',{OBRA:{id:'o1'},USER:{id:'u'},PAGOS_RESOLUCION:new Map([['P1',{estado:'AUTORIZACION_PENDIENTE',resultado:{explicacion:'AUTORIZACION PENDIENTE'}}],['P2',{estado:'VINCULACION_PENDIENTE',resultado:{explicacion:'Falta la conciliación NOI.'}}]]),
   LISTA:['P1','P2'].map(id=>({id,trabajador_id:'w1',semana:'S39',importe:100,fecha_pago:'2026-12-19',estado:'EXITOSO',banco_operacion_clave:id})),normSem:v=>String(v||'').replace(/\D/g,''),money:v=>Number(v).toFixed(2),fmtD:v=>String(v)});
  q.usar(modulo('00')+partes('04',['fichaPagosHTML'])+';PAGOS=LISTA;Object.assign(globalThis,{fichaPagosHTML,textoEstado,explicacionBanco,avisoClaro});');
  q.document.body.innerHTML=q.fichaPagosHTML({id:'w1'});
  eq([...q.document.querySelectorAll('[data-ficha-aplicacion]')].map(x=>x.textContent).sort(),['Registrado · pendiente de conciliador autorizado','Registrado · vinculación pendiente · Falta la conciliación NOI.'],'la ficha dice qué falta, sin claves');
  eq([q.explicacionBanco({estado:'AUTORIZACION_PENDIENTE',explicacion:'AUTORIZACION PENDIENTE'}),q.explicacionBanco({estado:'EXCEDENTE',explicacion:'El pago supera el saldo.'})],['','El pago supera el saldo.'],'sólo se omite la explicación que repite la clave');
  eq([q.textoEstado('AUTORIZACION_PENDIENTE'),q.textoEstado('VINCULACION_PENDIENTE')],['Pendiente de conciliador autorizado','Vinculación pendiente'],'visor y conciliador usan las mismas palabras');
  eq(['AUTORIZACION PENDIENTE','IDENTIDAD POR REVISAR','Falta comprobante o hay pago parcial; revisar obligación'].map(q.avisoClaro),['Pendiente de conciliador autorizado','Identidad por revisar','Falta comprobante o hay pago parcial; revisar obligación'],'los avisos del periodo tampoco enseñan la clave');
  assert.match(modulo('62'),/avisoClaro\?\.\(a\.descripcion\)/);assert.match(modulo('66'),/avisoClaro\?\.\(a\.descripcion\)/);n+=2;
  for(const m of ['41','62'])assert.doesNotMatch(modulo(m),/esc\([br]\.estado\)\+' · '/,'El módulo '+m+' no escribe la clave de la resolución');n++;}
 await espera();console.log('PASS mensajes claros: '+n+' comprobaciones.');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
