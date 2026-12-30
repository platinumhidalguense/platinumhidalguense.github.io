// 30/12/2026. Parámetros de nómina por persona: los procesos que usan los días de cada quien (cierre, recibos, bajas, finiquitos,
// aguinaldo, traslado, pagos, cheques, Recursos humanos y calendario), en PostgreSQL local (PGlite) con el esquema privado completo y
// datos ficticios. Dos casos: el centro parte la semana del cambio de año y una persona la conserva completa; y al revés.
'use strict';
const SOP=require('./soporte_parametros_personas_pg.cjs');
if(!SOP.privados()){console.log('ALCANCE PÚBLICO: la prueba PostgreSQL de los procesos por persona requiere las definiciones privadas; no se cuenta como ejecutada.');process.exit(0);}
const PGlite=SOP.motor();
(async()=>{
 let db=new PGlite();const previa=new PGlite();let hechas=0;const fallas=[];
 const ok=(c,m)=>{hechas++;if(c!==true){fallas.push(m);if(process.env.VERBOSO)console.log('✗',m);}};
 const v=async(s,p)=>{const r=(await db.query(s,p)).rows[0];return r?Object.values(r)[0]:null;},filas=async(s,p)=>(await db.query(s,p)).rows;
 const eq=(a,b,m)=>{const c=JSON.stringify(a)===JSON.stringify(b);ok(c,m+(c?'':` → ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`));};
 let punto=0;
 // Cada escenario se deshace al terminar; una consulta que debe fallar no rompe la transacción.
 let abierta=false;const escenario=async(t,f)=>{await db.exec('begin');abierta=true;try{await f();}catch(e){hechas++;fallas.push(`${t}: ${e.message}${e.where?' · '+String(e.where).slice(0,500):''}`);}finally{await db.exec('rollback');abierta=false;}};
 const intento=async(s,p)=>{const n='p'+(++punto);await db.exec('savepoint '+n);try{const r=await v(s,p);await db.exec('release '+n);return r;}catch(e){await db.exec('rollback to '+n);return '!'+e.message;}};
 const falla=async(s,re,m,p)=>{const r=await intento(s,p);ok(typeof r==='string'&&r[0]==='!'&&re.test(r),`${m}${typeof r==='string'&&r[0]==='!'&&re.test(r)?'':' → '+JSON.stringify(r)}`);};
 // «previa» es la misma base sin esta migración: a quien no tiene días propios todo debe darle igual que ahí.
 for(const x of[db,previa]){await x.exec(SOP.base());await x.exec(SOP.SEMILLA);}
 const PARTIDA={fecha:'2026-12-28',corte:'2026-12-31',primera:{fecha_pago:'2026-12-30'},segunda:{fecha_pago:'2027-01-08'}},COMPLETA={...PARTIDA,corte:'2027-01-03'};
 const id=n=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0'),ob=n=>'0b000000-0000-0000-0000-'+String(n).padStart(12,'0');
 // La fecha del día queda fija para que la prueba dé lo mismo cualquier día.
 const fijar=()=>db.exec(SOP.RELOJ);
 const fuentes=()=>filas(`select o.n,s,platinum_internal.fuente(ob(o.n),s) h from generate_series(1,2) o(n),generate_series(38,42) s order by 1,2`);
 const antes=await fuentes();
 for(const m of SOP.migraciones())await db.exec(m);
 eq(await fuentes(),antes,'Sin personas propias, la huella de cada cierre es la misma que antes de la migración');
 for(const x of[db,previa]){const g=db;db=x;await fijar();db=g;}
 const enPrevia=async f=>{const g=db;db=previa;await db.exec('begin');try{return await f();}finally{await db.exec('rollback');db=g;}};
 const igualQueAntes=async(m,f)=>{const a=await enPrevia(f),suelta=!abierta;if(suelta)await db.exec('begin');await db.exec('savepoint cmp');const b=await f();await db.exec('rollback to cmp');if(suelta)await db.exec('rollback');eq(b,a,m);};
 const prever=q=>v('select control_parametros_nomina($1,$2)',['PREVER',q]);
 const guardar=async(q)=>{const p=await prever(q);return v('select control_parametros_nomina($1,$2)',['GUARDAR',{...q,firma:p.firma,confirmado:true,referencia:'Prueba'}]);};
 // Caso 1: el centro 1 parte la semana y la persona 1 la conserva completa. Caso 2: el centro 2 sigue normal y la persona 21 la parte.
 const montar=async()=>{await guardar({...PARTIDA,obras:[ob(1)]});await guardar({...COMPLETA,obras:[ob(1)],personas:[id(1)]});await guardar({...PARTIDA,obras:[ob(2)],personas:[id(21)]});};
 // — Calendario de cada quien
 await escenario('Montaje',async()=>{await montar();
  eq(await filas(`select n,(select string_agg(q->>'desde'||'/'||(q->>'hasta'),' ' order by s) from generate_series(39,42) s,platinum_internal.periodo_nomina(w.obra_id,w.id,s) q) p from unnest(array[1,2,21,22]) n join trabajadores w on w.id=idw(n) order by n`),[
   {n:1,p:'2026-12-21/2026-12-27 2026-12-28/2027-01-03 2027-01-04/2027-01-10 2027-01-11/2027-01-17'},{n:2,p:'2026-12-21/2026-12-27 2026-12-28/2026-12-31 2027-01-01/2027-01-10 2027-01-11/2027-01-17'},
   {n:21,p:'2026-12-21/2026-12-27 2026-12-28/2026-12-31 2027-01-01/2027-01-10 2027-01-11/2027-01-17'},{n:22,p:'2026-12-21/2026-12-27 2026-12-28/2027-01-03 2027-01-04/2027-01-10 2027-01-11/2027-01-17'}],'Cada persona lleva sus días en los dos casos');
 });
 // — Cierre: fotografía, huella y protección de fuentes
 const centro=async(o,s)=>v(`select platinum_internal.periodo_fechas(ob($1),$2)`,[o,s]);
 const foto=async(o,s,gente,propios={})=>{const q=await centro(o,s),items=gente.map(g=>({trabajador_id:id(g.n),monto:g.m,prevision_social:0,tipo:g.t||'NOMINA'})),t=Math.round(gente.reduce((a,g)=>a+g.m,0)*100)/100;
  return{obra_id:ob(o),semana:s,periodo:'SEMANAL',desde:q.desde,hasta:q.hasta,empresa_codigo:'PLATINUM',formula_version:'prueba',items,total_neto:t,total_nomina:t,total_prevision:0,total_retenciones:0,total_finiquitos:0,total_trabajadores:items.length,
   modelo:{filas:gente.map(g=>({w:{id:id(g.n),obra_id:ob(o)},neto:g.m,fin:g.t==='FINIQUITO',...(propios[g.n]?{periodo_propio:propios[g.n]}:{})}))}};};
 const crear=async(o,s,gente,propios)=>{const f=await foto(o,s,gente,propios);return intento('select platinum_internal.crear_cierre($1)',[{snapshot:f,fuente:await v('select platinum_internal.fuente(ob($1),$2)',[o,s])}]);};
 const P1={desde:'2026-12-28',hasta:'2027-01-03'},P21={desde:'2026-12-28',hasta:'2026-12-31'},N=(...n)=>n.map(x=>({n:x,m:2400.26}));
 await escenario('Huella',async()=>{const a=await fuentes();await montar();const b=await fuentes();
  eq(b.filter((x,i)=>x.h!==a[i].h).map(x=>x.n+':'+x.s),['1:40','1:41','2:40','2:41'],'Con personas propias sólo cambia la huella de sus dos nóminas');
  await v('select control_parametros_nomina($1,$2)',['PREVER',{...PARTIDA,obras:[ob(2)],personas:[id(21)],quitar:true}]).then(async p=>{await v('select control_parametros_nomina($1,$2)',['GUARDAR',{...PARTIDA,obras:[ob(2)],personas:[id(21)],quitar:true,firma:p.firma,confirmado:true,referencia:'Quitar'}]);});
  eq((await fuentes()).filter(x=>x.n===2),a.filter(x=>x.n===2),'Al quitarlas, la huella vuelve a ser la de siempre');});
 await escenario('Fotografía',async()=>{await montar();const RE=/no se calcularon con sus días/;
  const r1=await crear(1,40,N(1,2));ok(RE.test(r1),'Preparar rechaza a quien tiene días propios si su renglón no los trae'+' ('+JSON.stringify(r1).slice(0,120)+')');
  ok(RE.test(await crear(1,40,N(1,2),{1:P1,2:P1})),'Preparar rechaza días propios en quien no los tiene');
  ok(RE.test(await crear(1,40,N(1,2),{1:P21})),'Preparar rechaza otros días que los suyos');
  const r=await crear(1,40,N(1,2),{1:P1});ok(!!r?.cierre_id,'Preparar acepta la fotografía correcta (centro partido) '+JSON.stringify(r).slice(0,160));
  const q=await crear(2,40,N(21,22),{21:P21});ok(!!q?.cierre_id,'Preparar acepta la fotografía correcta (persona partida) '+JSON.stringify(q).slice(0,160));
  ok(!!(await crear(1,39,N(1,2)))?.cierre_id,'Una nómina sin días propios se prepara como siempre');});
 const limpiar=()=>db.exec(`update control_flujo_cierres set sucio=false`),sucios=()=>v(`select coalesce(string_agg(c.semana::text,',' order by c.semana),'') from control_flujo_cierres f join control_cierres_nomina c on c.id=f.cierre_id where f.sucio`);
 await escenario('Protección de fuentes',async()=>{await montar();for(const s of[40,41]){const r=await crear(1,s,N(1,2),{1:s===40?P1:{desde:'2027-01-04',hasta:'2027-01-10'}});ok(!!r?.cierre_id,'Cierre S'+s+' '+JSON.stringify(r).slice(0,120));}
  await db.exec(`select set_config('t.ahora','2027-01-20 12:00-06',true)`);
  const baja=async n=>{await limpiar();await db.exec('savepoint b');await db.query(`update trabajadores set estatus='BAJA',fecha_baja='2027-01-02' where id=idw($1)`,[n]);const r=await sucios();await db.exec('rollback to b');return r;};
  eq(await baja(1),'40,41','Baja del 02/01 de quien trabaja la semana completa: recalcula S40, la de su baja, y la siguiente');
  eq(await baja(2),'41','Baja del 02/01 de quien sigue al centro partido: sólo S41');
  const fin=async(n,m)=>{await db.exec('savepoint b');await db.query(`update trabajadores set estatus='BAJA',fecha_baja='2027-01-02' where id=idw($1)`,[n]);await limpiar();await db.query(`update trabajadores set monto_finiquito=$2 where id=idw($1)`,[n,m]);const r=await sucios();await db.exec('rollback to b');return r;};
  eq(await fin(1,900),'40','Cambiar el finiquito del 02/01 marca sólo S40 de esa persona');eq(await fin(2,900),'41','Y S41 de quien sigue al centro');
  // Una retención se guarda con la fecha en que empieza la nómina de esa persona; con esa fecha se reconoce su cierre.
  const ret=async(n,s,desde,hasta)=>{await db.exec('savepoint b');await db.query(`insert into descuentos(id,trabajador_id,obra_id,tipo,monto,recurrente) values(idw(900+$1),idw($1),ob(1),'PRESTAMO',500,true)`,[n]);await limpiar();
   const r=await intento(`update descuentos set excepciones=$2 where id=idw(900+$1) returning 1`,[n,{['S'+s]:'SUSPENDER',_fechas:{['S'+s]:{desde,hasta}}}]);const q=typeof r==='string'?r:await sucios();await db.exec('rollback to b');return q;};
  await db.exec(`select set_config('t.ahora','2027-02-20 12:00-06',true)`);
  eq(await ret(1,41,'2027-01-04','2027-01-10'),'41','La retención de S41 de quien trabaja la semana completa (04–10/01) marca su cierre');
  eq(await ret(2,41,'2027-01-01','2027-01-10'),'41','La retención de S41 de quien sigue al centro (01–10/01) marca su cierre');
  eq(await ret(1,40,'2026-12-28','2027-01-03'),'40','La de S40 marca S40');
 });
 // — Recibos
 const cfdi=(n,desde,hasta,mas={})=>({formato:'XML',uuid:'AAAAAAAA-BBBB-4CCC-8DDD-'+String(n).padStart(12,'0'),neto:'2400.26',desde,hasta,concepto:'NOMINA',emisor:'EMP900101AA1',rfc:'PRUE9001'+String(n).padStart(2,'0')+'AB1',...mas});
 const ctx=async(o,s)=>{const q=await centro(o,s);return{semana:String(s),periodicidad:'SEMANAL',empresa_codigo:'PLATINUM',...q,anio:String(q.desde).slice(0,4)};};
 await escenario('Recibos: periodo del centro o de la persona',async()=>{await montar();
  const val=async(f,o,s,j)=>{const x=await v('select platinum_internal.recibo_contexto(ob($1),$2)',[o,await ctx(o,s)]);return intento(`select platinum_internal.${f}(ob($1),$2,$3)`,[o,x,j]);};
  for(const f of['recibo_libre_validar','recibo_libre_validar_legado_20261120','recibo_libre_validar_concepto']){const bien=async(o,s,j,m)=>{const r=await val(f,o,s,j);ok(r?.estado==='VALIDO',`${f}: ${m} → ${JSON.stringify(r).slice(0,160)}`);},mal=async(o,s,j,m)=>{const r=await val(f,o,s,j);ok(/no corresponde al contexto/.test(r),`${f}: ${m} → ${JSON.stringify(r).slice(0,160)}`);};
   await bien(1,40,cfdi(1,'2026-12-28','2027-01-03'),'28/12–03/01 en S40 de quien trabaja la semana completa');
   await mal(1,40,cfdi(2,'2026-12-28','2027-01-03'),'28/12–03/01 en S40 de quien sigue al centro partido');
   await bien(1,40,cfdi(2,'2026-12-28','2026-12-31'),'28–31/12 de quien sigue al centro');
   await bien(1,41,cfdi(1,'2027-01-04','2027-01-10'),'04–10/01 en S41 de quien trabaja la semana completa');
   await bien(2,41,cfdi(21,'2027-01-01','2027-01-10'),'01–10/01 en S41 de quien parte la semana en un centro normal');
   await mal(2,41,cfdi(22,'2027-01-01','2027-01-10'),'01–10/01 en S41 de quien sigue al centro normal');
   await bien(1,40,cfdi(1,'2027-01-01','2027-01-02',{concepto:'FINIQUITO'}),'finiquito 01–02/01 en S40 de quien trabaja la semana completa');
   await mal(1,40,cfdi(2,'2027-01-01','2027-01-02',{concepto:'FINIQUITO'}),'finiquito 01–02/01 en S40 de quien sigue al centro partido');}
 });
 await escenario('Recibos: archivo libre, de principio a fin',async()=>{await montar();
  let k=0;
  const subir=async(o,s,j)=>{const h=(++k).toString(16).padStart(64,'a'),c=await ctx(o,s),f=await intento(`select platinum_internal.control_recibo_libre('INICIAR',$1)`,[{obra_id:ob(o),contexto:c,archivo:{formato:'XML',nombre:'r.xml',huella:h,tamano:'100'}}]);
   if(!f?.id)return f;await db.query(`insert into storage.objects(bucket_id,name,metadata) values('expedientes',$1,'{"size":"100"}')`,[f.ruta]);
   const l=await intento(`select platinum_internal.control_recibo_libre('LECTURA',$1)`,[{obra_id:ob(o),contexto:c,archivo_id:f.id,lectura:j}]);if(l?.estado!=='VALIDO')return l;
   const r=await intento(`select platinum_internal.control_recibo_libre('REGISTRAR',$1)`,[{obra_id:ob(o),contexto:c,archivo_id:f.id,confirmado:true}]);
   return{s:l.contexto?.semana,desde:l.contexto?.desde,e:r?.estado||r,doc:r?.documento_id?await v(`select semana||' '||periodo_inicio||' '||periodo_fin from documentos where id=$1`,[r.documento_id]):null,id:f.id,c:l.contexto};};
  const a=await subir(1,40,cfdi(1,'2026-12-28','2027-01-03'));eq([+a?.s,a?.desde,a?.e,a?.doc],[40,'2026-12-28','ARCHIVADO','S40 2026-12-28 2027-01-03'],'El CFDI de semana completa subido en S40 se registra en S40 '+JSON.stringify(a).slice(0,200));
  const b=await subir(1,40,cfdi(3,'2026-12-28','2027-01-03'));ok(b?.estado==='REVISAR'&&/no corresponde al contexto/.test(b.motivo),'El mismo periodo en quien sigue al centro queda por revisar '+JSON.stringify(b).slice(0,200));
  const c=await subir(1,40,cfdi(1,'2027-01-04','2027-01-10',{uuid:'AAAAAAAA-BBBB-4CCC-8DDD-000000000101'}));eq([+c?.s,c?.e,c?.doc],[41,'ARCHIVADO','S41 2027-01-04 2027-01-10'],'El de 04–10/01 subido en S40 se ubica solo en S41 '+JSON.stringify(c).slice(0,200));
  const d=await subir(1,41,cfdi(4,'2026-12-28','2026-12-31'));eq([+d?.s,d?.e],[40,'ARCHIVADO'],'El de 28–31/12 de quien sigue al centro, subido en S41, se ubica en S40 '+JSON.stringify(d).slice(0,200));
  const e=await subir(2,40,cfdi(21,'2027-01-01','2027-01-10'));eq([+e?.s,e?.e,e?.doc],[41,'ARCHIVADO','S41 2027-01-01 2027-01-10'],'Centro normal: el 01–10/01 de la persona partida subido en S40 se ubica en S41 '+JSON.stringify(e).slice(0,200));
  const g=await subir(2,41,cfdi(21,'2026-12-28','2026-12-31',{uuid:'AAAAAAAA-BBBB-4CCC-8DDD-000000000121'}));eq([+g?.s,g?.e],[40,'ARCHIVADO'],'Y su 28–31/12 subido en S41, en S40 '+JSON.stringify(g).slice(0,200));
  const lista=async(o,s)=>v(`select platinum_internal.control_recibo_libre('CONTEXTO',$1)`,[{obra_id:ob(o),contexto:await ctx(o,s)}]);
  eq((await lista(1,40)).archivos.length,3,'S40 del centro partido lista sus tres archivos');eq((await lista(2,41)).archivos.length,1,'S41 del centro normal lista el suyo');
  const cr=await crear(1,40,N(1,3,4),{1:P1});ok(!!cr?.cierre_id,'Cierre S40 '+JSON.stringify(cr).slice(0,120));
  const vin=await intento(`select platinum_internal.control_recibo_libre('VINCULAR',$1)`,[{obra_id:ob(1),contexto:await ctx(1,40),archivo_id:a.id,cierre_id:cr?.cierre_id,confirmado:true}]);eq(vin?.estado,'VINCULADO','Se vincula al cierre S40 '+JSON.stringify(vin).slice(0,200));
 });
 await escenario('Recibos: respaldo del cierre, del cheque y de la lectura',async()=>{await montar();
  const cr=await crear(1,40,N(1,2),{1:P1});ok(!!cr?.cierre_id,'Cierre S40 '+JSON.stringify(cr).slice(0,120));
  const val=async j=>intento('select platinum_internal.archivo_recibo_validar((select c from control_cierres_nomina c where id=$1),$2)',[cr.cierre_id,{...j,huella:'b'.repeat(64),nombre:'r.xml',tamano:'100'}]);
  eq((await val(cfdi(1,'2026-12-28','2027-01-03')))?.estado,'VALIDO','archivo_recibo_validar acepta 28/12–03/01 de quien trabaja la semana completa');
  ok(/no corresponden al cierre/.test(await val(cfdi(2,'2026-12-28','2027-01-03'))),'archivo_recibo_validar lo rechaza en quien sigue al centro');
  await db.exec('set local session_replication_role=replica');
  for(const[n,c]of[[1,'CFDI_NOMINA'],[2,'CFDI_NOMINA'],[1,'RECIBO_NOMINA'],[2,'RECIBO_NOMINA']])await db.query(`insert into documentos(id,trabajador_id,obra_id,categoria,semana,archivo,hash,cfdi_uuid,cfdi_total,periodo_inicio,periodo_fin,nomina_neto,nomina_tipo,nomina_lector) values(idw($1),idw($2),ob(1),$3,'S40','a'||$1,md5($1::text)||md5($1::text),case when $3='CFDI_NOMINA' then uid($1) end,2400.26,'2026-12-28','2027-01-03',2400.26,'NOMINA','XML')`,[n+(c==='CFDI_NOMINA'?700:800),n,c]);
  await db.exec('set local session_replication_role=default');
  const t=await v('select platinum_internal.respaldo_timbrado($1)',[cr.cierre_id]);eq(t.filas.map(f=>[+f.tid.slice(-3),f.estado]).sort(),[[1,'COINCIDE'],[2,'CONTRADICCION_FISCAL']],'respaldo_timbrado: el CFDI de siete días respalda sólo a quien trabaja la semana completa');
  const neto=n=>v(`select platinum_internal.neto_respaldo_contexto(ob(1),idw($1),40,'NOMINA',(select c from control_cierres_nomina c where id=$2))`,[n,cr.cierre_id]);
  eq((await neto(1)).estado,'COINCIDE','neto_respaldo_contexto: el recibo de siete días respalda el pago');eq((await neto(2)).estado,'PERIODO_RECIBO_INCORRECTO','…y no el de quien sigue al centro');
  const ia=n=>v(`select platinum_internal.recibo_ia_validar((select d from documentos d where id=idw(800+$1)),$2)`,[n,{rfc:'PRUE90010'+n+'AB1',recibos:1,neto:2400.26,percepciones:2600.26,deducciones:200,periodo_inicio:'2026-12-28',periodo_fin:'2027-01-03',concepto:'NOMINA',tipo:'NOMINA'}]);
  ok(!JSON.stringify(await ia(1)).includes('El periodo no coincide'),'recibo_ia_validar acepta los siete días de esa persona '+JSON.stringify(await ia(1)));ok(JSON.stringify(await ia(2)).includes('El periodo no coincide'),'recibo_ia_validar los rechaza en quien sigue al centro');
 });
 // — Bajas y finiquitos: la baja del 02/01 cae en S40 de quien trabaja la semana completa y en S41 de los demás
 const hoy=d=>db.exec(`select set_config('t.ahora','${d} 12:00-06',true)`),SEM={1:40,2:41,21:41,22:40};
 await escenario('Baja: contexto, clasificación y papel',async()=>{await montar();await hoy('2027-01-05');
  await db.exec(`set local session_replication_role=replica;update trabajadores set fecha_alta='2026-12-29' where id in(idw(1),idw(2),idw(21),idw(22));set local session_replication_role=default`);
  const DIAS={1:'2026-12-28/2027-01-03',2:'2027-01-01/2027-01-10',21:'2027-01-01/2027-01-10',22:'2026-12-28/2027-01-03'};
  for(const n of[1,2,21,22]){const r=await intento(`select control_baja_finiquito('CONTEXTO',jsonb_build_object('obra_id',w.obra_id,'trabajador_id',w.id,'fecha','2027-01-02')) from trabajadores w where w.id=idw($1)`,[n]);
   eq([r?.semana_fecha,r?.periodo?.desde+'/'+r?.periodo?.hasta,r?.semana_inicio,r?.corta],[SEM[n],DIAS[n],DIAS[n].slice(0,10),SEM[n]===40],`Baja del 02/01 de la persona ${n}: nómina, días y alta en la misma nómina ${typeof r==='string'?r:''}`);
   const c=await intento(`select platinum_internal.baja_clasificar(w,'2027-01-02',$2,'SIN_SERVICIO_CONFIRMADO',gen_random_uuid()) from trabajadores w where id=idw($1)`,[n,SEM[n]]);
   if(SEM[n]===40){ok(/^[0-9a-f-]{36}$/.test(c),`Se clasifica en S40 la persona ${n} ${c}`);eq(await v('select anio from control_altas_bajas_cortas where id=$1',[c]),2026,'Con el año en que empieza su nómina');
    ok(await v(`select platinum_internal.sin_servicio(obra_id,id,40) from trabajadores where id=idw($1)`,[n]),'sin_servicio la reconoce en S40');ok(!(await v(`select platinum_internal.sin_servicio(obra_id,id,41) from trabajadores where id=idw($1)`,[n])),'y no en S41');}
   else ok(/no corresponde al mismo ciclo y periodo/.test(c),`El alta del 29/12 y la baja del 02/01 de la persona ${n} son de nóminas distintas ${c}`);
   const w=(await filas('select * from trabajadores where id=idw($1)',[n]))[0];
   const pg=await intento('select prestaciones_guardar($1,false)',[{operacion_id:'0c000000-0000-0000-0000-'+String(n).padStart(12,'0'),trabajador_id:id(n),origen:'FICHA',version_trabajador:await v('select updated_at::text from trabajadores where id=idw($1)',[n]),anterior_id:'',entradas:{fecha_alta:'2026-12-29',fecha_baja:'2027-01-02',fecha_pago:'2027-01-02',sd:String(w.sd),dias_aguinaldo:0,dias_vacaciones:0,tabla_vacaciones:12,dias_pendientes:2,credito:0,exento_ag_usado:0,exento_pv_usado:0}}]);
   eq(pg?.semana,SEM[n],`El papel de prestaciones de la persona ${n} queda en su nómina ${typeof pg==='string'?pg:''}`);}
 });
 await escenario('Baja: detección de alta y baja en la misma nómina',async()=>{await montar();await hoy('2027-01-05');
  await db.exec(`set local session_replication_role=replica;update trabajadores set fecha_alta='2026-12-29' where id in(idw(1),idw(2),idw(21),idw(22));set local session_replication_role=default`);
  for(const n of[1,2,21,22]){await db.query(`update trabajadores set estatus='BAJA',fecha_baja='2027-01-02' where id=idw($1)`,[n]);
   eq(await v(`select string_agg(semana||':'||anio,',') from control_altas_bajas_cortas where trabajador_id=idw($1)`,[n]),SEM[n]===40?'40:2026':null,`Alta 29/12 y baja 02/01 de la persona ${n}: sólo es ciclo corto si caen en la misma nómina suya`);
   eq(await v(`select semana from rrhh_procesos where trabajador_id=idw($1) and tipo='BAJA'`,[n]),SEM[n],`Recursos humanos abre la baja de la persona ${n} en su nómina`);}
 });
 await escenario('Finiquito: corrección, cheque, transferencia, motivos y aguinaldo',async()=>{await montar();await hoy('2027-01-05');
  for(const n of[1,2,21,22]){await db.query(`update trabajadores set estatus='BAJA',fecha_baja='2027-01-02',monto_finiquito=900,motivo_baja='RENUNCIA VOLUNTARIA' where id=idw($1)`,[n]);const o=n<20?1:2;
   eq((await intento(`select platinum_internal.finiquito_correccion_plan(w) from trabajadores w where id=idw($1)`,[n]))?.semana,SEM[n],`La corrección del finiquito de la persona ${n} busca en su nómina`);
   const tr=s=>intento(`select platinum_internal.transferir_finiquito($1)`,[{trabajador_id:id(n),semana:s,confirmacion:'CONFIRMAR TRANSFERENCIA',motivo:'Prueba de transferencia'}]);
   ok(/Prepara el cierre/.test(await tr(SEM[n])),`Transferir el finiquito de la persona ${n} entra en su nómina: ${await tr(SEM[n])}`);ok(/Baja fuera del periodo/.test(await tr(81-SEM[n])),`…y no en la otra: ${await tr(81-SEM[n])}`);
   await db.exec('set local session_replication_role=replica');await db.query(`insert into cheques(id,obra_id,trabajador_id,no_trab,nombre,semana,importe,tipo_pago,estatus,num_cheque) values(idw(500+$1),ob($2),idw($1),$1,'P','S40',900,'FINIQUITO','EXPEDIDO','7'||$1)`,[n,o]);await db.exec('set local session_replication_role=default');
   eq((await v(`select platinum_internal.aguinaldo_fuentes_baja(idw($1),'2027-01-02')`,[n])).respaldos.length,SEM[n]===40?1:0,`El cheque de S40 respalda la baja de la persona ${n} sólo si es su nómina`);
   eq((await v(`select control_finiquito_motivos(ob($2),array[idw(500+$1)])`,[n,o]))[0].fecha_baja,SEM[n]===40?'2027-01-02':null,`Motivo del cheque de S40 de la persona ${n}`);}
 });
 await escenario('Finiquito por transferencia, completo',async()=>{await montar();await hoy('2027-01-05');
  await db.exec(`update trabajadores set estatus='BAJA',fecha_baja='2027-01-02',monto_finiquito=900 where id in(idw(1),idw(2))`);
  for(const[n,s,p]of[[1,40,{1:P1}],[2,41,{}]]){const cr=await crear(1,s,[{n,m:900,t:'FINIQUITO'}],p);ok(!!cr?.cierre_id,'Cierre con finiquito '+JSON.stringify(cr).slice(0,150));if(!cr?.cierre_id)continue;
   await db.exec('set local session_replication_role=replica');await db.query(`update control_cierres_nomina set archivo_noi='noi.xls' where id=$1`,[cr.cierre_id]);await db.query(`insert into control_conciliacion_noi(cierre_id,obra_id,trabajador_id,trabajador_numero,trabajador_nombre,tipo_calculo,monto_platinum,monto_noi) values($1,ob(1),idw($2),$2,'P','FINIQUITO',900,900)`,[cr.cierre_id,n]);await db.exec('set local session_replication_role=default');
   const r=await intento(`select platinum_internal.transferir_finiquito($1)`,[{trabajador_id:id(n),semana:s,confirmacion:'CONFIRMAR TRANSFERENCIA',motivo:'Prueba de transferencia',fecha:'2027-01-04'}]);
   eq([r?.estado,await v('select anio||\':\'||semana from control_finiquitos_transferencia where trabajador_id=idw($1)',[n])],['DECLARADO_POR_ADMIN',s===40?'2026:40':'2027:41'],`Finiquito por transferencia de la persona ${n} en S${s} ${typeof r==='string'?r:''}`);}
 });
 await escenario('Revertir una baja',async()=>{await montar();await hoy('2027-01-05');
  const cr=await crear(1,40,N(1,2),{1:P1});
  await db.exec(`update trabajadores set estatus='BAJA',fecha_baja='2027-01-02' where id in(idw(1),idw(2))`);await db.exec('set local session_replication_role=replica');await db.query(`update control_cierres_nomina set estado='AUTORIZADO' where id=$1`,[cr.cierre_id]);await db.exec('set local session_replication_role=default');
  for(const n of[1,2]){const r=await intento(`select control_revertir_baja('PREVISUALIZAR',jsonb_build_object('historial_id',(select h.id from historial h where h.trabajador_id=idw($1) and h.accion='BAJA' order by h.id desc limit 1)))`,[n]);
   eq([r?.semana,(r?.errores||[]).filter(e=>e.tipo==='CIERRE_PROTEGIDO').map(e=>e.semana)],[SEM[n],n===1?[40]:[]],`Revertir la baja del 02/01 de la persona ${n}: el cierre autorizado de S40 sólo protege a quien le toca ${typeof r==='string'?r:''}`);}
 });
 // — Traslado de centro: los días propios viajan con la persona
 let op=0;const dias14=n=>v(`select jsonb_agg((q->>'desde')||'/'||(q->>'hasta') order by g) from(select g,platinum_internal.calendario_periodo($1,g::date) q from generate_series(timestamp '2026-12-28','2027-01-10','1 day') g) z`,[n]);
 const tras=(o,d,modo,n,mas={})=>intento('select control_transferir_trabajador($1)',[{origen:ob(o),destino:ob(d),modo,fecha:'2026-12-30',operacion:'op'+(++op),personas:[{id:id(n),...mas}]}]);
 const creditos=async(n,desde40,desde41,dif=true)=>{await db.exec('set local session_replication_role=replica');
  const f={S40:desde40,S41:desde41},e={S40:'SUSPENDER',S41:'SUSPENDER',_fechas:f};
  await db.query(`insert into descuentos(id,trabajador_id,obra_id,tipo,motivo,monto,recurrente,semana,excepciones,ajustes_semana) select idw(9000+$1*10+k),idw($1),w.obra_id,case when k=3 then 'FALTA' when k=4 then 'OTRO' else 'PRESTAMO' end,'x',100*k,k<3,case when k=3 then 'S40' when k=4 then 'S41' else '' end,case when k=1 then $2::jsonb else '{}' end,case k when 2 then $3::jsonb else '{}'::jsonb end from trabajadores w,generate_series(1,4) k where w.id=idw($1)`,[n,e,{S40:{importe:50},S41:{importe:60}}]);
  if(dif)await db.query(`insert into diferenciales(id,obra_id,trabajador_id,semana,monto) select idw(9900+$1),obra_id,id,41,77 from trabajadores where id=idw($1)`,[n]);await db.exec('set local session_replication_role=default');};
 const trasNormal=async r=>{const x=r?.personas?.[0];if(!x)return r;const t=x.nuevo_id||x.trabajador_id;return{ok:x.ok,motivo:x.motivo,avisos:x.avisos,movidos:x.movidos,no:x.no_trab,dias:await dias14(t),
  desc:await filas(`select obra_id=(select obra_id from trabajadores where id=$1) aqui,tipo,monto,semana,activo,excepciones,ajustes_semana from descuentos where trabajador_id=$1 order by activo,tipo,monto,obra_id`,[t]),dif:await filas(`select semana,monto,activo from diferenciales where trabajador_id=$1 order by activo,semana`,[t])};};
 const F=(a,b)=>({desde:a,hasta:b});
 await escenario('Traslado con días propios',async()=>{await montar();
  for(const[n,o,d,s40,s41,q]of[[1,1,3,P1,F('2027-01-04','2027-01-10'),'35,36'],[21,2,3,P21,F('2027-01-01','2027-01-10'),'35,36'],[21,2,1,P21,F('2027-01-01','2027-01-10'),'40,41']])for(const modo of['A','B','C','RC']){
   await db.exec('savepoint t');await creditos(n,s40,s41,d===3);const a=await dias14(id(n)),k=q.split(',').map(x=>'S'+x);
   if(modo==='RC'){await db.exec('set local session_replication_role=replica');await db.query(`update trabajadores set estatus='BAJA',fecha_baja='2026-12-30' where id=idw($1)`,[n]);await db.exec('set local session_replication_role=default');}
   const r=await tras(o,d,modo,n),x=r?.personas?.[0],t=x?.nuevo_id||id(n),m=`Traslado ${modo} de la persona ${n} del centro ${o} al ${d}`;
   ok(x?.ok===true,m+': '+JSON.stringify(typeof r==='string'?r:x).slice(0,300));if(x?.ok){
   eq(await dias14(t),a,m+': conserva sus catorce días');
   eq(await v(`select string_agg(clave_operativa::text,',' order by parte) from platinum_internal.parametros_nomina_personas where trabajador_id=$1 and obra_id=$2`,[t,ob(d)]),q,m+': con los números del centro nuevo');
   eq((x.avisos||[]).filter(y=>/calendario del centro nuevo|parámetros de nómina propios/.test(y)),[],m+': no pierde excepciones ni ajustes');
   const c=await filas(`select excepciones e,ajustes_semana a from descuentos where trabajador_id=$1 and obra_id=$2 and activo and recurrente order by monto`,[t,ob(d)]);
   eq([Object.keys(c[0]?.e||{}).filter(z=>z[0]==='S').sort(),c[0]?.e?._fechas?.[k[0]],c[0]?.e?._fechas?.[k[1]],Object.keys(c[1]?.a||{}).sort()],[k,s40,s41,k],m+': sus retenciones siguen en las mismas fechas');
   if(modo==='A')eq(await filas(`select tipo,semana from descuentos where trabajador_id=$1 and obra_id=$2 and activo and not recurrente order by tipo`,[t,ob(d)]),[{tipo:'FALTA',semana:k[0]},{tipo:'OTRO',semana:k[1]}],m+': sus capturas de semanas abiertas pasan al número nuevo');
   if(modo==='A'&&d===3)eq(await v(`select string_agg(semana||':'||monto::int,',') from diferenciales where trabajador_id=$1 and obra_id=$2 and activo`,[t,ob(d)]),k[1].slice(1)+':77',m+': y su diferencial');}
   await db.exec('rollback to t');}
  // Centro nuevo con otras dos nóminas partidas: no se pueden copiar los días; se avisa y no se guarda nada a medias.
  await guardar({fecha:'2027-01-04',corte:'2027-01-06',primera:{fecha_pago:'2027-01-06'},segunda:{fecha_pago:'2027-01-15'},obras:[ob(3)]});
  const r=await tras(2,3,'A',21),x=r?.personas?.[0];ok(x?.ok===true&&x.avisos.some(y=>/parámetros de nómina propios/.test(y)),'Si el calendario del centro nuevo no los admite, se avisa '+JSON.stringify(x||r).slice(0,300));
  eq(await v(`select count(*)::int from platinum_internal.parametros_nomina_personas where trabajador_id=idw(21) and obra_id=ob(3)`),0,'y no se copia nada a medias');
 });
 // De ida y vuelta: al volver valen los días que trae, no los que dejó.
 await escenario('Traslado de ida y vuelta',async()=>{await montar();const suyos=o=>v(`select string_agg(clave_operativa||' '||desde||'/'||hasta,', ' order by parte) from platinum_internal.parametros_nomina_personas where trabajador_id=idw(1) and obra_id=ob($1)`,[o]),bien=(r,m)=>ok(r?.personas?.[0]?.ok===true,m+' '+JSON.stringify(r).slice(0,260));
  for(const[t,q,s]of[['cambia sus días',{...PARTIDA,obras:[ob(3)],personas:[id(1)]},'40 2026-12-28/2026-12-31, 41 2027-01-01/2027-01-10'],['se le quitan',{...PARTIDA,obras:[ob(3)],personas:[id(1)],quitar:true},null],['no cambia nada',null,'40 2026-12-28/2027-01-03, 41 2027-01-04/2027-01-10']]){await db.exec('savepoint t');
   bien(await tras(1,3,'A',1),'Ida');eq(await suyos(3),'35 2026-12-28/2027-01-03, 36 2027-01-04/2027-01-10','En el centro nuevo conserva su semana completa');if(q)await guardar(q);const d=await dias14(id(1));bien(await tras(3,1,'A',1),'Vuelta');
   eq(await suyos(1),s,`Allá ${t}: al volver no reviven los días que dejó`);if(s)eq(await dias14(id(1)),d,`Allá ${t}: y conserva los catorce días que traía`);await db.exec('rollback to t');}});
 // Hoy semanal, con quincenas autorizadas de antes, en un centro que sólo admite periodos documentados.
 await igualQueAntes('Falta del 22/12 de quien no tiene días propios y antes cobró por quincena: igual que antes',async()=>{await db.exec(`set local session_replication_role=replica;insert into obras(id,nombre,empresa_codigo,fecha_inicio) values(ob(4),'CENTRO CUATRO','JIRE','2026-03-30');
   insert into trabajadores(id,obra_id,no_trab,nombres,primer_apellido,estatus,periodo_pago,fecha_alta,sd,sdi,sal_semanal,rfc) values(idw(61),ob(4),61,'PERSONA 61','APELLIDO','ACTIVO','SEMANAL','2026-05-04',362,380,2400.26,'PRUE900161AB1');
   insert into platinum_internal.periodos_nomina(obra_id,empresa_codigo,ejercicio,periodicidad,numero_noi,desde,hasta,clave_operativa,procedencia) values(ob(4),'JIRE',2026,'QUINCENAL',23,'2026-12-01','2026-12-15',100,'{}'),(ob(4),'JIRE',2026,'SEMANAL',51,'2026-12-21','2026-12-27',39,'{}'),(ob(4),'JIRE',2026,'SEMANAL',52,'2026-12-28','2027-01-03',40,'{}');
   insert into control_cierres_nomina(id,obra_id,semana,periodo,estado,formula_version,snapshot,snapshot_sha256,creado_por,total_neto) select idw(6000+s),ob(4),s,p,'AUTORIZADO','v',jsonb_build_object('desde',d,'hasta',h,'modelo',jsonb_build_object('filas',jsonb_build_array(jsonb_build_object('w',jsonb_build_object('id',idw(61),'sal_semanal',m))))),md5(s::text),'aaaaaaaa-0000-0000-0000-000000000001',1 from(values(100,'QUINCENAL','2026-12-01','2026-12-15',5000),(39,'SEMANAL','2026-12-21','2026-12-27',2400.26)) x(s,p,d,h,m);set local session_replication_role=default`);
  const r=await intento('select control_calendario_trabajador($1,$2)',['PREVISUALIZAR',{trabajador_id:id(61),fecha:'2026-12-22'}]);ok(typeof r!=='string'&&r.retroactivo===true&&r.trabajador_origen?.sal_semanal===2400.26,'Falta retroactiva en un centro con quincenas anteriores '+JSON.stringify(r).slice(0,260));if(typeof r!=='string')delete r.firma;return r;});
 await escenario('Traslado sin días propios',async()=>{for(const partido of[false,true])for(const modo of['A','B','C','RC'])await igualQueAntes(`Traslado ${modo} de quien no tiene días propios (centro ${partido?'partido':'normal'}): igual que antes`,async()=>{
   if(partido)await guardar({...PARTIDA,obras:[ob(1)]});await creditos(2,partido?P21:P1,partido?F('2027-01-01','2027-01-10'):F('2027-01-04','2027-01-10'));
   if(modo==='RC'){await db.exec('set local session_replication_role=replica');await db.query(`update trabajadores set estatus='BAJA',fecha_baja='2026-12-30' where id=idw(2)`);await db.exec('set local session_replication_role=default');}
   return trasNormal(await tras(1,3,modo,2));});});
 if(process.env.VERBOSO){console.log('Previo a la migración, diferencial entre centros con el mismo calendario:',await enPrevia(async()=>{await creditos(21,P21,P21);const r=await tras(2,1,'A',21);return JSON.stringify(r?.personas?.[0]||r);}));}
 await escenario('Traslado: una sola firma',async()=>{eq(await filas(`select proname n,count(*)::int c from pg_proc where proname in('traslado_semana','traslado_claves') group by 1 order by 1`),[{n:'traslado_claves',c:1},{n:'traslado_semana',c:1}],'traslado_semana y traslado_claves quedan con una sola firma');});
 // — Conciliación NOI: caso «sin servicio» (alta y baja en la misma nómina) con los días de la persona
 await escenario('NOI: sin servicio con días propios',async()=>{await montar();await hoy('2027-01-12');
  for(const[n,o,s,alta,baja]of[[1,1,40,'2026-12-29','2027-01-02'],[2,1,41,'2027-01-02','2027-01-05'],[21,2,41,'2027-01-02','2027-01-05']]){const cr=await crear(o,s,N(o===1?3:22));ok(!!cr?.cierre_id,'Cierre '+JSON.stringify(cr).slice(0,140));
   await db.exec('set local session_replication_role=replica');await db.query(`update trabajadores set fecha_alta=$2,estatus='BAJA',fecha_baja=$3 where id=idw($1)`,[n,alta,baja]);await db.exec('set local session_replication_role=default');
   const c=await intento(`select platinum_internal.baja_clasificar(w,$2,$3,'SIN_SERVICIO_CONFIRMADO',gen_random_uuid()) from trabajadores w where id=idw($1)`,[n,baja,s]);
   await db.query('update control_altas_bajas_cortas set neto_noi=0,dias_pagados_noi=0 where trabajador_id=idw($1)',[n]);
   const f=await centro(o,s),r=await intento('select control_noi_sin_servicio($1)',[cr.cierre_id]);eq(Array.isArray(r)?r.map(x=>[x.trabajador_id,x.desde,x.hasta]):r,[[id(n),f.desde,f.hasta]],`El cero de NOI de la persona ${n} (${alta} a ${baja}) en S${s} se reconoce como sin servicio ${c}`);}
 });
 await escenario('Finiquito transferido: no admite otro cheque',async()=>{await montar();await hoy('2027-01-05');
  await db.exec(`update trabajadores set estatus='BAJA',fecha_baja='2027-01-02',monto_finiquito=900 where id in(idw(1),idw(2));set local session_replication_role=replica;
   insert into control_finiquitos_transferencia(obra_id,trabajador_id,anio,semana,importe,estado,motivo,registrado_por) values(ob(1),idw(1),2026,40,900,'DECLARADO_POR_ADMIN','Prueba de transferencia',auth.uid()),(ob(1),idw(2),2027,41,900,'DECLARADO_POR_ADMIN','Prueba de transferencia',auth.uid());set local session_replication_role=default`);
  for(const n of[1,2])ok(/autorizado por transferencia/.test(await intento(`insert into cheques(id,obra_id,trabajador_id,no_trab,nombre,semana,importe,tipo_pago,estatus) values(gen_random_uuid(),ob(1),idw($1),$1,'P',$2,900,'FINIQUITO','PENDIENTE') returning 1`,[n,'S'+SEM[n]])),`Con el finiquito de la persona ${n} transferido en S${SEM[n]} no se genera otro cheque`);
 });
 // — Parámetros: a quien ya cobró no se le quitan días
 await escenario('Ya cobraron',async()=>{await montar();
  const pago=(n,o,m)=>db.query(`insert into pagos(obra_id,trabajador_id,semana,importe,fecha_pago,folio_lote) values(ob($2),idw($1),'S40',$3,'2026-12-30','F'||$4)`,[n,o,m,String(n)]),cheque=(n,o,m,est,tipo='CHEQUE')=>db.query(`insert into cheques(obra_id,trabajador_id,no_trab,nombre,semana,importe,tipo_pago,estatus,num_cheque) values(ob($2),idw($1),$1,'P','S40',$3,$5,$4,'9'||$6)`,[n,o,m,est,tipo,String(n)]);
  const res=async(q,antes=async()=>{})=>{await db.exec('savepoint y');await db.exec('set local session_replication_role=replica');await antes();await db.exec('set local session_replication_role=default');const r=await prever(q);await db.exec('rollback to y');
   const lista=r.planes||r.centros;if(!lista)return Object.keys(r);return[].concat(...lista.map(c=>[...(c.bloqueos||[]).filter(x=>x.tipo==='PAGADOS').map(x=>'BLOQUEA '+x.texto.match(/#\d+(, #\d+)*/)[0]),...(c.avisos||[]).filter(x=>x.tipo==='PAGADOS').map(x=>'AVISA '+x.texto.match(/#\d+(, #\d+)*/)[0])]));};
  const c1={...COMPLETA,obras:[ob(1)]},c2={...PARTIDA,obras:[ob(2)]};
  eq(await res({...c1,personas:[id(2)]}),[],'Nadie ha cobrado: sin avisos');
  eq(await res({...c1,personas:[id(2)]},()=>pago(2,1,2400.26)),[],'NOI ya pagó los siete días y se fijan siete: sin avisos');
  eq(await res({...c1,personas:[id(2)]},()=>pago(2,1,1371.58)),['AVISA #2'],'Cobró cuatro días y se fijan siete: avisa que falta la diferencia');
  eq(await res({...c2,personas:[id(22)]},()=>pago(22,2,2400.26)),['BLOQUEA #22'],'Cobró siete días y se le quieren dejar cuatro: no se permite');
  eq(await res({...c2,personas:[id(22)]},()=>cheque(22,2,2400.26,'EXPEDIDO')),['BLOQUEA #22'],'Lo mismo si cobró con cheque');
  eq(await res({...c2,personas:[id(22)]},()=>cheque(22,2,2400.26,'PENDIENTE')),[],'Un cheque sin expedir no cuenta como cobro');
  eq(await res({...c2,personas:[id(22)]},()=>pago(22,2,1371.58)),[],'Cobró cuatro días y se fijan cuatro: sin avisos');
  eq(await res({...c2,personas:[id(21)],quitar:true},()=>pago(21,2,1371.58)),['AVISA #21'],'Al quitarle sus días a quien cobró cuatro se avisa la diferencia');
  eq(await res({...c1,personas:[id(1)],quitar:true},()=>pago(1,1,2400.26)),['BLOQUEA #1'],'Quitarle la semana completa a quien ya la cobró no se permite');
  eq(await res({...c2,personas:[id(22),id(23)]},async()=>{await pago(22,2,2400.26);await pago(23,2,1371.58);}),['BLOQUEA #22'],'En un grupo sólo se señala a quien cobró de más');
 });
 await escenario('RESOLVER con y sin persona',async()=>{await montar();
  const r=(o,fecha,t)=>intento('select control_periodos_nomina($1,$2)',['RESOLVER',{obra_id:ob(o),fecha,periodicidad:'SEMANAL',...(t?{trabajador_id:id(t)}:{})}]).then(x=>typeof x==='string'?x:[x.semana,x.desde,x.hasta]);
  eq(await r(1,'2027-01-02'),[41,'2027-01-01','2027-01-10'],'Centro partido, 02/01');eq(await r(1,'2027-01-02',2),[41,'2027-01-01','2027-01-10'],'Quien sigue al centro');eq(await r(1,'2027-01-02',1),[40,'2026-12-28','2027-01-03'],'Quien trabaja la semana completa');
  eq(await r(2,'2027-01-02'),[40,'2026-12-28','2027-01-03'],'Centro normal');eq(await r(2,'2027-01-02',21),[41,'2027-01-01','2027-01-10'],'Quien la parte en un centro normal');});
 await escenario('ISR del mes',async()=>{await montar();await hoy('2026-12-31');
  const g=n=>intento('select control_isr_mes_semanal($1,$2)',['GUARDAR',{obra_id:ob(1),ejercicio:2026,confirmado:true,desde:'2026-12-28',hasta:'2026-12-31',origen:'PLATAFORMA',filas:[{trabajador_id:id(n),no_trab:n,nombre:'PERSONA '+n+' APELLIDO',sd:362,gravable_total:8000,gravable_acumulado:6552,impuesto_local:0,isr_acumulado:120,aguinaldo_gravado:0,aguinaldo_isr:0,criterio_limite_inferior:'TARIFA_SAT'}]}]);
  const a=await g(1),b=await g(2);ok(/#1 termina en enero/.test(a),'A quien trabaja la semana completa no se le ajusta diciembre: '+JSON.stringify(a).slice(0,200));ok(!/termina en enero/.test(JSON.stringify(b)),'A quien cierra el 31/12 no se le rechaza por eso: '+JSON.stringify(b).slice(0,200));if(process.env.VERBOSO)console.log('ISR persona 2:',JSON.stringify(b).slice(0,200));});
 await escenario('Aguinaldo: fecha de pago de cada persona',async()=>{await montar();
  const f=async(ids,pago='2027-01-02')=>{const r=await v(`select platinum_internal.aguinaldo_contexto_ciclo($1::uuid[],2026,'2026-12-31',$2,'2026-12-30')`,[ids.map(id),pago]);return Object.fromEntries(r.personas.map(x=>[+x.trabajador_id.slice(-3),[x.fecha_pago,x.fiscal_anual.anio,x.huella_fuentes]]));};
  const j=await f([1,2,3,21,22]);eq(Object.fromEntries(Object.entries(j).map(([k,x])=>[k,x[0]])),{1:'2026-12-30',2:'2027-01-08',3:'2027-01-08',21:'2027-01-08',22:'2027-01-01'},'Pago del 02/01 según la nómina de cada persona y la fecha de pago que se le fijó');
  for(const n of[1,2,21])eq((await f([n]))[n],j[n],`La persona ${n} da lo mismo sola que en grupo`);});
 await igualQueAntes('Aguinaldo: sin días propios, contexto y huellas iguales que antes',()=>v(`select platinum_internal.aguinaldo_contexto_ciclo(array[idw(1),idw(2),idw(21),idw(41)],2026,'2026-12-31','2026-12-30','2026-12-30')`).then(x=>({...x,coberturas:[...x.coberturas].sort((a,b)=>a.obra_id<b.obra_id?-1:1)})));
 await escenario('Banco: periodo de cada persona',async()=>{await montar();const cr=await crear(1,40,N(1,2),{1:P1});
  await db.exec('set local session_replication_role=replica');await db.query(`insert into control_conciliacion_noi(cierre_id,obra_id,trabajador_id,trabajador_numero,trabajador_nombre,tipo_calculo,monto_platinum,monto_noi) select $1,ob(1),idw(n),n,'P','NOMINA',2400.26,2400.26 from generate_series(1,2) n`,[cr.cierre_id]);await db.exec('set local session_replication_role=default');
  const r=await intento(`select platinum_internal.banco_fuentes_personas(ob(1),2026,'SEMANAL',array[40],null,null)`);eq(Array.isArray(r)?r.map(x=>[+x.trabajador_id.slice(-3),x.desde,x.hasta,x.importe,x.fuente.desde,x.fuente.hasta]):r,[[1,'2026-12-28','2027-01-03',2400.26,'2026-12-28','2026-12-31'],[2,'2026-12-28','2026-12-31',2400.26,'2026-12-28','2026-12-31']],'El banco busca el pago con los días de la persona y su fuente sigue siendo la del cierre');});
 // — INFONAVIT y permisos: como los llama la pantalla, sin privilegios de administrador de la base
 const comoUsuario=async(sql,p)=>{await db.exec('savepoint rol');await db.exec('set local role authenticated');const r=await intento(sql,p);await db.exec('rollback to rol');return r;};
 await escenario('INFONAVIT: inicio de la nómina de cada persona',async()=>{await montar();await db.exec(`grant usage on schema auth,extensions to authenticated;grant execute on all functions in schema auth,extensions to authenticated;grant all on all tables in schema public to authenticated;set local session_replication_role=replica;update obras set registro_patronal='Y1234567890' where id in(ob(1),ob(2));update trabajadores set nss=lpad(id_n::text,11,'0') from(select id i,no_trab id_n from trabajadores) z where z.i=id;
   insert into descuentos(id,trabajador_id,obra_id,tipo,monto,recurrente,numero_credito,modalidad,factor,cuota_mensual) select idw(800+n),idw(n),case when n<20 then ob(1) else ob(2) end,'INFONAVIT',100,true,lpad(n::text,10,'0'),'CUOTA_FIJA',400,400 from unnest(array[1,2,21,22]) n;
   insert into infonavit_avisos_importaciones(id,empresa_codigo,registro_patronal,archivo_nombre,archivo_sha256,fecha_corte,avisos,comparacion) select idw(850+n),'PLATINUM','Y1234567890','a.pdf',lpad(n::text,64,'0'),'2026-12-29',jsonb_build_array(jsonb_build_object('nss',lpad(n::text,11,'0'),'credito',lpad(n::text,10,'0'),'folio','R'||lpad(n::text,12,'0'),'tipo','MODIFICACION','modalidad','CUOTA_FIJA','fecha_aviso','2026-12-28','factor',900)),'[]' from unnest(array[1,2,21,22]) n;set local session_replication_role=default`);
  const conf=async(n,d)=>{const pl=await comoUsuario('select infonavit_plan_cambios(idw(850+$1),$2)',[n,d]);if(!Array.isArray(pl)||!pl.length)return'sin plan '+JSON.stringify(pl);return comoUsuario('select infonavit_confirmar_cambios(idw(850+$1),$2,$3,$4,$5)',[n,'2026-12-29',d,'Aviso de prueba',JSON.stringify(pl.map(x=>({folio:x.folio,descuento_id:x.descuento_id,huella:x.huella})))]);};
  for(const[n,bien,mal]of[[1,'2027-01-04','2027-01-01'],[2,'2027-01-01','2027-01-04'],[21,'2027-01-01','2027-01-04'],[22,'2027-01-04','2027-01-01']]){const a=await conf(n,bien),b=await conf(n,mal);eq(a?.aplicados,1,`La cuota nueva de la persona ${n} empieza el ${bien} ${JSON.stringify(a).slice(0,200)}`);ok(/Elige el inicio del periodo/.test(b),`…y no el ${mal} ${JSON.stringify(b).slice(0,200)}`);}});
 await escenario('Permisos',async()=>{await montar();
  eq(await comoUsuario(`select desde::text from platinum_internal.periodo_propio(ob(1),idw(1),40)`),'2026-12-28','La pantalla puede consultar los días de una persona');
  for(const q of['select count(*) from platinum_internal.parametros_nomina_personas','select count(*) from platinum_internal.periodos_propios(ob(1),40)',`select platinum_internal.periodo_propio_admite(ob(1),'X',40,'2026-12-28','2027-01-03')`,`select platinum_internal.parametros_nomina_trasladar(ob(1),ob(2),idw(1),idw(1),'2026-12-30')`,'select platinum_internal.fuente(ob(1),40)',`select platinum_internal.periodo_fechas_de(ob(1),idw(1),40)`,`select platinum_internal.semana_de_fecha_de(ob(1),idw(1),'2027-01-02')`,`select platinum_internal.periodo_parametros_de(ob(1),idw(2),'2027-01-02')`,`select platinum_internal.periodo_fecha_pago_de(ob(2),idw(21),'2026-12-28')`])ok(/permission denied/.test(await comoUsuario(q)),'La pantalla no puede leer directamente: '+q+' → '+JSON.stringify(await comoUsuario(q)).slice(0,120));
  eq(await v(`select coalesce(string_agg(p.oid::regprocedure::text,', '),'') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in('public','platinum_internal') and not p.prosecdef and p.prosrc ~ 'platinum_internal\\.(parametros_nomina_personas [a-z]|periodos_propios\\(|periodo_propio_admite\\()' and has_function_privilege('authenticated',p.oid,'execute')`),'','Ninguna función que lea la tabla o las listas con permisos del usuario queda a su alcance');
  eq(await v(`select coalesce(string_agg(p.oid::regprocedure::text,', '),'') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='platinum_internal' and p.prosrc ~ 'parametros_nomina_personas|periodo_propio' and has_function_privilege('anon',p.oid,'execute')`),'','Nada queda al alcance de quien no inició sesión');});
 if(process.env.VERBOSO)for(const[nom,x]of[['antes',previa],['después',db]]){const g=db;db=x;await db.exec(`begin;set local session_replication_role=replica;insert into trabajadores(id,obra_id,no_trab,nombres,primer_apellido,contratista,estatus,periodo_pago,fecha_alta,sd,sdi,sal_semanal,rfc,puesto) select idw(n),ob(1),n,'P'||n,'A','CASA','ACTIVO','SEMANAL','2026-05-04',362,380,2400.26,'X'||n,'PEON' from generate_series(1001,1300) n;set local session_replication_role=default`);
   if(x===g){await montar();await guardar({...COMPLETA,obras:[ob(1)],personas:Array.from({length:150},(_,i)=>id(1001+i))});}
   const med=async(q,k=5)=>{const t=[];for(let i=0;i<k;i++){const a=performance.now();await db.exec(q);t.push(performance.now()-a);}return Math.round(t.sort((a,b)=>a-b)[k>>1]);};
   console.log('300 personas,',nom,'· fuente',await med('select platinum_internal.fuente(ob(1),40)'),'ms · guardar_fuente en 300 fichas',await med(`update trabajadores set sd=sd+1 where obra_id=ob(1)`,3),'ms');await db.exec('rollback');db=g;}
 // — Otros procesos que usan los días de la persona: cheques, faltas, recursos humanos
 await escenario('Cheques: periodo de cada persona',async()=>{await montar();await hoy('2027-01-12');
  for(const[n,o]of[[1,1],[2,1],[21,2],[22,2]]){const cr=await crear(o,40,N(o===1?1:21,o===1?3:23),o===1?{1:P1}:{21:P21});ok(!!cr?.cierre_id||/ya existe|versi/i.test(JSON.stringify(cr)),'Cierre '+JSON.stringify(cr).slice(0,120));
   const p=await intento('select control_cheque_crear($1,$2)',['PREPARAR',{obra_id:ob(o),semana:40,trabajador_id:id(n),concepto:'NOMINA'}]);if(process.env.VERBOSO)console.log('Cheque',n,JSON.stringify(p).slice(0,420));
   ok(typeof p!=='string'||!/does not exist|ambiguous|record|type/.test(p),`Preparar el cheque de la persona ${n} no falla por la consulta ${JSON.stringify(p).slice(0,200)}`);}
  await db.exec(`set local session_replication_role=replica;insert into cheques(obra_id,trabajador_id,no_trab,nombre,semana,importe,tipo_pago,estatus,num_cheque) select case when n<20 then ob(1) else ob(2) end,idw(n),n,'PERSONA '||n,'S40',1000,'CHEQUE','EXPEDIDO','90'||n from unnest(array[1,2,21,22]) n;set local session_replication_role=default`);
  const l=await intento('select control_cheques_listar($1)',[{}]);if(process.env.VERBOSO)console.log('Lista',JSON.stringify(l).slice(0,900));const L=l?.filas||l?.cheques||l?.items||[];
  eq(Object.fromEntries(L.filter(x=>x.semana==='S40'||+x.semana===40).map(x=>[x.no_trab,x.periodo?.desde?[x.periodo.desde,x.periodo.hasta]:x.periodo]).sort((a,b)=>a[0]-b[0])),{1:['2026-12-28','2027-01-03'],2:['2026-12-28','2026-12-31'],21:['2026-12-28','2026-12-31'],22:['2026-12-28','2027-01-03']},'La lista de cheques muestra el periodo de cada persona');});
 await escenario('Recursos humanos: sincronizar',async()=>{await montar();await hoy('2027-01-03');
  await db.exec(`set local session_replication_role=replica;update trabajadores set estatus='BAJA',fecha_baja='2027-01-02' where id in(idw(1),idw(2),idw(21),idw(22));set local session_replication_role=default`);
  for(const[o,s]of[[1,40],[1,41],[2,40],[2,41]]){const r=await intento('select platinum_internal.rrhh_mutar($1,$2)',['SINCRONIZAR',{obra_id:ob(o),semana:s,confirmacion:'REVISAR HISTORICO',motivo:'Prueba histórica'}]);if(typeof r==='string'&&r[0]==='!')ok(false,`Sincronizar ${o}/${s}: ${r}`);}
  eq(await filas(`select right(trabajador_id::text,3)::int n,string_agg(semana::text,',' order by semana) s from rrhh_procesos where tipo='BAJA' group by 1 order by 1`),[1,2,21,22].map(n=>({n,s:String(SEM[n])})),'La baja del 02/01 queda en la nómina de cada persona');});
 // — FIN
 console.log(fallas.length?'✗ '+fallas.length+' de '+hechas+' comprobaciones fallaron:\n'+fallas.map(f=>' - '+f).join('\n'):'Procesos por persona (PostgreSQL local): '+hechas+' comprobaciones correctas.');
 if(fallas.length)process.exit(1);
})().catch(e=>{console.error(e);process.exit(1);});
