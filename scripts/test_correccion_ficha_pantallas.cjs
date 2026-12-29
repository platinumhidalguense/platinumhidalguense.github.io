/* Pantallas de personal: Enter para reconectar la sesión, el acuse que falta dicho con su nombre, el cheque de la persona al dar
   seguimiento a su baja y ningún ejemplo con nombre en la ayuda del crédito. Código real, datos ficticios, sin red. */
'use strict';
const assert=require('node:assert/strict'),{leer,pagina,modulo,partes}=require('./soporte_interfaz.cjs'),{montar}=require('./soporte_correccion_finiquito.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a??null)),b,m);n++;},ok=(v,m)=>{assert(v,m);n++;};
(async()=>{
 // Reconectar: Enter en la contraseña entra, y otra tecla no.
 {const p=pagina(''),campo=()=>p.document.getElementById('wf-sesion-pass');p.usar(modulo('00')+partes('05',['formPedirSesion'])+'function navObservarModal(){} var entro=0;function formReconectarSesion(){entro++;}');p.fijar({USER:{id:'u',email:'captura@prueba.local'}});
  p.formPedirSesion();const js=campo().getAttribute('onkeydown')||'',tecla=k=>{let evitado=0;p.event={key:k,preventDefault(){evitado++;}};p.correr(js);return evitado;};eq([tecla('a'),p.correr('entro'),tecla('Enter'),p.correr('entro')],[0,0,1,1]);}
 // «Alta presentada» junto a «Alta pendiente» se contradecía: lo que falta es el papel.
 {const p=pagina('');p.usar(partes('00',['esc'])+partes('04',['marcadorAcuseIMSS'])+"function estadoAcuseIMSS(){return {ok:false,porCotejar:false};}");
  for(const [w,t] of [[{id:'a'},'Falta acuse de alta'],[{id:'a',fecha_reingreso:'2026-12-21'},'Falta acuse de reingreso'],[{id:'a',estatus:'BAJA',fecha_baja:'2026-12-21'},'Falta acuse de baja']]){const h=p.marcadorAcuseIMSS(w,w.estatus==='BAJA'?'BAJA':'ALTA');ok(h.includes(t)&&!/pendiente/i.test(h.replace(/<[^>]+>/g,'')),h);}}
 // Seguimiento de pago: la lista de cheques termina de dibujarse después; se espera y queda en la persona.
 {const h=montar('ANIVERSARIO',{admin:true});await h.abrir('RENUNCIA VOLUNTARIA');h.$('pr-dias-ok').checked=true;await h.clic('[data-bf="revisar"]');h.$('bf-destino').value='CHEQUE';await h.confirmar();
  let vueltas=0,filtrado=null;h.box.setTimeout=f=>{if(++vueltas===4){const d=h.document.createElement('div');d.innerHTML=`<select id="gq-trabajador"><option value="">Todos</option><option value="${h.w.id}">Persona</option></select>`;h.document.body.append(d);d.firstChild.addEventListener('change',()=>{filtrado=d.firstChild.value;});}setImmediate(f);return 0;};
  h.box.PLATINUM_CONCILIADOR_SEMANAL={cheques:async()=>{},abrir(){throw Error('no corresponde');}};await h.clic('[data-bf="pagos"]');await h.tick(80);eq(filtrado,h.w.id,'abre filtrado en la persona');}
 // La ayuda del crédito explica la fórmula sin nombrar a nadie.
 {const f=modulo('29'),i=f.indexOf("$('ds-hint').innerHTML=`<b>Por ${P.unidad");ok(i>0);const t=f.slice(i,f.indexOf('\n',i));ok(/Cada bimestre se recalcula solo/.test(t)&&!/EBA|✔|\$1,/.test(t),t);}
 // La ayuda de «Nueva retención» nombra una entrada del menú que existe, no un botón que ya no está.
 {const ayuda=/Las faltas se capturan en «([^»]+)» → «([^»]+)»/.exec(modulo('08'));ok(ayuda&&!/botón 📉/.test(modulo('08')),'dice dónde se capturan');const panel=leer('frontend/index.template.html').split('<section id="nav-panel-').find(x=>x.includes('data-nav-title="'+ayuda[1]+'"'));ok(panel?.includes('data-nav-label="'+ayuda[2]+'"'),ayuda[0]);}
 // Baja: lo que no deja seguir se lleva a la vista (el botón queda abajo y el aviso arriba); los avisos de avance no mueven la pantalla.
 {const h=montar('ANIVERSARIO',{admin:true}),vistas=[];await h.abrir('RENUNCIA VOLUNTARIA');h.$('bf-aviso').scrollIntoView=()=>vistas.push(h.aviso());
  await h.clic('[data-bf="revisar"]');ok(vistas.length===1&&/Confirma los días trabajados sin pagar/.test(vistas[0]),'enseña lo que falta: '+vistas);ok(/red/.test(h.$('bf-aviso').getAttribute('style')||''),'se distingue');
  h.$('pr-dias-ok').checked=true;h.$('bf-referencia').value='NOI semana 39';h.$('pr-noi').value='10785.34';await h.clic('[data-bf="revisar"]');ok(h.$('baja-btn'),'pasa a revisión');eq(vistas.length,1,'pasar a revisión no mueve la pantalla');
  await h.confirmar();h.$('bf-neto-confirmado').checked=true;await h.confirmar();eq(vistas.slice(1),['Confirma el neto conciliado.','Escribe el motivo del ajuste al neto (mínimo 10 letras).'],'también al confirmar');eq(h.confirmados.length,0,'y no se envía');
  h.$('bf-motivo-ajuste').value='Descuento de herramienta en NOI';await h.confirmar();eq([h.confirmados.length,vistas.length],[1,3],'al registrar ya no hay nada que corregir');ok(!/red/.test(h.$('bf-aviso').getAttribute('style')||''),'«Baja registrada» no sale en rojo');}
 // El servicio del ciclo se dice con palabras en la baja registrada, no con la clave guardada.
 for(const [servicio,t] of [['CON_SERVICIO','sí prestó servicios'],['SIN_SERVICIO_CONFIRMADO','no prestó servicios'],['PENDIENTE','falta verificar si prestó servicios'],['REVISAR','falta revisar si prestó servicios']]){
  const h=montar('ANIVERSARIO',{admin:true,rpc:{control_baja_finiquito:()=>({data:{trabajador:{...h.w},operacion:{operacion_id:'c0ffee00-0000-4000-8000-000000000131',fecha:'2026-12-22',neto:0,destino:'GESTION_POSTERIOR',servicio}}})}});
  Object.assign(h.w,{estatus:'BAJA',fecha_baja:'2026-12-22'});await h.box.PLATINUM_BAJA.abrir(h.w.id);await h.tick();const x=h.$('bf-panel')?.textContent||'';ok(x.includes('· '+t)&&!/[A-Z]_[A-Z]|servicio (PENDIENTE|REVISAR)/.test(x),servicio+': '+x.replace(/\s+/g,' ').slice(0,200));}
 // En un centro quincenal la pregunta de servicio dice quincena también en el dato del periodo.
 for(const [periodicidad,t] of [['SEMANAL','Semana del centro'],['QUINCENAL','Quincena del centro']]){const h=montar('ANIVERSARIO');Object.assign(h.ctx,{corta:true,periodicidad});await h.box.PLATINUM_BAJA.abrir(h.w.id);h.$('bf-fecha').value='2026-12-22';h.$('bf-causal').value='RENUNCIA VOLUNTARIA';h.$('bf-detalle').value='Detalle de prueba';await h.clic('[data-bf="calcular"]');
  eq([...h.document.querySelectorAll('#bf-panel dt')].map(x=>x.textContent).filter(x=>/del centro/.test(x)),[t],periodicidad+': '+h.aviso());}
 // La burbuja del asistente no tapa los botones de ninguna ventana, tampoco si se abrió sin otra detrás.
 {const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'../frontend/index.template.html'),'utf8'),{parseHTML}=require('linkedom'),reglas=[...html.matchAll(/([^{}]+)\{display:none\}/g)].map(x=>x[1].trim()).filter(x=>x.endsWith('#ia-fab')),
   oculta=(clase,capa)=>{const {document:d}=parseHTML(`<html><body class="${clase}"><button id="ia-fab"></button><div id="modals">${capa}</div></body></html>`);return reglas.some(r=>d.querySelector(r));};
  eq([oculta('',''),oculta('modal-abierto','<div class="overlay"></div>'),oculta('','<div class="overlay"></div>')],[false,true,true],'visible sólo sin ventanas: '+reglas);}
 console.log('PASS pantallas de personal: '+n+' comprobaciones.');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
