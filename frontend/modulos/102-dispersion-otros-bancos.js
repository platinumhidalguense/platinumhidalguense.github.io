/* Dispersión a otros bancos (2026-12-11): quiénes cobran por transferencia en una cuenta que no es de BBVA.
   Sólo lectura: nombre, contratista, banco, cuenta y CLABE. No escribe fichas ni nómina.
   - Se dispersa a quien está ACTIVO, cobra por TRANSFERENCIA (la forma de pago por omisión) y tiene cuenta (6+ dígitos,
     distinta de CREAR) o CLABE (10+ dígitos): la misma regla de la proyección de nómina.
   - Es de otro banco según la regla de la proyección (proyTransferenciaOtroBanco): la CLABE de 18 dígitos manda (clave
     012 = BBVA); sin CLABE completa, el banco anotado en la ficha.
   - Banco mostrado: el de la clave de la CLABE; si la ficha anota otro, se señala para revisarlo. Sin CLABE completa, el
     nombre del catálogo contenido en el de la ficha (BANCO AZTECA → AZTECA), para contar igual a la misma institución.
   - Lee el padrón directo de la base (el padrón en pantalla puede estar parcial): el centro actual o todos los centros
     que el usuario puede ver. */
(function(root){
 'use strict';
 const COLS='id,obra_id,no_trab,nombres,primer_apellido,segundo_apellido,contratista,banco,cuenta,clabe,forma_pago,estatus,eliminado';
 const SIN='SIN CONTRATISTA';
 const digitos=v=>String(v??'').replace(/\D/g,'');
 const normal=v=>String(v??'').normalize('NFD').replace(/[̀-ͯ]/g,'').trim().toUpperCase();

 /* ---------------- Reglas ---------------- */
 function cuentaValida(w){const c=String(w.cuenta??'').trim();return c&&c.toUpperCase()!=='CREAR'&&digitos(c).length>=6?c:'';}
 function clabeValida(w){return digitos(w.clabe).length>=10?digitos(w.clabe):'';}
 function seDispersa(w){
  return !!w&&!w.eliminado&&normal(w.estatus)==='ACTIVO'&&normal(w.forma_pago||'TRANSFERENCIA')==='TRANSFERENCIA'&&!!(cuentaValida(w)||clabeValida(w));
 }
 function otroBanco(w){
  const regla=typeof proyTransferenciaOtroBanco==='function'?proyTransferenciaOtroBanco:null;
  if(!regla)throw Error('No cargó la regla de dispersión de la proyección de nómina. Recarga la plataforma.');
  return !!regla(w);
 }
 function bancoDe(w){
  const cl=clabeValida(w),ficha=normal(w.banco);
  const porClabe=cl.length===18?(typeof bankFromClabe==='function'&&bankFromClabe(cl))||(typeof BANCOS!=='undefined'&&BANCOS[cl.slice(0,3)])||`CLAVE ${cl.slice(0,3)}`:'';
  const catalogo=typeof BANCOS!=='undefined'?Object.values(BANCOS):[];
  const porNombre=!porClabe&&ficha?catalogo.filter(b=>ficha===b||ficha.split(/\s+/).join(' ').includes(b)).sort((a,b)=>b.length-a.length)[0]||ficha:'';
  const banco=porClabe||porNombre||'SIN BANCO';
  const difiere=!!(porClabe&&ficha&&!ficha.includes(normal(porClabe))&&!normal(porClabe).includes(ficha));
  return {banco,ficha:difiere?ficha:''};
 }
 const nombreDe=w=>typeof fullName==='function'?fullName(w):[w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' ');
 /* Personas dispersadas a otro banco, ordenadas por centro, contratista y nombre. */
 function lista(trabajadores,obras=[]){
  const centro=id=>obras.find(o=>o.id===id)?.nombre||'',orden=id=>{const i=obras.findIndex(o=>o.id===id);return i<0?9e9:i;};
  return (trabajadores||[]).filter(w=>seDispersa(w)&&otroBanco(w)).map(w=>{
   const b=bancoDe(w);
   return {id:w.id,obra_id:w.obra_id,centro:centro(w.obra_id),no_trab:w.no_trab??null,nombre:nombreDe(w),contratista:String(w.contratista||'').trim().toUpperCase()||SIN,
    banco:b.banco,banco_ficha:b.ficha,cuenta:cuentaValida(w),clabe:clabeValida(w)};
  }).sort((a,b)=>orden(a.obra_id)-orden(b.obra_id)||a.contratista.localeCompare(b.contratista,'es')||a.nombre.localeCompare(b.nombre,'es'));
 }
 function porBanco(filas){
  const m=new Map();for(const f of filas)m.set(f.banco,(m.get(f.banco)||0)+1);
  return [...m].map(([banco,n])=>({banco,n})).sort((a,b)=>b.n-a.n||a.banco.localeCompare(b.banco,'es'));
 }

 /* ---------------- Lectura ---------------- */
 async function leer(obraIds){
  if(!obraIds.length)return [];
  const r=await fetchAllRows(()=>sb.from('trabajadores').select(COLS).in('obra_id',obraIds).eq('eliminado',false).eq('estatus','ACTIVO'));
  if(r.error||!Array.isArray(r.data))throw Error(r.error?.message||'Lectura incompleta del padrón.');
  return r.data;
 }

 /* ---------------- Vista ---------------- */
 const st={turno:0,alcance:'CENTRO',filas:null,obras:[]};
 const el=id=>document.getElementById(id);
 const escH=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const obraActual=()=>typeof OBRA!=='undefined'?OBRA:null;
 const obrasVisibles=()=>typeof OBRAS!=='undefined'&&Array.isArray(OBRAS)?OBRAS:[];
 const ESTILO='#db-root .db-tabla{overflow-x:auto}#db-root table{width:100%;min-width:0}#db-root th{position:static;cursor:default}'
  +'#db-root td,#db-root th{padding:6px 8px;vertical-align:top}#db-root .db-num{font-variant-numeric:tabular-nums;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:nowrap}'
  +'#db-root .db-chips{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 10px}#db-root .db-chip{border:1px solid var(--border,#e4e8ed);border-radius:999px;padding:2px 10px;font-size:12px}'
  +'#db-root .db-centro td{background:var(--head-bg,#fbfcfd);font-weight:600}#db-root .db-nota{color:var(--amber,#b7791f);font-size:11.5px}'
  /* En celular cada persona es una tarjeta: la cuenta y la CLABE quedan a la vista sin desplazar la tabla. */
  +'@media (max-width:640px){#db-root thead{display:none}#db-root table,#db-root tbody,#db-root tr,#db-root td{display:block}'
  +'#db-root tbody tr{border-bottom:1px solid var(--border,#e4e8ed);padding:8px 0}#db-root td{border:0;padding:2px 0}#db-root td:first-child{font-weight:600}'
  +'#db-root td[data-k]::before{content:attr(data-k) " ";font-size:11px;color:var(--mut,#697180);text-transform:uppercase;letter-spacing:.04em;font-family:Open Sans,Segoe UI,system-ui,sans-serif}#db-root caption{display:block;width:auto}'
  +'#db-root .db-centro td{padding:6px 8px}}';
 function abrir(){
  const obra=obraActual();if(!obra){if(typeof toast==='function')toast('Selecciona un centro de trabajo.','err');return;}
  st.alcance='CENTRO';
  modal(`<div class="m-head"><h2>🏦 Dispersión a otros bancos</h2><button type="button" class="x" aria-label="Cerrar" onclick="closeModal()">×</button></div>
   <div class="m-body" id="db-root"><style>${ESTILO}</style>
    <p class="fhint">Personas activas que cobran por transferencia en una cuenta que no es de BBVA. El banco sale de la CLABE; si la ficha anota otro, se señala para revisarlo.</p>
    <div style="display:flex;gap:10px;align-items:end;flex-wrap:wrap;margin:6px 0"><div><label for="db-alcance">Mostrar</label>
     <select id="db-alcance"><option value="CENTRO">Centro actual: ${escH(obra.nombre)}</option>${obrasVisibles().length>1?'<option value="TODOS">Todos mis centros</option>':''}</select></div></div>
    <p id="db-estado" role="status" aria-live="polite">Consultando el padrón…</p><div id="db-resumen"></div><div id="db-lista"></div></div>
   <div class="m-foot"><button type="button" class="btn" id="db-recargar">Actualizar</button><button type="button" class="btn" onclick="closeModal()">Cerrar</button></div>`,'lg');
  el('db-alcance').onchange=e=>{st.alcance=e.target.value;return cargar();};
  el('db-recargar').onclick=()=>cargar();
  return cargar();
 }
 async function cargar(){
  const t=++st.turno,obra=obraActual(),obras=st.alcance==='TODOS'?obrasVisibles():obrasVisibles().filter(o=>o.id===obra?.id);
  const vivo=()=>t===st.turno&&!!el('db-root');
  if(!obras.length&&obra)obras.push(obra);
  el('db-estado').textContent='Consultando el padrón…';el('db-estado').setAttribute('role','status');el('db-resumen').innerHTML='';el('db-lista').innerHTML='';
  try{
   const ws=await leer(obras.map(o=>o.id));if(!vivo())return;
   st.obras=obras;st.filas=lista(ws,obras);pintar(ws.length);
  }catch(e){if(!vivo())return;el('db-estado').textContent='No se pudo consultar el padrón: '+e.message;el('db-estado').setAttribute('role','alert');}
 }
 function pintar(activos){
  const filas=st.filas||[],todos=st.alcance==='TODOS',donde=todos?'tus centros':'este centro';
  el('db-estado').textContent=filas.length?`${filas.length} persona${filas.length===1?'':'s'} de ${activos} activa${activos===1?'':'s'} en ${donde} se dispersa${filas.length===1?'':'n'} a un banco distinto de BBVA.`
   :`Nadie en ${donde} se dispersa a otro banco: todas las transferencias van a BBVA.`;
  el('db-resumen').innerHTML=filas.length?`<div class="db-chips" aria-label="Personas por banco">${porBanco(filas).map(b=>`<span class="db-chip">${escH(b.banco)} · ${b.n}</span>`).join('')}</div>`:'';
  if(!filas.length){el('db-lista').innerHTML='';return;}
  const fila=f=>`<tr><td>${escH(f.nombre)}${f.no_trab!=null?`<div class="fhint">#${escH(f.no_trab)}</div>`:''}</td><td data-k="Contratista">${escH(f.contratista)}</td>
   <td data-k="Banco">${escH(f.banco)}${f.banco_ficha?`<div class="db-nota">La ficha dice ${escH(f.banco_ficha)}</div>`:''}</td><td class="db-num" data-k="Cuenta">${escH(f.cuenta)||'—'}</td><td class="db-num" data-k="CLABE">${escH(f.clabe)||'—'}</td></tr>`;
  let cuerpo='',centro=null;
  for(const f of filas){
   if(todos&&f.obra_id!==centro){centro=f.obra_id;cuerpo+=`<tr class="db-centro"><td colspan="5">${escH(f.centro||'Centro')}</td></tr>`;}
   cuerpo+=fila(f);
  }
  el('db-lista').innerHTML=`<div class="db-tabla"><table><caption class="fhint" style="text-align:left">Ordenado por ${todos?'centro, ':''}contratista y nombre</caption>
   <thead><tr><th scope="col">Trabajador</th><th scope="col">Contratista</th><th scope="col">Banco</th><th scope="col">Cuenta</th><th scope="col">CLABE</th></tr></thead><tbody>${cuerpo}</tbody></table></div>`;
 }
 root.PLATINUM_OTROS_BANCOS=Object.freeze({abrir,lista,seDispersa,otroBanco,bancoDe,porBanco,_estado:st});
})(typeof window!=='undefined'?window:globalThis);
