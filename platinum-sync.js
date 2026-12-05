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
     Al cambiar de centro, enfocar() recrea el canal con los filtros del nuevo centro antes de leerlo; ese primer
     SUBSCRIBED no relee nada (la lectura del centro es posterior). Una reconexión del mismo canal sí relee. */
  function connect(options){
    let active=true,transport='connecting',dataState='fresh',online=0,subscribed=false,lastFocus=0,channel=null,obraCanal=null;
    const state=()=>{if(active)options.onStatus({transport,dataState,online});};
    const queue=createQueue({
      canRefresh:options.canRefresh,refresh:options.refresh,
      onState:s=>{dataState=s;state();},onDeferred:options.onDeferred,
      setTimer:options.setTimer,clearTimer:options.clearTimer,delay:options.delay??(options.apply?80:1200),minInterval:options.minInterval??0,now:options.now
    });
    function crear(enfocado){
      const obra=options.getObraId?.()||null,ch=options.client.channel('platinum-rt',{config:{presence:{key:options.userId}}});
      const meta={enfocado,primera:true,sinConexion:enfocado&&transport!=='connected',listo:null,resolver:null};
      meta.listo=new Promise(r=>{meta.resolver=r;});
      channel=ch;obraCanal=obra;
      const recibir=table=>payload=>{
        if(!active||channel!==ch)return;
        const event={...payload,table};
        if(options.apply?.(event))return;
        if(relevant(event,options.getObraId()))queue.request(false,table);
      };
      for(const table of options.apply?[...SOURCES,'incidencias_empleados']:SOURCES){
        const filtros=obra&&options.filtros?options.filtros(table,obra):null;
        if(!Array.isArray(filtros)||!filtros.length){ch.on('postgres_changes',{event:'*',schema:'public',table},recibir(table));continue;}
        for(const filter of filtros)ch.on('postgres_changes',{event:'*',schema:'public',table,filter},recibir(table));
        ch.on('postgres_changes',{event:'DELETE',schema:'public',table},recibir(table));
      }
      ch.on('presence',{event:'sync'},()=>{
        if(!active||channel!==ch)return;
        try{online=Object.keys(ch.presenceState()).length;state();}catch(e){}
      }).subscribe(async status=>{
        if(!active||channel!==ch)return;
        if(status==='SUBSCRIBED'){
          transport='connected';state();
          // No publicar correos ni nombres en el canal compartido de presencia.
          try{await ch.track({online:true});}catch(e){}
          const primera=meta.primera;meta.primera=false;meta.resolver();
          if(primera&&meta.enfocado&&!meta.sinConexion){subscribed=true;return;}
          if(subscribed&&!primera||primera&&meta.sinConexion)options.onReconnect?.();
          if(subscribed||options.apply&&options.getObraId())queue.request();
          subscribed=true;
        }else if(['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(status)){
          transport='offline';state();meta.resolver();
        }
      });
      return meta;
    }
    let actual=crear(false);
    function enfocar(espera=1000){
      if(!active)return Promise.resolve(false);
      const obra=options.getObraId?.()||null;
      if(obra===obraCanal)return actual.listo.then(()=>true);
      const previo=channel,conectado=transport==='connected';
      actual=crear(true);
      const leaving=options.client.removeChannel(previo);if(leaving?.catch)leaving.catch(()=>{});
      // Sin conexión no se espera: la primera suscripción del canal nuevo relee al llegar.
      if(!conectado)return Promise.resolve(false);
      const t=options.setTimer||setTimeout;
      return Promise.race([actual.listo.then(()=>true),new Promise(r=>t(()=>r(false),espera))]);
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
        const leaving=options.client.removeChannel(channel);
        if(leaving?.catch)leaving.catch(()=>{});
      }
    });
  }
  root.PLATINUM_SYNC=Object.freeze({version:'2026-12-05.1',sources:SOURCES,createQueue,relevant,connect});
})(typeof window==='undefined'?globalThis:window);
