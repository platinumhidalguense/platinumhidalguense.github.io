// Incapacidad de quien cobra por quincena: cada día del certificado se clasifica con el número que lo descuenta en SU quincena y ninguno se queda sin descontar. Datos ficticios.
'use strict';
const {pantallas,settle,assert}=require('./soporte_imss.cjs');
const DIA=864e5,n=f=>Date.parse(f+'T12:00:00Z'),iso=t=>new Date(t).toISOString().slice(0,10),INI=n('2026-03-30');
// Un centro numera por semanas (la 38 es 14-20 dic) y el otro numera la quincena completa.
const SEMANAS={semRange:s=>[iso(INI+(s-1)*7*DIA),iso(INI+(s*7-1)*DIA)],isoWeekDe:(o,d)=>Math.floor((d-INI+DIA/2)/(7*DIA))+1},
 QUINCENAS={semRange:s=>({25:['2026-12-16','2026-12-31'],1:['2027-01-01','2027-01-15']})[s],isoWeekDe:(o,d)=>d.toISOString().slice(0,10)<'2027-01-01'?25:1};
const caso=(desde,hasta,semanas=[])=>({id:'k1',obra_id:'A',trabajador_id:'w101',ramo:'ENFERMEDAD_GENERAL',tipo_certificado:'INICIAL',certificado_desde:desde,certificado_hasta:hasta,updated_at:'v0',control_casos_imss_semanas:semanas});
(async()=>{let k=0;
 const con=(centro,pago,c)=>{const p=pantallas({},{extra:centro});p.c.OBRAS=[p.c.OBRA];Object.assign(p.c.WORKERS[0],{periodo_pago:pago});p.c.window._CTRLIMSS=[c];return p;},
  reparto=p=>{const c=p.c.window._CTRLIMSS[0];return [...p.c.ctrlRepartoIMSS(c,0,p.c.ctrlFechasIMSS(c.certificado_desde,c.certificado_hasta).length)].map(([s,d])=>[s,d[0].fecha,d.at(-1).fecha]);},
  dias=(p,sem)=>{p.correr(`openCtrlSemanaIMSS('k1',${sem})`);return [...p.c.window._CTRLIMSS_DIAS];};
 // Quien cobra por semana: todo queda en su semana, como siempre.
 {const p=con(SEMANAS,'SEMANAL',caso('2026-12-14','2026-12-24'));assert.deepEqual(reparto(p),[[38,'2026-12-14','2026-12-20'],[39,'2026-12-21','2026-12-24']]);assert.deepEqual([...p.c.ctrlSemanasIMSS(p.c.window._CTRLIMSS[0])],[38,39]);k++;}
 // Quincena que corta el 15 a media semana: del 16 en adelante va con la semana siguiente, la primera de la quincena nueva.
 {const p=con(SEMANAS,'QUINCENAL',caso('2026-12-14','2026-12-18'));assert.deepEqual(reparto(p),[[38,'2026-12-14','2026-12-15'],[39,'2026-12-16','2026-12-18']]);
  assert.deepEqual(dias(p,38),['2026-12-14','2026-12-15']);assert.deepEqual(dias(p,39),['2026-12-16','2026-12-17','2026-12-18']);assert.match(p.c.$('ims-sem').innerHTML,/S39 · 16\/12\/2026 a 27\/12\/2026|S39 · 2026-12-16 a 2026-12-27/);k++;}
 {const p=con(SEMANAS,'QUINCENAL',caso('2026-12-16','2026-12-18'));assert.deepEqual([...p.c.ctrlSemanasIMSS(p.c.window._CTRLIMSS[0])],[39],'sin día 14 ni 15, sólo se clasifica en la 39');k++;}
 // Ningún día se repite ni se pierde al recorrer tres meses, con cruce de año incluido.
 {const c=caso('2026-12-01','2027-02-28'),p=con(SEMANAS,'QUINCENAL',c),vistos=[...p.c.ctrlSemanasIMSS(c)].flatMap(s=>dias(p,s));assert.deepEqual(vistos,[...p.c.ctrlFechasIMSS(c.certificado_desde,c.certificado_hasta)]);
  for(const s of p.c.ctrlSemanasIMSS(c)){const [q1,q2]=p.c.rangoRetencion(p.c.WORKERS[0],'S'+s);for(const d of dias(p,s))assert(d>=q1&&d<=q2,`S${s}: ${d} es de otra quincena`);}k++;}
 // Centro que numera la quincena completa: se clasifican sus 16 días, no sólo los primeros siete.
 {const c=caso('2026-12-16','2027-01-04'),p=con(QUINCENAS,'QUINCENAL',c);assert.deepEqual(reparto(p),[[25,'2026-12-16','2026-12-31'],[1,'2027-01-01','2027-01-04']]);assert.equal(dias(p,25).length,16);k++;}
 // Lo ya clasificado se ve aunque se haya guardado en el renglón vecino.
 {const c=caso('2026-12-14','2026-12-18',[{id:'s1',anio:2026,semana:38,estado:'PENDIENTE',detalle_dias:['14','15','16','17','18'].map(d=>({fecha:'2026-12-'+d,pagador:'SIN_PAGO'}))}]),p=con(SEMANAS,'QUINCENAL',c);dias(p,39);
  assert.match(p.c.$('ims-dia-2026-12-16').innerHTML,/value="SIN_PAGO" selected/);k++;}
 // Corregir una semana de una quincena que ya tiene otra aplicada pide recalcular; si la aplicada es de otra quincena, no.
 {const fila=(s,estado)=>({id:'s'+s,anio:2027,semana:s,estado,detalle_dias:[]}),c=caso('2027-01-04','2027-01-17',[fila(41,'PENDIENTE'),fila(42,'APLICADO')]),p=con(SEMANAS,'QUINCENAL',c);
  assert.equal(p.c.ctrlQuincenaIMSSAplicada(c,41),true,'la 42 (11-17 ene) es de la misma quincena que la 41');assert.equal(p.c.ctrlQuincenaIMSSAplicada(c,43),false);k++;}
 // Un descuento mayor que el sueldo no llega a la confirmación: se dice por qué, con los dos importes, y no se intenta guardar.
 {const c=caso('2026-12-16','2026-12-31',[{id:'s25',anio:2026,semana:25,estado:'PENDIENTE',dias_pagados_empresa:0,dias_sin_salario_patronal:1,detalle_dias:[{}]}]),p=con(QUINCENAS,'QUINCENAL',c),rpc=[];let monto=8175.88;
  p.c.descuentoFaltasNOI=()=>({monto});p.c.contextoIncidenciaNomina=()=>({});p.c.confirm=()=>true;
  p.db.sb.rpc=async(f,a)=>{rpc.push([f,a.p_monto]);return {data:f==='control_previsualizar_incapacidad_periodo'?{obra_id:'A',trabajador_id:'w101',firma:'f',certificados:[{}],quincenal:true,sin_salario:15,sueldo:'7406.65',desde:'2026-12-16',hasta:'2026-12-31'}:{},error:null};};
  p.textos();await p.c.ctrlAplicarSemanaIMSS('k1','s25');assert.match(p.textos().join(),/Con 15 días sin pago el descuento calculado es de \$8,?175\.88, más que su sueldo del periodo \(\$7,?406\.65\)/);assert.equal(rpc.length,1,'no se intenta aplicar');
  monto=7085.76;await p.c.ctrlAplicarSemanaIMSS('k1','s25');assert.deepEqual(rpc.filter(x=>/aplicar/.test(x[0])),[['control_aplicar_incapacidad_periodo_confirmado',7085.76]],'un importe normal se aplica igual');k++;}
 await settle(1);console.log(`OK incapacidad por quincena: ${k} contratos`);
})().catch(e=>{console.error(e);process.exit(1);});
