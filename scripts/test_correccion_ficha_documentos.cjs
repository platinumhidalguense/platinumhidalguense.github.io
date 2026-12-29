/* Marcar un documento recibido desde la ficha (con Deshacer) sin pisar lo que guardó otra persona, y lo que sigue al terminar una baja
   o un traslado. Código real de los módulos, base simulada con versión por fila y datos ficticios, sin red. */
'use strict';
const assert=require('node:assert/strict'),{pagina,modulo,partes}=require('./soporte_interfaz.cjs'),{montar}=require('./soporte_correccion_finiquito.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a??null)),b,m);n++;},ok=(v,m)=>{assert(v,m);n++;};
const nombre=w=>[w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' ');
function ficha(docs={}){
 const fila={id:'w1',obra_id:'A',primer_apellido:'EJEMPLO',nombres:'PERSONA',telefono:'1',docs,updated_at:'v0'},envios=[];let reloj=1,editar=true;
 const sb={from:()=>{const o={f:[]},q={update(d){o.d=d;return q;},select:()=>q,eq(c,v){o.f.push([c,v]);return q;},maybeSingle(){o.una=true;return q;},
  then:(si,no)=>Promise.resolve().then(async()=>{const va=o.f.every(([c,v])=>fila[c]===v);if(o.d){envios.push(JSON.parse(JSON.stringify(o.d)));await p.antes?.();const va2=o.f.every(([c,v])=>fila[c]===v);if(p.perder){Object.assign(fila,o.d,{updated_at:'v'+reloj++});p.perder=false;return {data:null,error:{message:'TypeError: Failed to fetch'}};}
   if(va2)Object.assign(fila,o.d,{updated_at:'v'+reloj++});return {data:va2?[{...fila}]:[],error:null};}return {data:o.una?va?{...fila}:null:va?[{...fila}]:[],error:null};}).then(si,no)};return q;}};
 const p=pagina('<div id="ficha-personal" data-activity-worker="w1"><div id="fd-recepcion"></div></div>',{fullName:nombre});p.crypto=require('node:crypto').webcrypto;
 p.usar(modulo('00')+partes('07',['_uuid'])+partes('29',['exigeEdicion','unaVez','motivoNoGuardado','guardarCaptura'])+partes('04',['fichaRecepcionHTML','marcarDocFicha','guardarDocFicha']));
 p.avisos=[];p.usar(`function toast(m,c,a){avisos.push([c||'',String(m),a||null]);const d=document.createElement('div');document.getElementById('toasts').append(d);} function markWrite(){} function navObservarModal(){}`);
 p.fijar({sb,USER:{id:'u',email:'captura@prueba.local'},OBRA:{id:'A',nombre:'CENTRO A'},OBRAS:[{id:'A'}],WORKERS:[]});p.puedeEditarTrabajador=()=>editar;
 const pintar=w=>{p.document.getElementById('fd-recepcion').innerHTML=p.fichaRecepcionHTML(w);};
 p.window.PLATINUM_PERSONAL={contexto:()=>1,vigente:()=>true,aplicarFila(){},trabajador:async()=>({...fila})};p.window.PLATINUM_FICHA={recepcion:pintar};
 const boton=(k,t)=>[...p.document.querySelectorAll('#fd-recepcion [data-doc]')].find(d=>d.querySelector('b').textContent===k)?.querySelectorAll('button')||[];
 return {p,fila,envios,pintar,consulta:()=>{editar=false;},ver:()=>pintar({...fila}),boton:(k,t)=>[...boton(k)].find(b=>b.textContent===t),
  marcar:async(k,t)=>{const b=[...boton(k)].find(x=>x.textContent===t),a=/marcarDocFicha\('(\w+)',(\d+),'([^']+)',this\)/.exec(b.getAttribute('onclick'));await p.marcarDocFicha(a[1],+a[2],a[3],b);}};
}
(async()=>{
 // 1. Marcar guarda sólo los documentos, y Deshacer regresa al estado anterior sin ofrecer otro Deshacer.
 {const f=ficha({'SOLICITUD DE EMPLEO':'NO APLICA'});f.ver();await f.marcar('INE','Entregado');
  eq([f.fila.docs.INE,f.fila.docs['SOLICITUD DE EMPLEO'],Object.keys(f.envios[0]).sort()],['ENTREGADO','NO APLICA',['actualizado_por','docs']]);
  const a=f.p.avisos.at(-1);eq([a[0],a[1],a[2].texto],['ok','INE: entregado.','Deshacer']);ok(f.boton('INE','Volver a pendiente')&&!f.boton('INE','Entregado'),'la lista ya lo muestra');
  await a[2].hacer();eq([f.fila.docs.INE,f.p.avisos.at(-1)[1],f.p.avisos.at(-1)[2]],['PENDIENTE','INE: otra vez pendiente.',null]);}
 // 2. Otra persona guardó algo distinto a la vez: se conserva lo suyo y también la marca.
 {const f=ficha();f.ver();let ya=false;f.p.antes=()=>{if(ya)return;ya=true;Object.assign(f.fila,{telefono:'99',docs:{'CURP (documento)':'ENTREGADO'},updated_at:'otra'});};await f.marcar('INE','Entregado');
  eq([f.fila.telefono,f.fila.docs],['99',{'CURP (documento)':'ENTREGADO',INE:'ENTREGADO'}]);eq(f.p.avisos.at(-1)[0],'ok');}
 // 3. Otra persona cambió ese mismo documento: no se pisa y se avisa.
 {const f=ficha();f.ver();f.fila.docs={INE:'NO APLICA'};f.fila.updated_at='otra';await f.marcar('INE','Entregado');eq([f.fila.docs.INE,f.envios.length,f.p.avisos.at(-1)[0]],['NO APLICA',0,'err']);ok(/otra persona ya lo cambió a no aplica/.test(f.p.avisos.at(-1)[1]));}
 // 4. La respuesta se pierde pero sí se guardó: no se dice que falló.
 {const f=ficha();f.ver();f.p.perder=true;await f.marcar('INE','Entregado');eq([f.fila.docs.INE,f.p.avisos.at(-1)[0]],['ENTREGADO','ok']);}
 // 5. Quien sólo consulta ve la lista sin botones.
 {const f=ficha();f.consulta();f.ver();eq(f.p.document.querySelectorAll('#fd-recepcion button').length,0);ok(/INE/.test(f.p.document.getElementById('fd-recepcion').textContent));}
 // 6. Baja registrada: lo que falta va primero y en orden; corregir y revertir, al final.
 {const h=montar('ANIVERSARIO',{admin:true});await h.abrir('RENUNCIA VOLUNTARIA');h.$('pr-dias-ok').checked=true;await h.clic('[data-bf="revisar"]');h.$('bf-destino').value='CHEQUE';await h.confirmar();
  eq([...h.document.querySelectorAll('#bf-sigue li b')].map(b=>b.textContent),['1. Documento de separación','2. Baja ante el IMSS','3. Pago del finiquito']);
  const orden=[...h.document.querySelectorAll('#bf-panel [data-bf],#modals [data-bf]')].map(b=>b.getAttribute('data-bf')),pos=k=>orden.indexOf(k);ok(pos('documento')>=0&&pos('documento')<pos('imss')&&pos('imss')<pos('pagos')&&pos('pagos')<pos('revertir'),orden.join());
  ok(/Todavía no está anotada/.test(h.$('bf-sigue').textContent),'no da por presentada la baja');let abierta=null;h.box.openIMSSWorker=id=>{abierta=id;};await h.clic('[data-bf="imss"]');eq(abierta,h.w.id);}
 // 7. Traslado terminado: abrir su ficha, cuadrilla e IMSS en el centro nuevo; si eran varias personas se avisa antes de salir de la lista.
 {const p=pagina('',{fullName:nombre});p.usar(partes('00',['esc'])+partes('29',['trFila','trSeguir']));p.fijar({WORKERS:[],OBRA:{id:'A',nombre:'CENTRO A'}});const ir=[];p.personaIr=async(...a)=>{ir.push(a);p._IMSS_WORKER_EDIT={id:a[1]};};
  const uno={ok:true,trabajador_id:'w1',no_trab:20},dos={ok:true,trabajador_id:'w2',no_trab:21};p._TRS={destino:'B',destinoNombre:'CENTRO B',fecha:'2026-12-22',resultados:[uno]};p._TR=[{id:'w1',primer_apellido:'EJEMPLO',nombres:'UNO'},{id:'w2',primer_apellido:'EJEMPLO',nombres:'DOS'}];
  const h=p.trFila(uno,false);for(const t of ['Abrir su ficha en CENTRO B','Elegir cuadrilla','Movimiento IMSS'])ok(h.includes('>'+t+'<'),t+' · '+h);ok(!/trSeguir/.test(p.trFila(uno,true)),'en la revisión previa todavía no');ok(!/trSeguir/.test(p.trFila({ok:false,trabajador_id:'w1',motivo:'x'},false)),'si no se trasladó, tampoco');
  await p.trSeguir('imss','w1');eq([ir,p.preguntas.length,p._IMSS_WORKER_EDIT.traslado],[[['imss','w1','B']],0,'2026-12-22'],'y el movimiento propone la fecha del traslado');
  p._TRS.resultados=[uno,dos];p.respuesta=false;await p.trSeguir('abrir','w1');eq([ir.length,p.preguntas.length],[1,1]);ok(/La otra persona ya quedó trasladada/.test(p.preguntas[0]),p.preguntas[0]);
  // Baja y reingreso: en el centro nuevo hay otra ficha. Los botones llevan a ésa, no a la que quedó de baja.
  const nueva={...uno,nuevo_id:'n1'},hn=p.trFila(nueva,false);eq([(hn.match(/trSeguir\('\w+','n1'\)/g)||[]).length,/'w1'\)/.test(hn)],[3,false],hn);
  p._TR[0].no_trab=7;ok(/Su ficha anterior \(#7\) está de baja en CENTRO A\./.test(p.trFila(nueva,false))&&!/ficha anterior/.test(p.trFila(uno,false)+p.trFila(nueva,true)),'dice dónde quedó la anterior, sólo si hay dos');
  p._TRS.resultados=[nueva];p.preguntas.length=0;await p.trSeguir('imss','n1');eq([ir.at(-1),p.preguntas.length,p._IMSS_WORKER_EDIT.traslado],[['imss','n1','B'],0,'2026-12-22'],'una sola persona: no pregunta por otras');}
 console.log('PASS documentos desde la ficha y qué sigue tras baja y traslado: '+n+' comprobaciones.');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
