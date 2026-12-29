/* GUARDAR SIN REPETIR. Un corte de internet puede llegar cuando el servidor ya guardó y sólo se perdió la respuesta. Por eso:
   - un registro nuevo lleva su id desde el primer intento (nuevaOperacion): repetir el guardado nunca crea otro;
   - sin respuesta clara se relee el registro antes de decir que no se guardó o que lo cambió otra persona;
   - lo que se corrigió entre un intento y otro sí queda guardado.
   guardarNuevo y guardarCambio devuelven {data,error,repetido,corregido,ajeno,dudoso}; error.message ya viene en claro. */
/* true si no se sabe qué pasó en el servidor. Un error con código de la base o de la interfaz sí es una respuesta: no se guardó. */
function sinRespuesta(e){
  return !!e&&!String(e.code||'')&&/failed to fetch|fetch failed|networkerror|network request failed|load failed|no hay conexi[oó]n con el servidor|request timeout|gateway time-?out|bad gateway|service unavailable|\babort|<!doctype html|<html[\s>]/i.test(String(e.message??e));
}
function avisoDudoso(que='el cambio'){return `Se cortó la conexión y no sabemos si ${que} ${/^los /.test(que)?'quedaron guardados':/^las /.test(que)?'quedaron guardadas':/^(la|esa|una) /.test(que)?'quedó guardada':'quedó guardado'}. Actualiza y revisa antes de repetirlo.`;}
/* Texto para un guardado que falló: con respuesta del servidor lleva el prefijo; sin respuesta no afirma que no se guardó. */
function textoNoGuardado(e,prefijo='No se guardó: ',que='el cambio'){return sinRespuesta(e)?avisoDudoso(que):prefijo+textoError(e);}
/* Una por ventana de captura, no por clic. */
function nuevaOperacion(){return {id:_uuid(),enviados:[]};}
function mismoValor(a,b){
  if(a===''||a===undefined)a=null;if(b===''||b===undefined)b=null;
  if(a===b)return true;if(a===null||b===null)return false;
  if(typeof a==='object'||typeof b==='object'){
    if(typeof a!==typeof b||Array.isArray(a)!==Array.isArray(b))return false;
    return [...new Set([...Object.keys(a),...Object.keys(b)])].every(k=>mismoValor(a[k],b[k]));
  }
  const x=String(a).trim(),y=String(b).trim();if(x===y)return true;
  if(x&&y&&!/^0\d/.test(x)&&!/^0\d/.test(y)&&Number.isFinite(Number(x))&&Number.isFinite(Number(y)))return Number(x)===Number(y);
  const fecha=/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d/;return fecha.test(x)&&fecha.test(y)&&Date.parse(x.replace(' ','T'))===Date.parse(y.replace(' ','T'));
}
/* ¿La fila guardada ya tiene todo lo que se envió? Las marcas de autor y hora no cuentan. */
function mismoDato(guardado,enviado,ignorar=[]){
  const fuera=new Set(['updated_at','created_at','creado_por','creado_por_email','actualizado_por',...ignorar]);
  return !!guardado&&Object.keys(enviado).every(k=>fuera.has(k)||mismoValor(guardado[k],enviado[k]));
}
async function guardarNuevo(tabla,fila,op,{que='el registro',ignorar=[]}={}){
  const envio={...fila,id:op.id};op.enviados.push(fila);
  const r=await sb.from(tabla).insert(envio).select();
  if(!r?.error)return {data:r?.data||[]};
  if(r.error.code!=='23505'&&!sinRespuesta(r.error))return {error:r.error};
  const q=await sb.from(tabla).select('*').eq('id',op.id).maybeSingle();
  if(q?.error)return {error:{message:avisoDudoso(que)},dudoso:true};
  if(!q?.data)return {error:sinRespuesta(r.error)?{message:'No se guardó porque se cortó la conexión. Vuelve a guardar: no se va a repetir.'}:r.error};
  if(mismoDato(q.data,fila,ignorar))return {data:[q.data],repetido:true};
  // Quedó un intento anterior con otros datos: se corrige con los de ahora. Si no es de un intento propio, no se toca.
  if(!op.enviados.some(x=>mismoDato(q.data,x,ignorar)))return {error:{message:'Otra persona cambió este registro después de que lo guardaste. Actualiza y revísalo antes de corregirlo.'},ajeno:true};
  const c=await guardarCambio(tabla,op.id,fila,q.data.updated_at,{que,ignorar});
  return c.error?c:{...c,corregido:true};
}
/* version: updated_at que se leyó al abrir. Con ella un cambio de otra persona nunca se pisa; sin ella se guarda como antes. */
async function guardarCambio(tabla,id,cambio,version,{que='el cambio',ignorar=[],filtro=null}={}){
  let q=sb.from(tabla).update(cambio).eq('id',id);if(version)q=q.eq('updated_at',version);if(filtro)q=filtro(q);
  const r=await q.select();
  if(!r?.error&&r?.data?.length)return {data:r.data};
  if(r?.error&&!sinRespuesta(r.error))return {error:r.error};
  const l=await sb.from(tabla).select('*').eq('id',id).maybeSingle();
  if(l?.error)return {error:{message:avisoDudoso(que)},dudoso:true};
  if(l?.data&&mismoDato(l.data,cambio,ignorar))return {data:[l.data],repetido:true};
  if(!l?.data)return {error:{message:'Ese registro ya no existe o tu usuario no puede verlo. Actualiza la pantalla.'},ajeno:true,actual:null};
  if(version&&!mismoValor(l.data.updated_at,version))return {error:{message:'Otra persona cambió este registro mientras lo tenías abierto. No se guardó tu cambio: actualiza, revisa lo que cambió y vuelve a capturarlo.'},ajeno:true,actual:l.data};
  if(r?.error)return {error:{message:'No se guardó porque se cortó la conexión. Vuelve a guardar.'},actual:l.data};
  return {error:{message:'No se guardó: el registro cambió, se movió de centro o tu usuario no puede modificarlo. Actualiza la pantalla y revisa.'},actual:l.data};
}
/* Un guardado a la vez: el botón queda ocupado hasta que el servidor responde y su ventana no se puede cerrar mientras tanto,
   para que la respuesta no cierre ni reemplace la ventana de la siguiente captura. */
async function ocupado(boton,hacer,texto='Guardando…'){
  if(!boton||boton.disabled)return;
  const capa=boton.closest?.('.overlay'),antes=boton.textContent,marca=String(Date.now());
  boton.disabled=true;boton.textContent=texto;if(capa?.dataset)capa.dataset.guardando=marca;
  try{return await hacer();}
  finally{boton.disabled=false;boton.textContent=antes;if(capa?.dataset?.guardando===marca)delete capa.dataset.guardando;}
}
function capaGuardando(raiz){return (raiz?.classList?.contains?.('overlay')?[raiz]:[...raiz?.querySelectorAll?.('.overlay')||[]]).find(c=>c.dataset?.guardando)||null;}
