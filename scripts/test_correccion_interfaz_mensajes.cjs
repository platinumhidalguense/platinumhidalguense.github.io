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
 await espera();console.log('PASS mensajes claros: '+n+' comprobaciones.');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
