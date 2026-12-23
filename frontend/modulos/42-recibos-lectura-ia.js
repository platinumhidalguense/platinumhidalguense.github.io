/* Recibos archivados → lectura Gemini → revisión → metadato confirmado.
   Nunca autoriza pagos ni modifica snapshots, créditos o motores. */
(function(root){
 'use strict';
 const textoError=e=>globalThis.textoError?.(e)??String(e?.message??e??''),
  fechaClara=v=>globalThis.fechaClara?.(v)??String(v??''),
  textoEstado=v=>globalThis.textoEstado?.(v)??String(v??'');
 let cfg=null,state=null,seq=0;
 const esc=x=>cfg.esc(x??''),el=id=>cfg.$(id),ctx=()=>cfg.context();
 function active(){if(!state||ctx().obra?.id!==state.obra||!el('ri-body'))throw Error('Abre la lectura en el centro correspondiente.');return state;}
 const btn=(label,action,disabled=false)=>`<button type="button" class="btn" ${disabled?'disabled':''} onclick="PLATINUM_RECIBOS_IA.${action}">${label}</button>`;
 async function call(action,data={}){const s=active(),r=await ctx().sb.rpc('control_recibos_ia',{p_accion:action,p_datos:{obra_id:s.obra,semana:s.sem,...data}});if(r.error)throw Error(r.error.message);if(!r.data)throw Error('Respuesta incompleta');return r.data;}
 async function abrir(sem){if(!ctx().obra)throw Error('Selecciona un centro.');state={obra:ctx().obra.id,sem:Number(sem),page:0,rows:[],selected:new Set(),errors:{},busy:false,stop:false};seq++;
  cfg.modal(`<div class="m-head"><h2>Leer recibos con Gemini · S${state.sem}</h2><button class="x" onclick="closeModal()" aria-label="Cerrar">×</button></div><div class="m-body" id="ri-body">Cargando recibos archivados…</div>`,'xl');return listar();}
 async function listar(){const s=active(),token=++seq,data=await call('LISTAR',{pagina:s.page});if(state!==s||token!==seq||ctx().obra?.id!==s.obra||!el('ri-body'))return;
  if(data.obra_id!==s.obra||data.semana!==s.sem||!Array.isArray(data.filas))throw Error('Respuesta de otro centro o semana');s.rows=data.filas;s.total=data.total;s.can=data.puede_leer;s.selected.clear();render();}
 function render(){const s=active(),body=el('ri-body');body.innerHTML=`<p class="fhint">Sólo recibos PDF archivados sin neto extraído, de esta obra y semana. Gemini propone; tú revisas el PDF y confirmas el neto. Las lecturas ambiguas quedan bloqueadas. No modifica cierres autorizados ni pagos.</p><p role="status">${s.total} recibo(s) pendiente(s) · página ${s.page+1}${s.busy?' · '+esc(s.progress||'Leyendo…'):''}</p><div class="toolbar">${btn('Leer seleccionados (máximo 5)','leer()',s.busy||!s.can)}${btn('Detener después del actual','detener()',!s.busy)}${btn('Actualizar','actualizar()',s.busy)}</div><div class="tbl-card" style="overflow:auto;max-height:57vh"><table style="width:100%;min-width:0"><thead><tr><th>Leer</th><th>No. / trabajador</th><th>Recibo</th><th>Lectura</th><th>Acción</th></tr></thead><tbody>${s.rows.map((r,i)=>{
   const l=r.lectura,j=l?.datos||{},blocked=l?.estado==='REVISAR';return `<tr><td><input type="checkbox" aria-label="Leer recibo de ${esc(r.nombre)}" ${s.selected.has(r.id)?'checked':''} ${s.busy||!s.can?'disabled':''} onchange="PLATINUM_RECIBOS_IA.seleccionar(${i},this.checked)"></td><td><b>#${esc(r.numero??'—')} ${esc(r.nombre)}</b></td><td>${esc(r.nombre_archivo||'Recibo PDF')}<br>${r.archivo?btn('Abrir PDF',`pdf(${i})`):'No archivado'}</td><td>${l?`<b>${esc(textoEstado(l.estado))} · Neto $${esc(j.neto??'ilegible')}</b><br>Percepciones: ${esc(j.percepciones??'—')} · Deducciones: ${esc(j.deducciones??'—')}<br>${esc(fechaClara(j.periodo_inicio))} al ${esc(fechaClara(j.periodo_fin))}<br><small>${esc(j.evidencia_neto)}</small>${blocked?'<p role="alert">'+esc((l.motivos||[]).join('; '))+'</p>':''}`:'Aún no leído'}${s.errors[r.id]?'<p role="alert">'+esc(s.errors[r.id])+'</p>':''}</td><td>${l?.estado==='PROPUESTA'?btn('Revisar y confirmar neto',`confirmar(${i})`,s.busy||!s.can):''}</td></tr>`;
  }).join('')}</tbody></table></div><div class="toolbar" style="margin-top:12px">${btn('Anterior','pagina(-1)',s.busy||s.page===0)}${btn('Siguiente','pagina(1)',s.busy||(s.page+1)*20>=s.total)}</div><details><summary>Qué se valida</summary><p class="fhint">Identidad (RFC, CURP, NSS o número y nombre completo), periodo de la semana archivada, un solo recibo e igualdad de percepciones menos deducciones con el neto. Si falta un dato o no coincide, no se guarda el importe. El PDF original permanece intacto y se conserva quién leyó y confirmó.</p></details>`;}
 function seleccionar(i,value){const s=active(),r=s.rows[i];if(!r||s.busy||!s.can)return;if(value)s.selected.add(r.id);else s.selected.delete(r.id);}
 async function leer(){const s=active();if(s.busy)return;if(!s.can)throw Error('Tu cuenta es de consulta.');const rows=s.rows.filter(r=>s.selected.has(r.id));if(!rows.length||rows.length>5)throw Error('Selecciona entre 1 y 5 recibos.');
  if(!cfg.confirm('Se enviarán '+rows.length+' PDF privados a la integración existente de Gemini para leer sus importes. No se guardará ningún neto hasta revisarlo y confirmarlo. ¿Continuar?'))return;
  s.busy=true;s.stop=false;render();try{for(let i=0;i<rows.length;i++){
   if(s.stop||state!==s||ctx().obra?.id!==s.obra||!el('ri-body'))break;
   s.progress='Leyendo '+(i+1)+' de '+rows.length;render();const r=rows[i];
   try{const result=await cfg.extract({obra_id:s.obra,documento_id:r.id});if(!result?.ok||!result.propuesta)throw Error(result?.error||'Gemini no completó la lectura');if(result.propuesta.documento_id!==r.id||result.propuesta.obra_id!==s.obra)throw Error('Lectura de otro documento');r.lectura=result.propuesta;delete s.errors[r.id];}catch(e){s.errors[r.id]=textoError(e);}
   if(state===s&&ctx().obra?.id===s.obra&&el('ri-body'))render();
  }}finally{s.busy=false;if(state===s&&ctx().obra?.id===s.obra&&el('ri-body'))render();}}
 function detener(){active().stop=true;}
 async function confirmar(i){const s=active(),r=s.rows[i],l=r?.lectura;if(s.busy)return;if(!s.can||l?.estado!=='PROPUESTA')throw Error('La lectura no está lista para confirmar.');
  if(!cfg.confirm('¿Revisaste el PDF original y confirmas que el neto es $'+l.datos.neto+' para #'+r.numero+' '+r.nombre+' en S'+s.sem+'?'+(l.datos.cfdi_uuid?' También se comprobará el folio fiscal '+l.datos.cfdi_uuid+' y su sello SAT, sin simular una consulta de vigencia.':' Sólo se completará el importe; no acredita timbrado sin folio fiscal y sello SAT.')))return;
  s.busy=true;render();try{await call('CONFIRMAR',{lectura_id:l.id,confirmacion:'CONFIRMAR IMPORTE DEL RECIBO'});cfg.changed();if(s.page&&s.page*20>=s.total-1)s.page--;await listar();}finally{s.busy=false;if(state===s&&ctx().obra?.id===s.obra&&el('ri-body'))render();}}
 async function pagina(delta){const s=active();if(s.busy)return;const p=s.page+delta;if(p<0||p*20>=s.total)return;s.page=p;return listar();}
 async function actualizar(){if(active().busy)return;return listar();}
 async function pdf(i){const r=active().rows[i];if(!r?.archivo)throw Error('No está archivado.');return cfg.pdf(r.archivo);}
 const guard=f=>(...args)=>{try{const r=f(...args);return r?.catch?r.catch(e=>cfg.toast(e.message,'err')):r;}catch(e){cfg.toast(e.message,'err');}};
 root.PLATINUM_RECIBOS_IA=Object.freeze({configure:x=>cfg=x,...Object.fromEntries(Object.entries({abrir,seleccionar,leer,detener,confirmar,pagina,actualizar,pdf}).map(([k,f])=>[k,guard(f)]))});
})(window);
window.PLATINUM_RECIBOS_IA.configure({context:()=>({sb,obra:OBRA}),$,esc,toast,modal,confirm:m=>confirm(m),extract:args=>iaLlamar('gemini-recibos',args,160000),changed:()=>{markWrite();if(window._PLATINUM_RT)window._PLATINUM_RT.request();else softRefresh(false);},pdf:async path=>{const r=await sb.storage.from('expedientes').createSignedUrl(path,60);if(r.error||!r.data?.signedUrl)throw Error('No se pudo abrir el PDF privado');window.open(r.data.signedUrl,'_blank','noopener,noreferrer');}});
