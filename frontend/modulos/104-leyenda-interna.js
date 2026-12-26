/* Leyenda de control interno (14/12/2026). Una nota corta por trabajador (de dónde es o quién lo contrató) que sólo
   ve VIP y sólo en el Resumen de la ficha, junto a «Contratista». Vive en su propia tabla, con RLS sólo VIP, fuera de
   la lectura del centro: no entra en listas, proyecciones, exportaciones ni respaldos. A quien no es VIP no se le
   consulta ni se le pinta nada. El texto se guarda tal cual se escribe (sólo sin espacios en los extremos). */
(function(){
 'use strict';
 const textoError=e=>globalThis.textoError?.(e)??String(e?.message??e??'');
 const TABLA='trabajadores_leyenda_interna',COLS='leyenda,actualizado_por,updated_at',MAX=120,VIGENCIA=120000;
 const cache=new Map();
 const vip=()=>typeof esVip==='function'&&!!esVip();
 const conexion=()=>typeof sb!=='undefined'&&sb?sb:null;
 const e=v=>typeof esc==='function'?esc(v):String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const avisar=(m,t)=>{if(typeof toast==='function')toast(m,t);};
 function leer(id,forzar=false){
  const g=cache.get(id);
  if(!forzar&&g&&Date.now()-g.t<VIGENCIA)return g.p;
  const p=Promise.resolve().then(()=>conexion().from(TABLA).select(COLS).eq('trabajador_id',id).limit(1))
   .then(({data,error})=>{if(error)throw Error(error.message||'sin respuesta');return (data&&data[0])||null;});
  const entrada={p,t:Date.now()};cache.set(id,entrada);
  p.catch(()=>{if(cache.get(id)===entrada)cache.delete(id);});
  return p;
 }
 const fijar=(id,fila)=>cache.set(id,{p:Promise.resolve(fila),t:Date.now()});
 // Justo después de «Contratista» en el primer bloque del Resumen; nunca duplicada.
 function colocar(host,el){
  const dl=host.querySelector('section.worker-block dl');
  if(!dl)return false;
  host.querySelectorAll('[data-leyenda-interna]').forEach(x=>x.remove());
  const contratista=[...dl.children].find(d=>(d.querySelector('dt')?.textContent||'').trim()==='Contratista');
  if(contratista)contratista.after(el);else dl.prepend(el);
  return true;
 }
 const marca='<span class="badge PENDIENTE" style="font-size:9.5px;margin-left:6px">SOLO VIP</span>';
 const boton=(attr,txt,cl='btn')=>`<button type="button" class="${cl}" ${attr} style="padding:1px 8px;font-size:11px;margin-left:6px">${txt}</button>`;
 function pintar(el,w,estado,vigente){
  const {fila,error,editando}=estado;
  let dd;
  if(editando)dd=`<input data-li-texto maxlength="${MAX}" aria-label="Leyenda interna" style="min-width:220px;font-size:12.5px;padding:3px 6px" value="${e(fila?.leyenda||'')}">`
   +boton('data-li-guardar','Guardar','btn dark')+boton('data-li-cancelar','Cancelar')+(fila?boton('data-li-quitar','Quitar','btn danger'):'');
  else if(error)dd=`<span style="color:var(--mut)">No se pudo consultar la leyenda interna: ${e(error)}</span>`+boton('data-li-reintentar','Reintentar');
  else if(fila)dd=`<b data-li-valor>${e(fila.leyenda)}</b>${marca}`+boton('data-li-editar','✎','btn')
   +(fila.actualizado_por?`<span style="color:var(--mut);font-size:11px;margin-left:8px">Última edición: ${e(fila.actualizado_por)}</span>`:'');
  else dd=`<span style="color:var(--mut)">Sin leyenda</span>${marca}`+boton('data-li-editar','＋ Agregar');
  el.innerHTML=`<dt>Control interno</dt><dd>${dd}</dd>`;
  const q=s=>el.querySelector(s);
  const btn=q('[data-li-editar]');if(btn)btn.onclick=()=>{pintar(el,w,{fila,editando:true},vigente);const i=q('[data-li-texto]');i?.focus?.();};
  const otra=q('[data-li-reintentar]');if(otra)otra.onclick=()=>recargar(el,w,vigente);
  const cancelar=q('[data-li-cancelar]');if(cancelar)cancelar.onclick=()=>pintar(el,w,{fila},vigente);
  const guardarB=q('[data-li-guardar]');if(guardarB)guardarB.onclick=()=>guardar(el,w,fila,vigente);
  const quitarB=q('[data-li-quitar]');if(quitarB)quitarB.onclick=()=>quitar(el,w,fila,vigente);
  const texto=q('[data-li-texto]');
  if(texto)texto.onkeydown=ev=>{if(ev.key==='Enter'){ev.preventDefault?.();guardar(el,w,fila,vigente);}else if(ev.key==='Escape'){ev.preventDefault?.();ev.stopPropagation?.();pintar(el,w,{fila},vigente);}};
 }
 const ocupado=(el,si)=>el.querySelectorAll('button,input').forEach(b=>{b.disabled=si;});
 async function recargar(el,w,vigente){
  let estado;try{estado={fila:await leer(w.id,true)};}catch(err){estado={error:textoError(err)};}
  if(vigente()&&el.parentNode)pintar(el,w,estado,vigente);
 }
 async function guardar(el,w,anterior,vigente){
  if(!vip()||!conexion())return;
  const leyenda=String(el.querySelector('[data-li-texto]')?.value??'').trim();
  if(!leyenda){avisar('Escribe la leyenda o usa «Quitar».','err');return;}
  if(leyenda.length>MAX){avisar('La leyenda admite hasta '+MAX+' caracteres.','err');return;}
  ocupado(el,true);
  const {data,error}=await conexion().from(TABLA).upsert({trabajador_id:w.id,leyenda},{onConflict:'trabajador_id'}).select(COLS);
  if(error){ocupado(el,false);avisar('No se pudo guardar la leyenda interna: '+error.message,'err');return;}
  const fila=(Array.isArray(data)?data[0]:data)||{leyenda};
  fijar(w.id,fila);
  if(vigente()&&el.parentNode)pintar(el,w,{fila},vigente);
  avisar('Leyenda interna guardada.','ok');
 }
 async function quitar(el,w,anterior,vigente){
  if(!vip()||!conexion()||!anterior)return;
  if(typeof confirm==='function'&&!confirm('¿Quitar la leyenda interna de este trabajador?'))return;
  ocupado(el,true);
  const {error}=await conexion().from(TABLA).delete().eq('trabajador_id',w.id);
  if(error){ocupado(el,false);avisar('No se pudo quitar la leyenda interna: '+error.message,'err');return;}
  fijar(w.id,null);
  if(vigente()&&el.parentNode)pintar(el,w,{fila:null},vigente);
  avisar('Leyenda interna quitada.','ok');
 }
 // Se llama cada vez que la ficha pinta su Resumen; una respuesta de otra ficha o sección se descarta.
 async function montar(host,w,vigente=()=>true){
  try{
   if(!host||!w?.id||!vip()||!conexion())return null;
   let estado;
   try{estado={fila:await leer(w.id)};}catch(err){estado={error:textoError(err)};}
   if(!vigente()||!vip())return null;
   const el=document.createElement('div');el.setAttribute('data-leyenda-interna','');
   if(!colocar(host,el))return null;
   pintar(el,w,estado,vigente);
   return el;
  }catch(err){console.warn('Leyenda interna',err);return null;}
 }
 window.PLATINUM_LEYENDA_INTERNA={montar,leer,olvidar:()=>cache.clear()};
})();
