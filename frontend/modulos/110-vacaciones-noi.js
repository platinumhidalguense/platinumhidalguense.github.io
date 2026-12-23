/* Vacaciones y prima vacacional para NOI (2026-12-23): Excel con la plantilla oficial «Vacaciones» de Aspel NOI 11, que se importa en
   Nómina > Vacaciones > Importar vacaciones. Se genera desde la misma ventana que las faltas (109). Sólo lectura: no cambia
   vacaciones, primas, sueldos ni cierres.
   Regla de la empresa: la prima se paga al tomar las vacaciones, el 25 % de los días disfrutados (art. 80 LFT), con la nómina en que
   se disfrutan. NOI guarda un movimiento por trabajador y fecha de disfrute. Por eso sale un renglón por día: aunque cambien las fechas,
   una falta o la antigüedad, importar de nuevo actualiza cada día sin duplicarlo. Lo que aquí se quitó hay que borrarlo allá.
   También comprueba, con los recibos XML archivados, que el número de la ficha sea el que usa NOI: el Excel sólo identifica por número. */
(function(root){
 'use strict';
 const HOJA='Vacaciones',PRIMA=0.25;
 // Registros de la misma tabla que ocupan el día completo. El permiso con goce no: puede ser de horas (lactancia).
 const OCUPA=Object.freeze({INCAPACIDAD:'INCAPACIDAD','PERMISO SIN GOCE':'PERMISO'});
 // Encabezados y orden exactos de la plantilla (el de antigüedad lleva un espacio al final).
 const COLUMNAS=Object.freeze([['clave','Clave trabajador',11],['antiguedad','Antigüedad ',11],['desde','Fecha de disfrute',12],['dias','Días de disfrute',10],
  ['pago','Fecha de pago de PV',12],['prima','Días de Prima Vacacional',13]].map(Object.freeze));
 const MOTIVOS=Object.freeze({
  SIN_FICHA:'No se encontró su ficha (papelera o sin acceso)',
  OTRO_CENTRO:'Ahora está en otro centro, con otro número. Captúralas a mano en el centro que le pagó esos días',
  DE_OTRO_CENTRO:'Se registraron en su centro anterior. Captúralas a mano sólo si este centro le paga esos días',
  SIN_NUMERO:'La ficha no tiene número de trabajador',
  PERIODICIDAD:'Su nómina no es de este tipo (semanal o quincenal). Elige la que le toca',
  NUMERO_REPETIDO:'Su número de trabajador lo tiene otra persona de esta nómina',
  NUMERO_NOI:'En NOI tiene otro número en esta nómina. Corrige su ficha o, si cambió después, captúrala a mano',
  NUMERO_AJENO:'NOI usa ese número para otra persona. Corrige el de su ficha y presiona «Actualizar»',
  FUERA_DE_CONTRATO:'Fecha anterior a su ingreso',
  BAJA:'Posterior a su baja. Si ya estaba en NOI, bórrala allá',
  REINGRESO:'De antes de su reingreso. Captúralas a mano en NOI con su antigüedad anterior',
  SIN_ANIO:'Adelantadas: aún no cumple un año y NOI no las acepta. Su prima se paga con un movimiento a la nómina',
  EXCEDE:'Rebasa los días que le tocan por su antigüedad y NOI no los acepta. Si ya estaba en NOI, bórrala allá',
  DIAS:'Los días registrados no son los laborables de esas fechas. Quita el registro y captúralo de nuevo',
  SIN_FECHAS:'Vino del control de vacaciones con un total de días, sin sus fechas',
  DUPLICADA:'Está registrada dos veces y se descuenta doble de su saldo. Quita uno de los registros',
  EN_OTRO_CENTRO:'También está registrada en su centro anterior. Aquí ya va una vez: no quites la de este centro',
  FALTA:'Ese día también tiene falta. Deja sólo una de las dos',
  INCAPACIDAD:'Ese día también tiene incapacidad. Deja sólo una de las dos',
  PERMISO:'Ese día también tiene permiso sin goce. Deja sólo uno de los dos',
  ANULADA:'Se quitó en la plataforma. Si ya estaba en NOI, bórrala allá'
 });
 const iso=v=>v==null?'':String(v).slice(0,10);
 const dia=(f,n)=>{const d=new Date(f+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
 const esDomingo=f=>new Date(f+'T00:00:00Z').getUTCDay()===0;
 const ingreso=w=>iso(w?.fecha_reingreso||w?.fecha_alta);
 const cumplidos=(ini,f)=>!ini||f<ini?0:Number(f.slice(0,4))-Number(ini.slice(0,4))-(f.slice(5)<ini.slice(5)?1:0);
 const dias=(a,b)=>{const r=[];for(let f=a;f&&b&&f<=b;f=dia(f,1))r.push(f);return r;};

 /* ---------------- Núcleo puro (sin DOM ni red) ---------------- */
 /* vacaciones: registros del último año de cada persona (activos y quitados), con sus incapacidades y permisos. ocupados: Map
    'id|fecha' → 'FALTA' o 'INCAPACIDAD'. Un renglón por día laborable: domingos y descansos obligatorios no cuentan. */
 function construir({obraId,semana,vacaciones=[],fichas=[],ocupados=new Map(),festivo=()=>false,derecho=a=>diasVacaciones(a)}){
  const F=root.PLATINUM_FALTAS_NOI,ficha=new Map(fichas.map(w=>[w.id,w])),filas=[],excluidas=[],personas=new Map(),propios=new Map();
  const enNomina=f=>f>=semana.desde&&f<=semana.hasta;
  for(const v of vacaciones){
   const d=iso(v.fecha_inicio),h=iso(v.fecha_fin);if(!d||!h||h<d)continue;
   if(v.tipo&&v.tipo!=='VACACIONES'){if(OCUPA[v.tipo]&&v.activo!==false)for(const f of dias(d,h))if(enNomina(f)&&propios.get(v.trabajador_id+'|'+f)!=='INCAPACIDAD')propios.set(v.trabajador_id+'|'+f,OCUPA[v.tipo]);continue;}
   const laborables=dias(d,h).filter(f=>!esDomingo(f)&&!festivo(f)),importada=v.origen==='IMPORTACION'||/^IMPORTADO CONTROL VACACIONES/.test(v.notas||'');
   if(!personas.has(v.trabajador_id))personas.set(v.trabajador_id,[]);
   personas.get(v.trabajador_id).push({v,d,h,laborables,importada,activa:v.activo!==false,ajena:!!v.obra_id&&v.obra_id!==obraId,exacta:!importada&&Number(v.dias)===laborables.length});
  }
  for(const [id,regs] of personas){
   if(!regs.some(r=>r.h>=semana.desde&&r.d<=semana.hasta))continue;
   const w=ficha.get(id),re=iso(w?.fecha_reingreso),inicio=f=>re&&f>=re?re:iso(w?.fecha_alta)||re,no=F.impedimento(w,obraId,semana),persona={trabajador_id:id,nombre:F.nombreDe(w)||'Sin ficha',no:w?.no_trab??null,clase:'VACACIONES',concepto:'Vacaciones'};
   const fuera=(r,xs,motivo)=>{for(const t of tramos(xs))excluidas.push({...persona,desde:t[0],hasta:t[t.length-1],motivo,creada:r.v.created_at||null});};
   // Cada día cuenta una vez: gana el registro de este centro. Lo que no se puede fechar por día cuenta como total.
   const mapa=new Map(),cargos=[],vigentes=new Set(regs.filter(r=>r.activa&&!r.ajena&&!r.importada).flatMap(r=>r.laborables));
   for(const r of regs.filter(r=>r.activa).sort((a,b)=>b.exacta-a.exacta||a.ajena-b.ajena||a.d.localeCompare(b.d)||String(a.v.created_at||'').localeCompare(String(b.v.created_at||'')))){
    const suyos=r.laborables.filter(enNomina);
    if(!r.exacta){
     const n=Math.max(0,Number(r.v.dias)||0),ver=suyos.length||r.laborables.length||!n?suyos:dias(r.d,r.h).filter(enNomina);// sólo domingo o descanso: también se dice
     cargos.push({f:r.d,n});
     if(ver.length)fuera(r,ver,no||(r.importada?'SIN_FECHAS':r.ajena?'DE_OTRO_CENTRO':'DIAS'));
     continue;
    }
    fuera(r,suyos.filter(f=>mapa.has(f)),r.ajena?'EN_OTRO_CENTRO':'DUPLICADA');
    for(const f of r.laborables)if(!mapa.has(f)){mapa.set(f,r);cargos.push({f,n:1,r});}
   }
   const usados=new Map(),validos=new Map(),detenidos=new Map();
   for(const c of cargos.sort((a,b)=>a.f.localeCompare(b.f))){
    const ini=inicio(c.f),a=cumplidos(ini,c.f),total=(usados.get(ini+a)||0)+c.n;usados.set(ini+a,total);
    if(!c.r||!enNomina(c.f))continue;
    const motivo=no||(c.r.ajena?'DE_OTRO_CENTRO':!F.contratado(w,c.f)?(iso(w.fecha_baja)&&c.f>iso(w.fecha_baja)?'BAJA':'FUERA_DE_CONTRATO'):ocupados.get(id+'|'+c.f)||propios.get(id+'|'+c.f)||(re&&c.f<re?'REINGRESO':a<1?'SIN_ANIO':total>derecho(a)?'EXCEDE':null));
    const m=motivo?detenidos:validos,k=motivo?motivo+'|'+c.r.v.id:a+'|'+c.r.v.id;
    if(!m.has(k))m.set(k,{r:c.r,a,motivo,xs:[]});m.get(k).xs.push(c.f);
   }
   for(const {r,xs,motivo} of detenidos.values())fuera(r,xs,motivo);
   for(const {r,a,xs} of validos.values())for(const f of xs)
    filas.push({...persona,clave:Number(w.no_trab),antiguedad:a,desde:f,hasta:f,dias:1,pago:semana.hasta,prima:PRIMA,creada:r.v.created_at||null});
   // Quitada en la plataforma: sólo importa si pudo llegar a NOI y ningún registro vigente ocupa ese día.
   if(!no){
    const vistos=new Set();
    for(const r of regs)if(!r.activa&&!r.ajena&&!r.importada){
     const xs=r.laborables.filter(f=>enNomina(f)&&!vigentes.has(f)&&!vistos.has(f)&&cumplidos(iso(w.fecha_alta)||re,f)>0);// adelantada desde su alta: NOI nunca la aceptó
     xs.forEach(f=>vistos.add(f));fuera(r,xs,'ANULADA');
    }
   }
  }
  return F.separarRepetidas({filas,excluidas});
 }
 /* Días seguidos de calendario, para mostrar juntos los que no van. */
 function tramos(xs){
  const r=[];for(const f of [...xs].sort()){const u=r[r.length-1];if(u&&dia(u[u.length-1],1)===f)u.push(f);else r.push([f]);}
  return r;
 }
 function resumen(filas){return {renglones:filas.length,personas:new Set(filas.map(x=>x.trabajador_id)).size,dias:filas.reduce((s,x)=>s+x.dias,0),prima:filas.reduce((s,x)=>s+x.prima,0)};}

 /* Lo que dicen los recibos timbrados por NOI: con qué número y con qué fecha de alta tiene a cada persona. archivos: los del centro,
    del periodo más reciente al más antiguo. corte: último día de la nómina; un reingreso posterior aún no cuenta en ella. */
 function evidencia(archivos,fichas=[],corte='9999-12-31'){
  const ficha=new Map(fichas.map(w=>[w.id,w])),de=new Map(),dueno=new Map(),vistos=new Set();let desfase=false;
  for(const a of archivos){
   const d=a?.datos||{},numero=Number(d.numero_empleado_documento);
   if(a?.formato!=='XML'||!a.documento_id||!a.trabajador_id||!Number.isInteger(numero)||numero<1)continue;
   const w=ficha.get(a.trabajador_id),hasta=iso(d.hasta),previo=d.resultado?.numero;
   const re=iso(w?.fecha_reingreso)<=corte?iso(w?.fecha_reingreso):'',inicia=re||iso(w?.fecha_alta),alta=iso(d.ciclo_inicio_documento);
   // Finiquito del ciclo anterior pagado después de su reingreso: trae el número con el que se fue.
   if(re&&['FINIQUITO','MIXTO'].includes(d.concepto)&&alta&&alta<re)continue;
   if(previo!=null&&previo!==''&&Number(previo)!==numero)desfase=true;
   // De cada persona cuenta sólo su recibo más reciente: NOI pudo cambiarle el número y dejar libre el anterior.
   if(!vistos.has(a.trabajador_id)&&!dueno.has(numero))dueno.set(numero,{id:a.trabajador_id,hasta});
   vistos.add(a.trabajador_id);
   // Un recibo de antes de su reingreso puede traer el número del ciclo anterior.
   if(!de.has(a.trabajador_id)&&!(inicia&&hasta<inicia))de.set(a.trabajador_id,{numero,alta,hasta});
  }
  return {de,dueno,desfase};
 }
 function cotejar({filas,excluidas},ev){
  const van=[],no=[...excluidas],sinRecibo=new Map();
  for(const x of filas){
   const r=ev.de.get(x.trabajador_id),dueno=ev.dueno.get(x.clave);
   if(r&&r.numero!==x.clave)no.push({...x,motivo:'NUMERO_NOI',numeroNoi:r.numero});
   else if(dueno&&dueno.id!==x.trabajador_id&&(!r||dueno.hasta>r.hasta))no.push({...x,motivo:'NUMERO_AJENO'});
   else{van.push(x);if(!r)sinRecibo.set(x.trabajador_id,{clave:x.clave,nombre:x.nombre});}
  }
  return {filas:van,excluidas:no.sort((a,b)=>(a.clave??a.no??0)-(b.clave??b.no??0)||a.nombre.localeCompare(b.nombre,'es')||a.desde.localeCompare(b.desde)),sinRecibo:[...sinRecibo.values()]};
 }
 /* NOI calcula la antigüedad con su propia fecha de alta: si le da otros años, puede rechazar las vacaciones. */
 function altasDistintas(filas,fichas,ev){
  const ficha=new Map(fichas.map(w=>[w.id,w])),r=new Map();
  for(const x of filas){const e=ev.de.get(x.trabajador_id);if(e?.alta&&cumplidos(e.alta,x.desde)!==x.antiguedad&&!r.has(x.trabajador_id))r.set(x.trabajador_id,{clave:x.clave,nombre:x.nombre,noi:e.alta,ficha:ingreso(ficha.get(x.trabajador_id))});}
  return [...r.values()];
 }
 /* Primas que alguien ya registró como pagadas del mismo año de servicio (periodo = año en que vencen esas vacaciones). */
 function primasPagadas(filas,fichas,pagos=[]){
  const ficha=new Map(fichas.map(w=>[w.id,w])),r=new Map();
  for(const x of filas){
   const vence=Number(ingreso(ficha.get(x.trabajador_id)).slice(0,4))+x.antiguedad+1,p=pagos.filter(p=>p.activo!==false&&p.trabajador_id===x.trabajador_id&&Number(p.periodo)===vence);
   if(p.length)r.set(x.trabajador_id,{clave:x.clave,nombre:x.nombre,fechas:p.map(y=>iso(y.fecha_pago)).filter(Boolean).sort()});
  }
  return [...r.values()];
 }
 function libro(X,filas){return root.PLATINUM_FALTAS_NOI.hoja(X,HOJA,COLUMNAS,filas,{desde:'dd/mm/yyyy',pago:'dd/mm/yyyy',prima:'0.00'});}

 /* ---------------- Lecturas (sólo lectura) ---------------- */
 /* Un año hacia atrás: hace falta para saber cuántos días lleva del que le toca. */
 async function leer(consulta,obra,semana){
  const base=(q,mas='')=>q.select('id,trabajador_id,obra_id,tipo,fecha_inicio,fecha_fin,dias,notas,origen,activo,created_at'+mas).in('tipo',['VACACIONES',...Object.keys(OCUPA)]).lte('fecha_inicio',semana.hasta).gte('fecha_fin',dia(semana.desde,-366));
  const [propias,previas]=await Promise.all([
   consulta('vacaciones','vacaciones',q=>base(q).eq('obra_id',obra.id)),
   consulta('vacaciones','vacacionesprevias',q=>base(q,',trabajadores!inner(obra_id)').eq('trabajadores.obra_id',obra.id).neq('obra_id',obra.id))
  ]);
  const filas=[...propias,...previas],ids=[...new Set(filas.filter(v=>v.tipo==='VACACIONES'&&iso(v.fecha_fin)>=semana.desde).map(v=>v.trabajador_id))];
  const pagos=ids.length?await consulta('prima_pagos','primas',q=>q.select('id,trabajador_id,periodo,fecha_pago,activo').in('trabajador_id',ids)).catch(()=>null):[];
  return {vacaciones:filas.filter(v=>ids.includes(v.trabajador_id)),ids,pagos};
 }
 /* Recibos del centro, de la nómina elegida hacia atrás, hasta ubicar a todas las personas del archivo (tres nóminas con recibos como
    máximo). Si alguien aún no tiene recibo se leen las tres: su número puede ser de otra persona que no cobró en la última. */
 async function leerRecibos(obra,semanas,semana,personas,sigue=()=>true){
  const per=s=>s.periodicidad||'SEMANAL',previas=semanas.filter(s=>s.hasta<=semana.hasta&&per(s)===per(semana)).sort((a,b)=>b.hasta.localeCompare(a.hasta)).slice(0,6),archivos=[];let con=0,error=null;
  for(const p of previas){
   const de=evidencia(archivos,personas,semana.hasta).de;
   if(con>2||con&&personas.every(w=>de.has(w.id)))break;
   const contexto={empresa_codigo:obra.empresa_codigo,anio:p.ejercicio,periodicidad:per(p),semana:p.clave,mes:null,quincena:null,...(p.documentado?{periodo_id:String(p.id).slice(2)}:{})};
   const r=await sb.rpc('control_archivo_recibos',{p_accion:'CONTEXTO',p_datos:{modo_archivo:'INDEPENDIENTE',obra_id:obra.id,contexto}});
   if(!sigue())return null;
   if(r.error){error=r.error.message||'sin respuesta';break;}
   const suyos=(r.data?.archivos||[]).filter(a=>a.formato==='XML'&&a.documento_id&&a.trabajador_id&&a.datos?.numero_empleado_documento);
   // Baja y reingreso en la misma nómina: primero los del ciclo más reciente, sin importar en qué orden se subieron.
   if(suyos.length){con++;archivos.push(...suyos.sort((a,b)=>iso(b.datos.ciclo_inicio_documento).localeCompare(iso(a.datos.ciclo_inicio_documento))));}
  }
  return {...evidencia(archivos,personas,semana.hasta),error,periodos:con};
 }
 root.PLATINUM_VACACIONES_NOI=Object.freeze({HOJA,COLUMNAS,MOTIVOS,construir,resumen,evidencia,cotejar,altasDistintas,primasPagadas,cumplidos,libro,leer,leerRecibos});
})(typeof window!=='undefined'?window:globalThis);
