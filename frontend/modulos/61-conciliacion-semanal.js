/* Una lectura por contexto. Sin suscripciones ni temporizadores; las respuestas
   anteriores nunca sustituyen la semana, obra o sesión que está visible.
   Caché por semana (sólo si quien llama la pide): una copia por centro, usuario, semana y cierre, válida mientras la
   firma de sus fuentes no cambie, no lleguen avisos ni escrituras (invalidarCache) y no pasen 30 s (el expediente lleva
   originales y paso que otra sesión puede cambiar sin aviso). La firma se toma al pedir; si la caché se invalida mientras
   la consulta está en curso, la respuesta no se guarda. Cada uso entrega una copia nueva. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.PLATINUM_CONCILIACION_SEMANAL=api;})(typeof window!=='undefined'?window:null,function(){
 'use strict';
 const MAX_CACHE=4,MAX_EDAD_MS=30000;
 const copiar=d=>typeof structuredClone==='function'?structuredClone(d):JSON.parse(JSON.stringify(d));
 function useConciliacionSemanal(cfg){
  let token=0,controller=null,state={loading:false,data:null,error:null,seleccion:null},generacion=0;const cache=new Map();
  const ahora=()=>typeof cfg.ahora==='function'?cfg.ahora():Date.now();
  const vigente=c=>{const now=cfg.context();return c.obra_id===now.obra_id&&c.usuario_id===now.usuario_id&&now.visible!==false;};
  const emitir=()=>cfg.onChange?.(state);
  const clave=(c,semana,cierre)=>[c.obra_id,c.usuario_id,semana??'',cierre??''].join('|');
  function guardar(k,d,firma,desde){cache.delete(k);cache.set(k,{data:copiar(d),firma,desde});while(cache.size>MAX_CACHE)cache.delete(cache.keys().next().value);}
  function invalidarCache(){generacion++;cache.clear();}
  function invalidar(){token++;generacion++;controller?.abort();controller=null;state={loading:false,data:null,error:null,seleccion:null};cache.clear();}
  async function cargar(semana=null,cierre=null,opt={}){
   const c={...cfg.context()};if(!c.obra_id||!c.usuario_id)throw Error('Selecciona un centro con sesión válida');
   if(semana!=null&&(!Number.isInteger(Number(semana))||Number(semana)<1||Number(semana)>53))throw Error('Semana no válida');
   const sem=semana==null?null:Number(semana),k=clave(c,sem,cierre),firmaDe=typeof opt.firma==='function'?opt.firma:null;
   const hit=opt.cache?cache.get(k):null,inicio=ahora();
   if(hit&&hit.data.obra_id===c.obra_id&&inicio-hit.desde>=0&&inicio-hit.desde<MAX_EDAD_MS&&(!firmaDe||firmaDe(hit.data.semana)===hit.firma)){
    controller?.abort();controller=null;++token;const d=copiar(hit.data);
    state={contexto:c,loading:false,data:d,error:null,seleccion:{semana:d.semana,cierre:d.detalle?.cierre?.id||null},desdeCache:true};emitir();return d;
   }
   if(hit)cache.delete(k);
   // Firma de las fuentes al pedir: con semana conocida, la de esa semana; sin ella, una instantánea (opt.instantanea)
   // que da la firma de la semana que devuelva el servidor. Sin firma inicial posible, la respuesta no se guarda.
   const gen=generacion;let firmaInicial=null;
   if(firmaDe){if(sem!=null){const f=firmaDe(sem);firmaInicial=x=>x===sem?f:undefined;}else if(typeof opt.instantanea==='function')firmaInicial=opt.instantanea();}
   controller?.abort();controller=new AbortController();const current=++token;
   const previa=opt.conservar&&state.data?.semana===sem&&state.data?.obra_id===c.obra_id?state.data:null;state={contexto:c,loading:true,data:previa,error:null,seleccion:{semana:sem,cierre}};emitir();
   try{
    const request=cfg.rpc('control_conciliacion_semanal',{p_obra:c.obra_id,p_semana:state.seleccion.semana,p_cierre:cierre});
    const r=await(request.abortSignal?request.abortSignal(controller.signal):request);
    if(current!==token||!vigente(c))return null;
    if(r.error)throw Error(r.error.message||'No se pudo consultar la semana');
    const d=r.data;if(!d||d.obra_id!==c.obra_id||(semana!=null&&d.semana!==sem)||(cierre&&d.detalle?.cierre?.id!==cierre))throw Error('El servidor devolvió otro contexto');
    state={contexto:c,loading:false,data:d,error:null,seleccion:{semana:d.semana,cierre:d.detalle?.cierre?.id||null}};
    if(opt.cache!==undefined&&gen===generacion){const firma=firmaDe?(firmaInicial?firmaInicial(d.semana):undefined):null;
     if(firma!==undefined){guardar(k,d,firma,inicio);if(sem==null&&!cierre)guardar(clave(c,d.semana,null),d,firma,inicio);}}
    emitir();return d;
   }catch(e){if(current!==token||!vigente(c))return null;state={...state,loading:false,data:null,error:e.message||String(e)};emitir();throw e;}
  }
  return Object.freeze({cargar,invalidar,invalidarCache,estado:()=>state});
 }
 return Object.freeze({useConciliacionSemanal});
});
