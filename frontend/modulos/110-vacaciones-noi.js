/* Vacaciones y prima vacacional para NOI (2026-12-23): Excel con la plantilla oficial «Vacaciones» de Aspel NOI 11, que se importa en
   Nómina > Vacaciones > Importar vacaciones. Se genera desde la misma ventana que las faltas (109). Sólo lectura: no cambia
   vacaciones, primas, sueldos ni cierres.
   Regla de la empresa (23/12/2026): la prima no se paga al tomar cada día. Los renglones van con prima 0 hasta que la persona llega al
   80 % de los días de su año de servicio (10 de 12, 18 de 22); ese día lleva la del año completo, el 25 % de todos sus días (art. 80
   LFT). Quien va a cumplir otro año sin haber llegado no sale solo en el archivo: se avisa, porque su prima se debe igual.
   NOI guarda un movimiento por trabajador y fecha de disfrute. Por eso sale un renglón por día: aunque cambien las fechas, una falta o
   la antigüedad, cada día se corrige en NOI con «Actualizar información». Lo que aquí se quitó hay que borrarlo allá.
   También comprueba, con los recibos XML archivados, que el número de la ficha sea el que usa NOI: el Excel sólo identifica por número. */
(function(root){
 'use strict';
 const HOJA='Vacaciones',PRIMA=0.25,AVISO=60;// AVISO: días antes y después de cumplir otro año en que se dice que falta su prima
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
  SIN_ANIO:'Adelantadas: aún no cumple un año y NOI no las acepta',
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
 // Fecha en que cumple n años de servicio (29 de febrero: el 1 de marzo de los años no bisiestos, igual que en «cumplidos»).
 const aniversario=(ini,n)=>{const [y,m,d]=ini.split('-').map(Number);return new Date(Date.UTC(y+n,m-1,d)).toISOString().slice(0,10);};
 const limite=derecho=>Math.ceil(derecho*4/5);// 80 % de los días del año, hacia arriba
 const inicioEn=(w,f)=>{const re=iso(w?.fecha_reingreso);return re&&f>=re?re:iso(w?.fecha_alta)||re;};// su ciclo vigente ese día
 /* Ciclos de trabajo de la ficha: el que terminó antes de su reingreso y el actual. fin: su baja; incierto: no se sabe cuándo terminó,
    así que no se afirma que se le deba una prima. */
 const ciclos=w=>{
  const alta=iso(w.fecha_alta),re=iso(w.fecha_reingreso),baja=iso(w.fecha_baja),esBaja=w.estatus==='BAJA',previa=!!re&&!!baja&&baja<re,r=[];
  if(re&&alta&&alta<re)r.push({ini:alta,fin:previa?baja:'',ultimo:previa?baja:dia(re,-1),incierto:!previa});
  if(re||alta)r.push({ini:re||alta,fin:esBaja&&!previa?baja:'',ultimo:esBaja&&!previa&&baja||'9999-12-31',incierto:esBaja&&(!baja||previa)});
  return r;
 };

 /* ---------------- Núcleo puro (sin DOM ni red) ---------------- */
 const registro=(v,obraId,festivo)=>{
  const d=iso(v.fecha_inicio),h=iso(v.fecha_fin),laborables=dias(d,h).filter(f=>!esDomingo(f)&&!festivo(f)),importada=v.origen==='IMPORTACION'||/^IMPORTADO CONTROL VACACIONES/.test(v.notas||'');
  const anterior=!!v.ficha_origen&&v.ficha_origen!==v.trabajador_id;// de su registro anterior: cuenta, pero ese registro va en el archivo con su propio número
  return {v,d,h,laborables,importada,anterior,activa:v.activo!==false,ajena:anterior||!!v.obra_id&&v.obra_id!==obraId,exacta:!importada&&Number(v.dias)===laborables.length};
 };
 /* Cuenta única de los días de una persona. Cada día vale una vez y gana el registro de este centro; lo que no se puede fechar por día
    cuenta como total en su primera fecha. Devuelve los días en orden, con lo que llevaba, y por año de servicio: días con derecho,
    límite, usados y el día en que llegó al límite. visto(r, días repetidos | null si el registro no se puede fechar). libre(fecha): el día
    sí fue de vacaciones; con falta, incapacidad, permiso o baja no acerca a nadie a su prima. */
 function contar(w,regs,derecho,visto=()=>{},libre=()=>true){
  const mapa=new Set(),cargos=[],anios=new Map();
  for(const r of regs.filter(r=>r.activa).sort((a,b)=>b.exacta-a.exacta||a.ajena-b.ajena||a.d.localeCompare(b.d)||String(a.v.created_at||'').localeCompare(String(b.v.created_at||'')))){
   if(!r.exacta){visto(r,null);cargos.push({f:r.d,n:Math.max(0,Number(r.v.dias)||0)});continue;}
   visto(r,r.laborables.filter(f=>mapa.has(f)));
   for(const f of r.laborables)if(!mapa.has(f)){mapa.add(f);cargos.push({f,n:1,r});}
  }
  for(const c of cargos.sort((a,b)=>a.f.localeCompare(b.f))){
   const ini=inicioEn(w,c.f),a=cumplidos(ini,c.f),k=ini+'|'+a;
   if(!anios.has(k)){const d=derecho(a);anios.set(k,{a,derecho:d,limite:limite(d),registrados:0,usados:0,cruce:null});}
   const y=anios.get(k);y.registrados+=c.n;if(!c.r||libre(c.f))y.usados+=c.n;
   if(!y.cruce&&y.limite&&y.usados>=y.limite)y.cruce=c.f;
   c.a=a;c.total=y.registrados;c.lleva=y.usados;c.anio=y;
  }
  return {cargos,anios};
 }
 /* Pagos de prima registrados en la plataforma para el año de servicio n (periodo = año en que vencen esas vacaciones). Un pago hecho
    antes de que empezara ese año es del anterior, aunque se haya registrado después de cumplirlo; antes del primero no hay otro, así que
    cuenta en él. Misma regla que «primaVac» (23). */
 const pagosDe=(pagos,id,ini,n)=>{
  const desde=n<2?ini:aniversario(ini,n),vence=aniversario(ini,n+1),y=Number(vence.slice(0,4));
  return (pagos||[]).filter(p=>{const f=iso(p.fecha_pago),k=Number(p.periodo);return p.activo!==false&&p.trabajador_id===id&&(k===y?!f||f>=desde:(k===y+1||n<2&&k===y-1)&&!!f&&f>=desde&&f<vence);});
 };
 /* Registrada antes de esta nómina: aquí ya no se paga. La de esta nómina o posterior puede ser la de este mismo archivo. */
 const pagadaAntes=(ps,semana)=>ps.some(p=>!iso(p.fecha_pago)||iso(p.fecha_pago)<semana.desde);
 /* El finiquito de su registro anterior ya pagó prima de ese año de servicio, completa o proporcional: la diferencia se decide a mano. */
 const finiquitada=(finiquitos,id,ini,n)=>(finiquitos?.get(id)||[]).some(x=>Number(x.importe)>0&&iso(x.fecha_baja)>=aniversario(ini,n-1));
 /* Días de prima de ese año que ya pagó ese finiquito (misma regla que «finiquitoPrevio», 23). Sin desglose no se sabe: se da por pagada. */
 const diasFiniquito=(finiquitos,id,ini,n)=>(finiquitos?.get(id)||[]).reduce((s,x)=>{const b=iso(x.fecha_baja);return s+(!(Number(x.importe)>0)||b<aniversario(ini,n-1)?0:!x.desglosado?Infinity:Number(b>=aniversario(ini,n+1)?x.dias_anteriores:b>=aniversario(ini,n)?x.prima_ganada:x.prima_proporcional)||0);},0);
 /* Registros por persona y días que ocupa otra cosa. libre(w,id): sus días que sí fueron de vacaciones. */
 function agrupar(vacaciones,obraId,festivo,ocupados){
  const F=root.PLATINUM_FALTAS_NOI,personas=new Map(),propios=new Map();
  for(const v of vacaciones){
   const d=iso(v.fecha_inicio),h=iso(v.fecha_fin);if(!d||!h||h<d)continue;
   if(v.tipo&&v.tipo!=='VACACIONES'){if(OCUPA[v.tipo]&&v.activo!==false)for(const f of dias(d,h))if(propios.get(v.trabajador_id+'|'+f)!=='INCAPACIDAD')propios.set(v.trabajador_id+'|'+f,OCUPA[v.tipo]);continue;}
   if(!personas.has(v.trabajador_id))personas.set(v.trabajador_id,[]);
   personas.get(v.trabajador_id).push(registro(v,obraId,festivo));
  }
  const ocupado=(id,f)=>ocupados.get(id+'|'+f)||propios.get(id+'|'+f);
  return {personas,ocupado,libre:(w,id)=>f=>!ocupado(id,f)&&(!w||F.contratado(w,f))};
 }
 /* Los registros como estaban antes de quitar alguno. Los que no traen sus fechas por día suman sólo lo que no se volvió a capturar:
    corregirlos no es haber llegado antes. */
 /* Un registro quitado o movido antes de que empezara su nómina no pudo llegar a NOI. */
 const pudoLlegar=(r,per)=>{
  if(r.activa||!r.v.updated_at)return true;
  const inicio=per==='QUINCENAL'?r.d.slice(0,8)+(r.d.slice(8)<'16'?'01':'16'):dia(r.d,-((new Date(r.d+'T00:00:00Z').getUTCDay()+6)%7));
  return new Date(Date.parse(r.v.updated_at)-216e5).toISOString().slice(0,10)>=inicio;// hora del centro de México
 };
 function restaurar(w,regs){
  const anio=f=>{const i=inicioEn(w,f);return i+'|'+cumplidos(i,f);},n=x=>Math.max(0,Number(x.v.dias)||0),r=regs.map(x=>x.exacta?{...x,activa:true}:x),fechados=new Map();
  for(const x of r)if(x.exacta)for(const f of x.laborables){const c=String(x.v.created_at||'');if(!fechados.has(f)||fechados.get(f)<c)fechados.set(f,c);}
  const listos=r.filter(x=>x.activa&&!x.exacta);
  for(const x of r.filter(x=>!x.activa).sort((a,b)=>n(b)-n(a))){
   const c=String(x.v.created_at||''),mismo=x.importada?y=>y.importada&&y.d===x.d:y=>!y.importada&&y.d<=x.h&&y.h>=x.d;
   // La importación no trae fechas reales: la sustituye lo capturado después con fechas anteriores a ella.
   const ya=[...fechados].filter(([f,k])=>x.importada?anio(f)===anio(x.d)&&k>c&&f<=c.slice(0,10):f>=x.d&&f<=x.h).length+listos.filter(mismo).reduce((s,y)=>s+n(y),0);
   if(n(x)>ya)listos.push({...x,activa:true,v:{...x.v,dias:n(x)-ya}});
  }
  return [...r.filter(x=>x.exacta),...listos];
 }
 /* vacaciones: registros del último año de cada persona (activos y quitados), con sus incapacidades y permisos. ocupados: Map
    'id|fecha' → 'FALTA' o 'INCAPACIDAD'. Un renglón por día laborable: domingos y descansos obligatorios no cuentan. */
 function construir({obraId,semana:centro,vacaciones=[],fichas=[],pagos=[],finiquitos=null,ocupados=new Map(),festivo=()=>false,derecho=a=>diasVacaciones(a)}){
  const F=root.PLATINUM_FALTAS_NOI,ficha=new Map(fichas.map(w=>[w.id,w])),filas=[],excluidas=[],{personas,ocupado,libre}=agrupar(vacaciones,obraId,festivo,ocupados);
  for(const [id,regs] of personas){
   const semana=F.suya(ficha.get(id),centro),enNomina=f=>f>=semana.desde&&f<=semana.hasta;
   if(!regs.some(r=>r.h>=semana.desde&&r.d<=semana.hasta))continue;
   const w=ficha.get(id),re=iso(w?.fecha_reingreso),no=F.impedimento(w,obraId,semana),persona={trabajador_id:id,nombre:F.nombreDe(w)||'Sin ficha',no:w?.no_trab??null,clase:'VACACIONES',concepto:'Vacaciones'};
   const fuera=(r,xs,motivo)=>{if(!r.anterior)for(const t of tramos(xs))excluidas.push({...persona,desde:t[0],hasta:t[t.length-1],motivo,creada:r.v.created_at||null});};
   const vigentes=new Set(regs.filter(r=>r.activa&&!r.ajena&&!r.importada).flatMap(r=>r.laborables)),validos=new Map(),detenidos=new Map();
   const {cargos}=contar(w,regs,derecho,(r,repetidos)=>{
    const suyos=r.laborables.filter(enNomina);
    if(repetidos)return fuera(r,suyos.filter(f=>repetidos.includes(f)),r.ajena?'EN_OTRO_CENTRO':'DUPLICADA');
    const ver=suyos.length||r.laborables.length||!(Number(r.v.dias)>0)?suyos:dias(r.d,r.h).filter(enNomina);// sólo domingo o descanso: también se dice
    if(ver.length)fuera(r,ver,no||(r.importada?'SIN_FECHAS':r.ajena?'DE_OTRO_CENTRO':'DIAS'));
   },libre(w,id));
   for(const c of cargos){
    if(!c.r||!enNomina(c.f))continue;
    const motivo=no||(c.r.ajena?'DE_OTRO_CENTRO':!F.contratado(w,c.f)?(iso(w.fecha_baja)&&c.f>iso(w.fecha_baja)?'BAJA':'FUERA_DE_CONTRATO'):ocupado(id,c.f)||(re&&c.f<re?'REINGRESO':c.a<1?'SIN_ANIO':c.total>c.anio.derecho?'EXCEDE':null));
    const m=motivo?detenidos:validos,k=motivo?motivo+'|'+c.r.v.id:c.a+'|'+c.r.v.id;
    if(!m.has(k))m.set(k,{r:c.r,motivo,xs:[],cs:[]});m.get(k).xs.push(c.f);m.get(k).cs.push(c);
   }
   for(const {r,xs,motivo} of detenidos.values())fuera(r,xs,motivo);
   // La prima del año va completa en el primer renglón desde el día en que llegó al límite, si llegó en esta nómina.
   const conPrima=new Set();
   for(const c of [...validos.values()].flatMap(x=>x.cs).sort((a,b)=>a.f.localeCompare(b.f))){
    const y=c.anio,toca=y.cruce&&enNomina(y.cruce)&&c.f>=y.cruce&&!conPrima.has(y)&&!pagadaAntes(pagosDe(pagos,id,inicioEn(w,c.f),c.a),semana)&&!finiquitada(finiquitos,id,inicioEn(w,c.f),c.a);
    if(toca)conPrima.add(y);
    filas.push({...persona,clave:Number(w.no_trab),antiguedad:c.a,desde:c.f,hasta:c.f,dias:1,pago:semana.hasta,prima:toca?y.derecho*PRIMA:0,lleva:c.lleva,derecho:y.derecho,creada:c.r.v.created_at||null});
   }
   // Quitada en la plataforma: sólo importa si pudo llegar a NOI y ningún registro vigente ocupa ese día.
   if(!no){
    const vistos=new Set();
    for(const r of regs)if(!r.activa&&!r.ajena&&!r.importada&&pudoLlegar(r,semana.periodicidad)){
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
 function resumen(filas){return {renglones:filas.length,personas:new Set(filas.map(x=>x.trabajador_id)).size,dias:filas.reduce((s,x)=>s+x.dias,0),prima:filas.reduce((s,x)=>s+x.prima,0),primas:filas.filter(x=>x.prima>0).length};}
 /* Prima de cada persona del centro en esta nómina, por año de servicio:
    TOCA: llega al límite en ella. PAGADA: también, pero ya tiene un pago registrado de antes. FINIQUITO: también, pero el finiquito de su
    registro anterior ya pagó prima de ese año. Sin pago registrado: ANTES, llegó al límite
    en otra nómina; VENCE, cumple otro año en los próximos días y no llega ni con lo programado; VENCIO, lo cumplió hace poco; BAJA, se va
    en esta nómina (vigente: la del último año cumplido, que su finiquito propone; si no, la del que venció, que ahí se decide); SE_FUE, su
    baja es de una nómina reciente y pudo capturarse cuando ese archivo ya estaba hecho; INCLUIDA, su finiquito aplicado ya la lleva. Lo de antes de un reingreso terminó con su baja.
    quitada: con días que ya no cuentan (se quitaron, o tienen falta o incapacidad) había llegado en otra nómina, y NOI pudo pagársela. */
 function primas({obraId,semana:centro,vacaciones=[],fichas=[],pagos=[],finiquitos=null,siguen=new Set(),propios=[],ocupados=new Map(),festivo=()=>false,derecho=a=>diasVacaciones(a)}){
  const F=root.PLATINUM_FALTAS_NOI,{personas,libre}=agrupar(vacaciones,obraId,festivo,ocupados),r=[];
  for(const w of new Map(fichas.map(w=>[w.id,w])).values()){
   const semana=F.suya(w,centro);
   if(['SIN_FICHA','OTRO_CENTRO','PERIODICIDAD'].includes(F.impedimento(w,obraId,semana)))continue;
   const regs=personas.get(w.id)||[],anios=contar(w,regs,derecho,undefined,libre(w,w.id)).anios,vistos=new Set();
   for(const {ini,fin,ultimo:tope,incierto} of ciclos(w))for(const f of tope<semana.desde?[tope]:[ini>semana.desde?ini:semana.desde,tope<semana.hasta?tope:semana.hasta]){
    const seFue=tope<semana.desde;
    if(ini>semana.hasta||seFue&&(iso(w.fecha_reingreso)>tope||tope<dia(semana.desde,-AVISO)))continue;// ese ciclo no toca esta nómina
    const ultimo=cumplidos(ini,f);
    for(const a of [ultimo-1,ultimo]){
     const k=ini+'|'+a,vence=a<1?'':aniversario(ini,a+1);if(a<1||vistos.has(k)||vence<dia(semana.desde,-AVISO))continue;vistos.add(k);
     const d=derecho(a),y=anios.get(k)||{derecho:d,limite:limite(d),usados:0,cruce:null},ps=pagosDe(pagos,w.id,ini,a),previo=finiquitada(finiquitos,w.id,ini,a),falta=y.derecho-diasFiniquito(finiquitos,w.id,ini,a);
     const base={trabajador_id:w.id,clave:w.no_trab,nombre:F.nombreDe(w),antiguedad:a,derecho:y.derecho,limite:y.limite,usados:y.usados,llego:y.cruce,vence,prima:y.derecho*PRIMA};
     if(y.cruce&&y.cruce>=semana.desde&&y.cruce<=semana.hasta){
      const con=contar(w,restaurar(w,regs.filter(r=>pudoLlegar(r,semana.periodicidad))),derecho,undefined,f=>F.contratado(w,f)).anios.get(k).cruce;
      r.push({...base,estado:pagadaAntes(ps,semana)?'PAGADA':previo?'FINIQUITO':'TOCA',quitada:!ps.length&&con<semana.desde,fechas:ps.map(p=>iso(p.fecha_pago)).filter(Boolean).sort()});
     }else if(ps.length||incierto||falta<0.01)continue;
     else if(fin&&fin<=semana.hasta){
      if(siguen.has(w.id))continue;// conserva su antigüedad en otra ficha: allá se lleva su prima
      const vigente=a===cumplidos(ini,fin),q=propios.filter(x=>x.trabajador_id===w.id&&iso(x.periodo)===fin).sort((x,z)=>String(z.created_at).localeCompare(String(x.created_at)))[0];
      r.push({...base,prima:falta*PRIMA,estado:Number(vigente?q?.prima:q?.anteriores)>0?'INCLUIDA':seFue?'SE_FUE':'BAJA',baja:fin,vigente});
     }
     else if(vence<semana.desde)r.push({...base,prima:falta*PRIMA,estado:'VENCIO'});
     else if(y.cruce&&y.cruce<semana.desde)r.push({...base,prima:falta*PRIMA,estado:'ANTES'});
     else if(!y.cruce&&vence<=dia(semana.hasta,AVISO)&&(!fin||vence<=fin))r.push({...base,prima:falta*PRIMA,estado:'VENCE'});
    }
   }
  }
  return r.sort((a,b)=>a.vence.localeCompare(b.vence)||(a.clave??0)-(b.clave??0));
 }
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
   if(inicia&&hasta<inicia)continue;
   const suyo=de.get(a.trabajador_id);if(suyo)suyo.fechas.push(hasta);else de.set(a.trabajador_id,{numero,alta,hasta,fechas:[hasta]});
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
 /* Primas que van en el archivo y alguien ya registró como pagadas del mismo año de servicio. */
 function primasPagadas(filas,fichas,pagos=[]){
  const ficha=new Map(fichas.map(w=>[w.id,w])),r=new Map();
  for(const x of filas)if(x.prima>0){
   const p=pagosDe(pagos,x.trabajador_id,inicioEn(ficha.get(x.trabajador_id),x.desde),x.antiguedad);
   if(p.length)r.set(x.trabajador_id,{clave:x.clave,nombre:x.nombre,fechas:p.map(y=>iso(y.fecha_pago)).filter(Boolean).sort()});
  }
  return [...r.values()];
 }
 function libro(X,filas){return root.PLATINUM_FALTAS_NOI.hoja(X,HOJA,COLUMNAS,filas,{desde:'dd/mm/yyyy',pago:'dd/mm/yyyy',prima:'0.00'});}

 /* ---------------- Lecturas (sólo lectura) ---------------- */
 /* Un año hacia atrás, para saber cuántos días lleva del que le toca, y lo ya programado de los próximos días. veteranos: personas del
    centro con al menos un año, activas o con baja reciente, para avisar qué primas faltan aunque no tengan vacaciones en ella.
    revisados: de quiénes se leyó todo su año; de los demás no se puede decir nada. ausentes: días de otras nóminas en que tuvieron falta o
    certificado, que no cuentan para llegar a su prima ('id|fecha' → causa). salud: el usuario puede ver incapacidades. finiquitos: lo que
    pagó el de su registro anterior a quien conserva su antigüedad. */
 async function leer(consulta,obra,centro,salud=true){
  const semana={...centro,...root.PLATINUM_FALTAS_NOI.abarca(obra.id,centro)};
  const desde=dia(semana.desde,-366-AVISO),hasta=dia(semana.hasta,AVISO);
  const base=(q,mas='')=>q.select('id,trabajador_id,obra_id,tipo,fecha_inicio,fecha_fin,dias,notas,origen,activo,created_at,updated_at'+mas).in('tipo',['VACACIONES',...Object.keys(OCUPA)]).lte('fecha_inicio',hasta).gte('fecha_fin',desde);
  const [propias,previas,veteranos,traslado]=await Promise.all([
   consulta('vacaciones','vacaciones',q=>base(q).eq('obra_id',obra.id)),
   consulta('vacaciones','vacacionesprevias',q=>base(q,',trabajadores!inner(obra_id)').eq('trabajadores.obra_id',obra.id).neq('obra_id',obra.id)),
   consulta('trabajadores','veteranos',q=>q.select(root.PLATINUM_FALTAS_NOI.FICHA).eq('obra_id',obra.id).or('estatus.eq.ACTIVO,fecha_baja.gte.'+dia(semana.desde,-AVISO)).lte('fecha_alta',dia(semana.hasta,-365))).catch(()=>null),
   typeof leerPrestacionesTraslado==='function'?leerPrestacionesTraslado(obra.id):null
  ]);
  const suma=(a,b)=>{const k=x=>x.id+'|'+x.trabajador_id,ya=new Set(a.map(k));return a.concat((b||[]).filter(x=>!ya.has(k(x))));};
  const filas=suma([...propias,...previas],(traslado?.vacaciones||[]).filter(v=>(v.tipo==='VACACIONES'||OCUPA[v.tipo])&&iso(v.fecha_inicio)<=hasta&&iso(v.fecha_fin)>=desde)),ids=[...new Set(filas.filter(v=>v.tipo==='VACACIONES'&&iso(v.fecha_inicio)<=semana.hasta&&iso(v.fecha_fin)>=semana.desde).map(v=>v.trabajador_id))];
  const todos=[...new Set([...ids,...(veteranos||[]).map(w=>w.id)])],vacaciones=filas.filter(v=>todos.includes(v.trabajador_id));
  const porLotes=(xs,tabla,clave,f)=>{const lotes=[];for(let i=0;i<xs.length;i+=80)lotes.push(xs.slice(i,i+80));return Promise.all(lotes.map((l,i)=>consulta(tabla,clave+(i||''),q=>f(q,l)))).then(r=>r.flat());};
  const conDias=[...new Set(vacaciones.filter(v=>v.tipo==='VACACIONES'&&v.activo!==false).map(v=>v.trabajador_id))],ausentes=new Map();
  const [pagos,faltas,casos,propios]=await Promise.all([
   porLotes(todos,'prima_pagos','primas',(q,l)=>q.select('id,trabajador_id,periodo,fecha_pago,activo').in('trabajador_id',l)).catch(()=>null),
   porLotes(conDias,'incidencias_empleados','faltasanio',(q,l)=>q.select('id,empleado_id,fecha_aplicacion').eq('clase','AUSENCIA').eq('estado','APLICADO').in('empleado_id',l).gte('fecha_aplicacion',desde).lte('fecha_aplicacion',hasta)),
   salud?porLotes(conDias,'control_casos_imss','casosanio',(q,l)=>q.select('id,trabajador_id,certificado_desde,certificado_hasta,estado,eliminado_en').in('trabajador_id',l).lte('certificado_desde',hasta).gte('certificado_hasta',desde)):[],
   // Lo que ya incluyó el finiquito de cada baja reciente. Es un apoyo: sin él se pide revisarlo.
   porLotes((veteranos||[]).filter(w=>w.estatus==='BAJA').map(w=>w.id),'auditoria_calculos_vigentes','finiquitospropios',(q,l)=>q.select('id,trabajador_id,periodo,created_at,prima:entradas->prima_pendiente,anteriores:entradas->vacaciones_anteriores').eq('tipo_calculo','FINIQUITO_APLICADO').in('trabajador_id',l)).catch(()=>[])
  ]);
  // Los de esta nómina los decide «ocupados» (109), que revisa cada captura.
  // «Esta nómina» son los días de esa persona, que pueden no ser los del centro.
  const suyas=new Map(),suya=id=>{if(!suyas.has(id))suyas.set(id,root.PLATINUM_FALTAS_NOI.suya({id,obra_id:obra.id},centro));return suyas.get(id);};
  const ausente=(id,f,causa)=>{const s=suya(id);if(f<s.desde||f>s.hasta)ausentes.set(id+'|'+f,causa);};
  for(const x of faltas)ausente(x.empleado_id,iso(x.fecha_aplicacion),'FALTA');
  for(const c of casos)if(c.estado!=='DESCARTADO'&&!c.eliminado_en)for(const f of dias(iso(c.certificado_desde),iso(c.certificado_hasta)))ausente(c.trabajador_id,f,'INCAPACIDAD');
  const de=new Set(todos),previos=pagos&&suma(pagos,(traslado?.prima_pagos||[]).filter(p=>de.has(p.trabajador_id)));
  const finiquitos=traslado&&new Map([...leerPrestacionesTraslado.previo?.finiquitos||[]].map(([id,x])=>[id,x.filas||[]]));
  return {vacaciones,ids,pagos:previos,veteranos,revisados:todos,ausentes,finiquitos,siguen:new Set(traslado?.siguen||[]),propios};
 }
 /* Recibos del centro, de la nómina elegida hacia atrás, hasta ubicar a todas las personas del archivo (tres nóminas con recibos como
    máximo). Si alguien aún no tiene recibo se leen las tres: su número puede ser de otra persona que no cobró en la última.
    falta(de): además, si hacen falta recibos anteriores de alguien. */
 async function leerRecibos(obra,semanas,semana,personas,sigue=()=>true,falta=()=>false){
  const per=s=>s.periodicidad||'SEMANAL',previas=semanas.filter(s=>s.hasta<=semana.hasta&&per(s)===per(semana)).sort((a,b)=>b.hasta.localeCompare(a.hasta)).slice(0,6),archivos=[];let con=0,error=null;
  for(const p of previas){
   const de=evidencia(archivos,personas,semana.hasta).de;
   if(con>2||con&&personas.every(w=>de.has(w.id))&&!falta(de))break;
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
 root.PLATINUM_VACACIONES_NOI=Object.freeze({HOJA,COLUMNAS,MOTIVOS,limite,construir,primas,resumen,evidencia,cotejar,altasDistintas,primasPagadas,cumplidos,libro,leer,leerRecibos});
})(typeof window!=='undefined'?window:globalThis);
