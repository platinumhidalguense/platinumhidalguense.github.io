/* PLATINUM OS · sincronización de lectura. Sin reglas de nómina ni escrituras.
   Las filas de Realtime respetan RLS. Las lecturas se reservan para reconexión,
   actualización manual y vistas que dependen de un resultado del servidor. */
(function(root){
  'use strict';
  const SOURCES=Object.freeze([
    'trabajadores','cheques','obras','descuentos','documentos','vacaciones',
    'actas','nom035','pagos','prima_pagos','cuadrillas','diferenciales',
    'bloques_cheques','control_cierres_nomina','control_conciliacion_noi',
    'control_altas_bajas_cortas','control_finiquitos_transferencia','control_eventos_integracion'
  ]);
  function createQueue(options){
    const later=options.setTimer||setTimeout,cancel=options.clearTimer||clearTimeout,now=options.now||Date.now;
    let timer=null,running=false,dirty=false,stopped=false,deferred=false,lastEnded=-Infinity,urgent=false,full=false;
    const pendingSources=new Set();
    const state=s=>{if(options.onState)options.onState(s);};
    function request(immediate=false,source=null){
      if(stopped)return;
      // Sólo nombres de fuente, nunca filas ni importes recibidos por Realtime.
      if(typeof source==='string'&&SOURCES.includes(source))pendingSources.add(source);
      else full=true;
      dirty=true;urgent=urgent||immediate===true;
      if(running)return;
      // Ventana fija: una importación continua no reinicia el reloj sin fin.
      if(timer!==null){if(!urgent)return;cancel(timer);}
      const wait=urgent?0:Math.max(options.delay??600,(options.minInterval??0)-(now()-lastEnded));
      timer=later(drain,wait);
    }
    async function drain(){
      timer=null;
      if(stopped||running||!dirty)return;
      if(!options.canRefresh()){
        deferred=true;state('pending');
        if(options.onDeferred)options.onDeferred();
        return;
      }
      const sources=full?null:[...pendingSources];
      full=false;pendingSources.clear();
      deferred=false;dirty=false;urgent=false;running=true;state('loading');
      try{
        const ok=await options.refresh({sources});
        // Un fallo o una captura abierta invalida la reutilización: el próximo
        // intento será completo. No repetir automáticamente sin límite.
        if(ok!==true)full=true;
        if(ok==='pending')deferred=true;
        if(!stopped)state(ok===true?'fresh':ok==='pending'?'pending':'error');
      }catch(e){full=true;if(!stopped)state('error');}
      finally{
        running=false;lastEnded=now();
        if(dirty&&!stopped)request(false,pendingSources.values().next().value);
      }
    }
    return Object.freeze({request,
      resume(){if(deferred||dirty)request(false,pendingSources.values().next().value);},
      stop(){stopped=true;dirty=false;full=false;pendingSources.clear();if(timer!==null)cancel(timer);timer=null;},
      inspect:()=>({running,dirty,deferred,stopped})
    });
  }
  function relevant(payload,obraId){
    if(payload?.table==='obras')return true;
    if(!obraId)return false;
    // DELETE puede contener sólo la PK. No inferir a qué obra pertenecía:
    // invalidar y releer sólo el alcance seleccionado, nunca trasladar filas.
    const ids=[payload?.new?.obra_id,payload?.old?.obra_id].filter(Boolean);
    return !ids.length||ids.includes(obraId);
  }
  /* Filtros por obra (2026-12-05). `options.filtros(tabla,obra)` devuelve los filtros Realtime de esa tabla o null
     (sin filtro). Con filtro se agrega además DELETE sin filtro: un borrado sólo trae la llave y no puede filtrarse.
     Con filtros, los cambios van en un canal propio por centro con nombre único ('platinum-rt-datos:<centro>:<n>'):
     realtime-js devuelve el canal existente cuando se repite un nombre y no admite agregar postgres_changes a un canal
     ya unido. La presencia («en línea») queda en el canal compartido 'platinum-rt', que no cambia con el centro.
     enfocar() crea el canal del nuevo centro antes de leerlo y retira el anterior; su primer SUBSCRIBED no relee
     (la lectura del centro es posterior), salvo que la espera se haya agotado o no hubiera conexión: entonces relee
     como una reconexión. Un error al crear el canal nunca impide abrir el centro: Realtime queda «sin conexión». */
  function connect(options){
    let active=true,transport='connecting',dataState='fresh',online=0,subscribed=false,lastFocus=0,channel=null,obraCanal=null,secuencia=0,presencia=null;
    const porCentro=typeof options.filtros==='function';
    const state=()=>{if(active)options.onStatus({transport,dataState,online});};
    const queue=createQueue({
      canRefresh:options.canRefresh,refresh:options.refresh,
      onState:s=>{dataState=s;state();},onDeferred:options.onDeferred,
      setTimer:options.setTimer,clearTimer:options.clearTimer,delay:options.delay??(options.apply?80:1200),minInterval:options.minInterval??0,now:options.now
    });
    const retirar=ch=>{if(!ch)return;try{const leaving=options.client.removeChannel(ch);if(leaving?.catch)leaving.catch(()=>{});}catch(e){}};
    const contar=ch=>()=>{
      if(!active||(porCentro?presencia:channel)!==ch)return;
      try{online=Object.keys(ch.presenceState()).length;state();}catch(e){}
    };
    function crearPresencia(){
      try{
        const ch=options.client.channel('platinum-rt',{config:{presence:{key:options.userId}}});
        presencia=ch;
        ch.on('presence',{event:'sync'},contar(ch)).subscribe(async status=>{
          // No publicar correos ni nombres en el canal compartido de presencia.
          if(active&&presencia===ch&&status==='SUBSCRIBED'){try{await ch.track({online:true});}catch(e){}}
        });
      }catch(e){presencia=null;}
    }
    function crear(enfocado){
      const obra=options.getObraId?.()||null;
      const meta={enfocado,primera:true,sinConexion:enfocado&&transport!=='connected',agotado:false,listo:null,resolver:null};
      meta.listo=new Promise(r=>{meta.resolver=r;});
      const ch=options.client.channel(porCentro?'platinum-rt-datos:'+(obra||'empresa')+':'+(++secuencia):'platinum-rt',porCentro?{config:{}}:{config:{presence:{key:options.userId}}});
      channel=ch;obraCanal=obra;
      try{
        const recibir=table=>payload=>{
          if(!active||channel!==ch)return;
          const event={...payload,table};
          if(options.apply?.(event))return;
          if(relevant(event,options.getObraId()))queue.request(false,table);
        };
        for(const table of options.apply?[...SOURCES,'incidencias_empleados']:SOURCES){
          const filtros=obra&&porCentro?options.filtros(table,obra):null;
          if(!Array.isArray(filtros)||!filtros.length){ch.on('postgres_changes',{event:'*',schema:'public',table},recibir(table));continue;}
          for(const filter of filtros)ch.on('postgres_changes',{event:'*',schema:'public',table,filter},recibir(table));
          ch.on('postgres_changes',{event:'DELETE',schema:'public',table},recibir(table));
        }
        if(!porCentro)ch.on('presence',{event:'sync'},contar(ch));
        ch.subscribe(async status=>{
          if(!active||channel!==ch)return;
          if(status==='SUBSCRIBED'){
            transport='connected';state();
            // No publicar correos ni nombres en el canal compartido de presencia.
            if(!porCentro){try{await ch.track({online:true});}catch(e){}}
            const primera=meta.primera;meta.primera=false;meta.resolver();
            if(primera&&meta.enfocado&&!meta.sinConexion&&!meta.agotado){subscribed=true;return;}
            if(subscribed&&!primera||primera&&(meta.sinConexion||meta.agotado))options.onReconnect?.();
            if(subscribed||options.apply&&options.getObraId())queue.request();
            subscribed=true;
          }else if(['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(status)){
            // Un error antes del primer SUBSCRIBED deja un hueco sin suscripción: la unión posterior relee como reconexión.
            if(meta.primera)meta.sinConexion=true;
            transport='offline';state();meta.resolver();
          }
        });
      }catch(e){
        // Sin canal válido el centro se abre igual; el aviso queda en el estado «sin conexión en vivo».
        if(channel===ch)channel=null;retirar(ch);
        transport='offline';state();meta.resolver();
        if(typeof console!=='undefined')console.warn('Realtime sin canal para el centro: '+(e?.message||e));
      }
      return meta;
    }
    if(porCentro)crearPresencia();
    let actual=crear(false);
    function esperarUnion(meta,espera){
      if(!meta.primera)return Promise.resolve(true);
      const t=options.setTimer||setTimeout;
      return Promise.race([meta.listo.then(()=>true),new Promise(r=>t(()=>{if(meta.primera)meta.agotado=true;r(false);},espera))]);
    }
    function enfocar(espera=1000){
      try{
        if(!active)return Promise.resolve(false);
        const obra=options.getObraId?.()||null;
        // Mismo centro con su canal aún uniéndose: misma espera acotada; si se agota, el SUBSCRIBED tardío relee.
        if(obra===obraCanal&&channel)return esperarUnion(actual,espera);
        const previo=channel,conectado=transport==='connected';
        actual=crear(true);
        if(previo&&previo!==channel)retirar(previo);
        // Sin conexión no se espera: la primera suscripción del canal nuevo relee al llegar.
        if(!conectado||!channel)return Promise.resolve(false);
        return esperarUnion(actual,espera);
      }catch(e){return Promise.resolve(false);}
    }
    const focus=()=>{
      const now=(options.now||Date.now)();
      if(!active||!options.getObraId()||options.document?.visibilityState==='hidden'||now-lastFocus<30000)return;
      lastFocus=now;queue.request();
    };
    // La aplicación con deltas no relee por foco ni visibilidad. El socket
    // conserva el flujo y SUBSCRIBED tras reconexión recupera cambios perdidos.
    if(!options.apply){options.window?.addEventListener('focus',focus);options.document?.addEventListener('visibilitychange',focus);}
    state();
    return Object.freeze({get channel(){return channel;},request:queue.request,resume:queue.resume,enfocar,
      stop(){
        if(!active)return;active=false;queue.stop();
        if(!options.apply){options.window?.removeEventListener('focus',focus);options.document?.removeEventListener('visibilitychange',focus);}
        retirar(channel);if(presencia)retirar(presencia);
      }
    });
  }
  root.PLATINUM_SYNC=Object.freeze({version:'2026-12-05.1',sources:SOURCES,createQueue,relevant,connect});
})(typeof window==='undefined'?globalThis:window);
