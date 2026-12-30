// 30/12/2026. Parámetros de nómina: las faltas que ya estaban capturadas se vuelven a calcular en el mismo guardado, en PostgreSQL local
// (PGlite) con el calendario del trabajador real y datos ficticios. Cada falta conserva su fecha y pasa a la nómina de su día; lo que no
// se puede recalcular solo sigue deteniendo el cambio; si algo no corresponde, no se guarda nada.
'use strict';
const SOP=require('./soporte_parametros_personas_pg.cjs'),crypto=require('crypto');
if(!SOP.privados()){console.log('ALCANCE PÚBLICO: la prueba PostgreSQL de las faltas por persona requiere las definiciones privadas; no se cuenta como ejecutada.');process.exit(0);}
const PGlite=SOP.motor();
(async()=>{
 const db=new PGlite();let hechas=0,punto=0;const fallas=[];
 const ok=(c,m)=>{hechas++;if(c!==true)fallas.push(m);};
 const v=async(s,p)=>{const r=(await db.query(s,p)).rows[0];return r?Object.values(r)[0]:null;},filas=async(s,p)=>(await db.query(s,p)).rows;
 const eq=(a,b,m)=>{const c=JSON.stringify(a)===JSON.stringify(b);ok(c,m+(c?'':` → ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`));};
 const escenario=async(t,f)=>{await db.exec('begin');try{await f();}catch(e){hechas++;fallas.push(`${t}: ${e.message}${e.where?' · '+String(e.where).slice(0,400):''}`);}finally{await db.exec('rollback');}};
 const intento=async f=>{const n='p'+(++punto);await db.exec('savepoint '+n);try{const r=await f();await db.exec('release '+n);return r;}catch(e){await db.exec('rollback to '+n);return '!'+e.message;}};
 const falla=async(f,re,m)=>{const r=await intento(f);ok(typeof r==='string'&&r[0]==='!'&&re.test(r),`${m} → ${JSON.stringify(r).slice(0,300)}`);};
 await db.exec(SOP.base());await db.exec(SOP.SEMILLA);for(const m of SOP.migraciones())await db.exec(m);await db.exec(SOP.RELOJ);
 if(!await v('select count(*)::int from catalogo_incidencias where id=2'))await db.exec(`insert into catalogo_incidencias(id,nombre,clase,afecta_septimo,afecta_ptu,afecta_infonavit,automatismo,fuente) values(2,'FALTA INJUSTIFICADA','AUSENTISMO',true,true,false,'FALTA','Prueba'),(3,'PERMISO','AUSENTISMO',false,false,false,'MANUAL_VALIDADO','Prueba') on conflict do nothing`);
 const id=n=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0'),ob=n=>'0b000000-0000-0000-0000-'+String(n).padStart(12,'0');
 const PARTIDA={fecha:'2026-12-28',corte:'2026-12-31',primera:{fecha_pago:'2026-12-30'},segunda:{fecha_pago:'2027-01-08'}},COMPLETA={...PARTIDA,corte:'2027-01-03'};
 const rpc=(a,j)=>v('select control_parametros_nomina($1,$2)',[a,j]),prever=q=>rpc('PREVER',q);
 const enviar=(q,p,faltas)=>rpc('GUARDAR',{...q,...(faltas===undefined?{}:{faltas}),firma:p.firma,confirmado:true,referencia:'Prueba'});
 // Importe ficticio: 100 por falta en la primera nómina y 200 en la segunda; el servidor sólo comprueba que corresponda.
 const importes=p=>p.centros.flatMap(c=>(c.faltas||[]).map(x=>({trabajador_id:x.trabajador_id,primera:x.primera.length?x.primera.length*100:null,segunda:x.segunda.length?x.segunda.length*200:null})));
 const guardar=async q=>{const p=await prever(q);return enviar(q,p,importes(p));};
 const cal=(a,j)=>v('select control_calendario_trabajador($1,$2)',[a,j]);
 const capturar=async(n,fecha,grupo,extra={})=>{
  const q0=await cal('PREVISUALIZAR',{trabajador_id:id(n),fecha}),d=q0.destino,dias=Math.round((Date.parse(d.hasta)-Date.parse(d.desde))/864e5)+1,f=(q0.eventos||[]).filter(e=>e.clase==='AUSENCIA').length+1;
  const j={trabajador_id:id(n),fecha,clase:'AUSENCIA',id_incidencia:2,monto:grupo,monto_grupo:grupo,clave_idempotencia:crypto.randomUUID(),contrato:{_periodo_nomina:{desde:d.desde,hasta:d.hasta},_calculo_incidencia:{version:1,motor_nomina:'SEMANAL_V1',modo:'AUTOMATICO',faltas:f,incapacidad_imss:0,premios:0,sd:362,sdi:380,sueldo_registrado:2400.26,dias}},...extra};
  const q=await cal('PREVISUALIZAR',j);return cal('GUARDAR',{...j,firma:q.firma,confirmar_importe:true});};
 const SEIS=['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-02','2027-01-03'];
 const seis=async n=>{for(let i=0;i<6;i++)await capturar(n,SEIS[i],i<4?300*(i+1):350*(i-3));};
 const descuentos=n=>filas(`select semana,monto::float8 monto,motivo,(ajustes_semana->'_calculo_incidencia'->>'faltas')::int f,(ajustes_semana->'_calculo_incidencia'->>'dias')::int d,ajustes_semana->'_periodo_nomina'->>'desde' de,ajustes_semana->'_periodo_nomina'->>'hasta' ha from descuentos where trabajador_id=$1 and activo and not recurrente order by semana`,[id(n)]);
 const eventos=n=>v(`select string_agg(to_char(i.fecha_aplicacion,'DD')||':'||i.semana_aplicacion||':'||i.semana_origen||':'||i.desde_aplicacion||'/'||i.hasta_aplicacion||':'||(d.activo and d.semana='S'||i.semana_aplicacion)::text,' ' order by i.fecha_aplicacion) from incidencias_empleados i join descuentos d on d.id=i.descuento_id where i.empleado_id=$1 and i.estado='APLICADO'`,[id(n)]);

 // 1. Lo que pasó el 29/12: el centro partió la semana, se capturaron las faltas y después a esas personas se les paga la semana completa.
 const montar=async()=>{await rpc('PREVER',{...PARTIDA,obras:[ob(1)]}).then(p=>enviar({...PARTIDA,obras:[ob(1)]},p));await seis(1);await seis(2);await capturar(3,'2027-01-02',350);await capturar(3,'2027-01-03',700);await capturar(4,'2026-12-29',300);};
 const TRES={...COMPLETA,obras:[ob(1)],personas:[id(1),id(2),id(3)]};
 await escenario('Pasar a semana completa',async()=>{await montar();
  eq((await descuentos(1)).map(d=>[d.semana,d.monto,d.f,d.d]),[['S40',1200,4,4],['S41',700,2,10]],'Montaje: cuatro faltas en la 40 y dos en la 41');
  const p=await prever(TRES),c=p.centros[0];
  eq(c.bloqueos,[],'Las faltas ya no detienen el cambio');
  ok(c.avisos.some(a=>a.tipo==='FALTAS'&&a.cantidad===3&&/3 personas.*se vuelve a calcular/.test(a.texto)),'Avisa que se vuelven a calcular '+JSON.stringify(c.avisos));
  eq(c.faltas.map(x=>[x.numero,x.primera.length,x.segunda.length,x.antes.map(a=>[a.semana,a.monto])]),[[1,6,0,[[40,1200],[41,700]]],[2,6,0,[[40,1200],[41,700]]],[3,2,0,[[41,700]]]],'El plan trae sus fechas ya repartidas y lo que hoy se descuenta');
  const xs=importes(p),uno=(c)=>xs.map((x,i)=>i?x:{...x,...c});
  await falla(()=>enviar(TRES,p),/su pantalla no envió los importes/,'Una pantalla sin actualizar no guarda');
  await falla(()=>enviar(TRES,p,xs.slice(1)),/Falta el importe recalculado de las faltas de #1/,'Ni con una persona de menos');
  await falla(()=>enviar(TRES,p,[...xs,xs[0]]),/Falta el importe recalculado/,'Ni repetida');
  await falla(()=>enviar(TRES,p,uno({primera:null})),/Revisa el importe recalculado/,'Ni sin importe');
  await falla(()=>enviar(TRES,p,uno({primera:-1})),/Revisa el importe recalculado/,'Ni negativo');
  await falla(()=>enviar(TRES,p,uno({primera:'NaN'})),/Revisa el importe recalculado/,'Ni con algo que no es un número');
  await falla(()=>enviar(TRES,p,uno({primera:5000})),/Revisa el importe recalculado/,'Ni mayor de lo que admite una captura');
  await falla(()=>enviar(TRES,p,uno({segunda:100})),/no corresponden a la semana 41/,'Ni en una nómina sin faltas');
  eq((await descuentos(1)).map(d=>d.monto),[1200,700],'Nada de eso dejó cambios a medias');
  const r=await enviar(TRES,p,xs);ok(r.guardados===1&&r.centros[0].faltas.length===3,'Guarda días e importes juntos');
  eq(await descuentos(1),[{semana:'S40',monto:600,motivo:'AUSENCIAS CALENDARIO · S40',f:6,d:7,de:'2026-12-28',ha:'2027-01-03'}],'Un solo descuento con las seis faltas en la nómina de siete días');
  eq(await eventos(1),SEIS.map(f=>`${f.slice(8)}:40:40:2026-12-28/2027-01-03:true`).join(' '),'Cada falta conserva su fecha y queda ligada a su descuento');
  eq((await descuentos(3)).map(d=>[d.semana,d.monto,d.f,d.de]),[['S40',200,2,'2026-12-28']],'Quien sólo faltó el 2 y 3 de enero pasa a la 40');
  eq((await descuentos(4)).map(d=>[d.semana,d.monto,d.f,d.d]),[['S40',300,1,4]],'La falta de quien sigue al centro no se toca');
  ok(await v(`select count(*)=1 and bool_and(jsonb_array_length(detalle->'personas')=3 and detalle->'personas'->0->'antes'->0->>'monto'='1200.00' and detalle->'personas'->0->'ahora'->0->>'faltas'='6') from control_bitacora where accion='RECALCULAR_FALTAS'`),'Queda en la bitácora con el antes y el después '+JSON.stringify(await v(`select detalle->'personas'->0 from control_bitacora where accion='RECALCULAR_FALTAS'`)).slice(0,300));
  ok(await v(`select count(*)=2 and bool_and(not activo) from descuentos where trabajador_id=$1 and monto in(1200,700)`,[id(1)]),'Los importes anteriores quedan retirados, no borrados');
  // Después se puede seguir usando el calendario: agregar otra falta y anular una.
  await capturar(3,'2026-12-28',555);eq((await descuentos(3)).map(d=>[d.semana,d.monto,d.f]),[['S40',555,3]],'Otra falta se suma al mismo descuento');
  const e=(await filas(`select id,version from incidencias_empleados where empleado_id=$1 and fecha_aplicacion='2027-01-03'`,[id(3)]))[0],j={trabajador_id:id(3),id:e.id,version:e.version,retirar_id:e.id,fecha:'2027-01-03',monto_grupo:222,contrato:{_periodo_nomina:{desde:'2026-12-28',hasta:'2027-01-03'},_calculo_incidencia:{version:1,motor_nomina:'SEMANAL_V1',modo:'AUTOMATICO',faltas:2,incapacidad_imss:0,premios:0}}};
  const q=await cal('PREVISUALIZAR',j);await cal('ANULAR',{...j,firma:q.firma,confirmar_importe:true});eq((await descuentos(3)).map(d=>[d.monto,d.f]),[[222,2]],'Y anular una recalcula las demás');
  // 2. De regreso al centro: las mismas fechas se reparten otra vez en dos nóminas.
  await guardar({fecha:'2026-12-28',obras:[ob(1)],personas:[id(1),id(2)],quitar:true});
  eq((await descuentos(1)).map(d=>[d.semana,d.monto,d.f,d.d,d.de,d.ha]),[['S40',400,4,4,'2026-12-28','2026-12-31'],['S41',400,2,10,'2027-01-01','2027-01-10']],'Al volver al centro, cuatro y dos faltas');
  ok(!(await prever({...COMPLETA,obras:[ob(1)],personas:[id(3)]})).centros[0].cambia,'La persona 3 sigue con lo suyo');
 });
 // 3. Sólo cambia una regla o el pago de una nómina: se recalculan las de esa nómina.
 await escenario('Cambiar sólo el pago de la primera',async()=>{await montar();const q={...PARTIDA,obras:[ob(1)],personas:[id(1)],primera:{fecha_pago:'2026-12-31'}},p=await prever(q);
  eq(p.centros[0].faltas.map(x=>[x.primera.length,x.segunda.length]),[[4,0]],'Sólo las de la nómina que cambia');await enviar(q,p,importes(p));
  eq((await descuentos(1)).map(d=>[d.semana,d.monto,d.f]),[['S40',400,4],['S41',700,2]],'La otra conserva su importe');});
 // 4. Todo el centro: también.
 await escenario('Todo el centro',async()=>{await montar();const q={...PARTIDA,corte:'2027-01-01',obras:[ob(1)]};await guardar(q);
  eq((await descuentos(1)).map(d=>[d.semana,d.f,d.d,d.ha]),[['S40',4,5,'2027-01-01'],['S41',2,9,'2027-01-10']],'Cambiar el corte del centro recalcula las faltas de todos');
  await guardar({fecha:'2026-12-28',obras:[ob(1)],restablecer:true});eq((await descuentos(2)).map(d=>[d.semana,d.f,d.d]),[['S40',6,7]],'Volver a semanas normales junta las seis');});
 // 5. Lo que no se recalcula solo sigue deteniendo el cambio, y dice de quién es.
 const bloquea=async(m,preparar,re=/^Hay 1 persona\(s\).*#1 \(S4[01]\)/)=>escenario(m,async()=>{await montar();await db.exec(`select set_config('platinum.calendario_rpc','on',true)`);await preparar();const c=(await prever(TRES)).centros[0];
  ok(c.bloqueos.some(b=>b.tipo==='CAPTURAS'&&re.test(b.texto))&&!c.faltas.some(x=>x.numero===1)&&c.faltas.length===2,`${m}: detiene sólo por la persona 1 → ${JSON.stringify([c.bloqueos,c.faltas.map(x=>x.numero)])}`);
  const p=await prever(TRES);await falla(()=>enviar(TRES,p,importes(p)),/faltas, percepciones o ajustes calculados/,m+': y no guarda');});
 await bloquea('Importe manual',()=>db.query(`update descuentos set ajustes_semana=jsonb_set(ajustes_semana,'{_calculo_incidencia}','{"modo":"MANUAL_CONFIRMADO","tipo_noi":2}') where trabajador_id=$1 and semana='S40'`,[id(1)]));
 await bloquea('Otro tipo de ausencia',()=>db.query(`update incidencias_empleados set id_incidencia=3 where empleado_id=$1 and fecha_aplicacion='2026-12-30'`,[id(1)]));
 await bloquea('Falta de un periodo anterior',()=>db.query(`update incidencias_empleados set retroactivo=true where empleado_id=$1 and fecha_aplicacion='2026-12-30'`,[id(1)]));
 await bloquea('Captura antigua sin calendario',()=>db.query(`insert into descuentos(trabajador_id,obra_id,tipo,motivo,monto,semana) values($1,$2,'FALTA','1 FALTA',400,'S41')`,[id(1),ob(1)]));
 await bloquea('Certificado IMSS en esos días',()=>db.query(`insert into control_casos_imss(id,obra_id,trabajador_id,tipo_caso,certificado_desde,certificado_hasta,dias_certificados,folio_certificado) values(gen_random_uuid(),$2,$1,'INCAPACIDAD','2027-01-05','2027-01-06',2,'X9')`,[id(1),ob(1)]));
 // 6. Si algo cambió entre la vista previa y el guardado, se pide revisar otra vez.
 await escenario('Captura nueva después de revisar',async()=>{await montar();const p=await prever(TRES);await capturar(3,'2027-01-04',900);await falla(()=>enviar(TRES,p,importes(p)),/cambió desde la vista previa/,'Con una falta nueva pide revisar');
  await db.query('update trabajadores set sal_semanal=2500 where id=$1',[id(3)]);const p2=await prever(TRES);await db.query('update trabajadores set sal_semanal=2600 where id=$1',[id(3)]);await falla(()=>enviar(TRES,p2,importes(p2)),/cambió desde la vista previa/,'Con otro sueldo también');});
 await escenario('Permisos',async()=>{ok(await v(`select bool_and(not has_function_privilege('authenticated',p.oid,'execute') and not has_function_privilege('anon',p.oid,'execute')) and count(*)=2 from pg_proc p where p.proname in('parametros_nomina_faltas','parametros_nomina_faltas_aplicar')`),'Las funciones internas no se pueden llamar desde fuera');});
 for(const m of fallas)console.log('✗',m);
 if(fallas.length)process.exit(1);
 console.log(`Faltas ya capturadas (PostgreSQL local): ${hechas} comprobaciones correctas.`);
})().catch(e=>{console.error(e.message,e.position||'',e.where||'',e.detail||'');process.exit(1);});
