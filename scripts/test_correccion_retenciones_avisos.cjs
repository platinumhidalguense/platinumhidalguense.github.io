/* Avisos INFONAVIT: sólo llega marcado el aviso más reciente de cada persona. El anterior al que ya se aplicó, o el que ya se había
   aplicado, queda sin palomita con su motivo y hay que confirmarlo aparte. Código real de 37. */
const assert=require('node:assert/strict'),S=require('./soporte_correccion_retenciones.cjs');
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepStrictEqual(JSON.parse(JSON.stringify(a)),b,m);n++;};
(async()=>{
 const obras=S.obras(),w=S.persona(101,S.NORTE);
 const antes={numero_credito:'1326000001',modalidad:'CUOTA_FIJA',factor:2000,monto:460.74,periodicidad:'SEMANAL'},r=(folio,d,fecha,factor,monto,x={})=>({folio,descuento_id:d,huella:'h'+folio,trabajador:{nombre:'PERSONA '+d,no_trab:1,centro:'NORTE'},antes,despues:{...antes,factor,monto},aviso:{fecha_aviso:fecha},estado:null,ultimo_aviso:null,...x});
 let plan=[],enviado=null,respuesta=null;const h=await S.crear({obras:[obras[2]],workers:[w],rpc:{infonavit_plan_cambios:async()=>({data:plan,error:null}),infonavit_confirmar_cambios:async a=>{enviado=a.p_seleccion;return respuesta?respuesta():{data:{aplicados:a.p_seleccion.length},error:null};}}});
 const {box,$}=h;box.infAvisoActualizar=async()=>{};box.INFAVI={actual:{id:'imp'},busy:false,historial:[]};
 const revisar=async(p,desde='2026-12-28',rec='2026-12-18')=>{plan=p;if($('ia-rec'))box.closeModal();h.document.getElementById('modals').innerHTML='<div id="ia-out"></div><div id="ia-msg"></div>';box.infAvisoPreparar();$('ia-rec').value=rec;$('ia-desde').value=desde;$('ia-motivo').value='AVISO DE PRUEBA';await box.infAvisoPlan();
  return [...h.document.querySelectorAll('.ia-seleccion')].map(c=>c.hasAttribute('disabled')?'no se puede':c.hasAttribute('checked')?'marcado':'sin marcar');};
 const texto=()=>$('ia-plan-out').textContent.replace(/\s+/g,' ');
 // 1) Reporte viejo importado después del nuevo.
 eq(await revisar([r('V','a','2026-10-30',1500,345.98,{estado:'ANTERIOR_AL_VIGENTE',ultimo_aviso:'2026-12-18'})]),['sin marcar'],'el aviso anterior al vigente no llega marcado');
 ok(/Este aviso es del 30\/10\/2026 y ya se aplicó uno más reciente, del 18\/12\/2026/.test(texto()),'dice por qué');ok(/Ningún cambio quedó marcado/.test($('ia-plan-msg').textContent),'y arriba también');
 // 2) Forzarlo se pregunta por su nombre y viaja la confirmación.
 {const c=h.document.querySelector('.ia-seleccion');Object.defineProperty(c,'checked',{value:true,configurable:true});c.setAttribute('checked','');const original=h.document.querySelectorAll.bind(h.document);h.document.querySelectorAll=s=>s==='.ia-seleccion:checked'?original('.ia-seleccion').filter(x=>x.hasAttribute('checked')):original(s);
  await box.infAvisoAplicar();ok(/marcaste 1 aviso\(s\) anterior\(es\) al vigente.*PERSONA a/.test(h.preguntas().at(-1)),h.preguntas().at(-1));eq(enviado[0].confirmar_estado,'ANTERIOR_AL_VIGENTE','la confirmación llega al servidor');}
 // 3) Dos avisos de la misma persona en un reporte: sólo el más nuevo; el de otra persona sigue su camino.
 eq(await revisar([r('1','b','2026-12-10',2000,460.74),r('2','b','2026-12-19',2100,483.69),r('3','c','2026-12-18',1900,437.79)]),['marcado','marcado','marcado'].map((x,i)=>i?x:'sin marcar'),'uno por persona');ok(/Hay un aviso más nuevo de esta persona, del 19\/12\/2026/.test(texto()),'con su motivo');ok(/2 cambio\(s\) por confirmar.*1 quedó sin marcar/.test($('ia-plan-msg').textContent),$('ia-plan-msg').textContent);
 await box.infAvisoAplicar();eq(enviado.map(x=>x.folio),['2','3'],'se envía sólo lo marcado');ok(enviado.every(x=>!('confirmar_estado' in x)),'sin confirmaciones de más');
 // 4) Ya aplicado, pero la ficha cambió después; y una fecha que el servidor no aceptaría.
 eq(await revisar([r('4','d','2026-12-18',2100,483.69,{estado:'YA_APLICADO',ultimo_aviso:'2026-12-18'})]),['sin marcar'],'ya aplicado');ok(/ya se había aplicado/.test(texto()),'lo dice');
 eq(await revisar([r('5','e','2026-12-18',2100,483.69)],'2026-12-29'),['no se puede'],'un martes no inicia semana');ok(/elige un lunes/.test(texto()),'dice qué elegir');
 // 5) Se corta la conexión al confirmar: no afirma que no se guardó.
 await revisar([r('6','f','2026-12-18',2100,483.69)]);respuesta=()=>({data:null,error:{message:'TypeError: Failed to fetch',code:''}});await box.infAvisoAplicar();ok(/no sabemos si los cambios quedaron guardados/.test($('ia-plan-msg').textContent),$('ia-plan-msg').textContent);
 console.log(`PASS orden de avisos INFONAVIT: ${n} comprobaciones.`);
})().catch(e=>{console.error(e);process.exit(1);});
