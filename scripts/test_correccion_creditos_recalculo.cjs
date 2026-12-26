// Recálculo bimestral INFONAVIT en pantalla: dice qué falta sin textos técnicos, sólo el administrador lo simula o repite, se
// ve crédito por crédito y un pendiente no se presenta como éxito. Código real de los módulos 29 y 30 con respuestas ficticias.
const assert=require('node:assert/strict'),S=require('./soporte_correccion_creditos.cjs');
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepStrictEqual(JSON.parse(JSON.stringify(a)),b,m);n++;};
const fila=(no,estado,extra={})=>({no_trab:no,trabajador:'PERSONA FICTICIA '+no,centro:'NORTE FICTICIO',antes:100,despues:120,estado,...extra});
const respuesta=sim=>({resultado:'PARCIAL',bimestre:'ENE-FEB 2027',revisados:4,afectados:1,fallidos:1,sin_datos:1,simulacion:sim,
 detalle:[fila(1,sim?'POR_APLICAR':'APLICADO'),fila(2,'FALLIDO',{motivo:'S53 está autorizada: solicita su reapertura'}),fila(3,'SIN_DATOS',{despues:null,motivo:'Falta capturar el factor'})]});
const armar=async admin=>{const llamadas=[],a=S.persona(101,S.NORTE),obras=S.obras().filter(o=>o.id===S.NORTE);
 const h=await S.crear({hoy:'2027-01-05',obras,workers:[a],desc:[S.credito('da',a,300,'2026-08-01T15:00:00Z')],admin,
  tablas:{v_ultimo_recalculo_infonavit:[]},rpc:{infonavit_recalculo_admin:async x=>{llamadas.push(x.p_accion);return {data:respuesta(x.p_accion==='SIMULAR'),error:null};}}});
 h.llamadas=llamadas;return h;};
(async()=>{
 const h=await armar(true),B=h.box,$=h.$,campana=()=>B.computeAlertas().find(x=>x.k==='INFOAUTO')?.items.map(i=>i.nombre)||[];
 // 1) Estados en palabras de la persona usuaria; ninguno pide ejecutar comandos.
 const estados={sin:null,nunca:{nunca:true},error:{resultado:'ERROR',mensaje:'fallo ficticio',created_at:'2027-01-01T08:00:00Z'},viejo:{resultado:'OK',es_bimestre_actual:false,bimestre:'NOV-DIC 2026',created_at:'2026-11-01T08:00:00Z'},
  parcial:{resultado:'PARCIAL',es_bimestre_actual:true,bimestre:'ENE-FEB 2027',fallidos:2,afectados:9,revisados:11,created_at:'2027-01-01T08:00:00Z'}};
 for(const [k,r] of Object.entries(estados)){B.RECALCINF=r;const t=B.recalcBadge()+campana().join(' ');ok(campana().length===1&&!/select |script|supabase|sql/i.test(t),k+': pendiente claro y sin comandos');}
 ok(/2 crédito\(s\) no se pudieron ajustar/.test(campana()[0]),'un recálculo parcial sigue pendiente en la campana');
 B.RECALCINF={resultado:'OK',es_bimestre_actual:true,bimestre:'ENE-FEB 2027',afectados:3,created_at:'2027-01-01T08:00:00Z'};eq(campana(),[],'al día: sin aviso');ok(/✔/.test(B.recalcBadge()),'al día');
 // 2) Simular no aplica; repetir pide confirmación y muestra el motivo de cada pendiente.
 B.modal('<div id="cr-recalc"></div>');await B.openRecalcInfonavit();
 eq(h.llamadas,['SIMULAR'],'primero simula');ok(/Cambiaría/.test($('ri-out').textContent)&&/S53 está autorizada/.test($('ri-out').textContent)&&/Falta capturar el factor/.test($('ri-out').textContent),'detalle por crédito');
 ok($('ri-out').textContent.indexOf('PERSONA FICTICIA 2')<$('ri-out').textContent.indexOf('PERSONA FICTICIA 1'),'los que fallan van primero');
 B.window.__confirma=false;await B.aplicarRecalcInfonavit();eq(h.llamadas,['SIMULAR'],'sin confirmar no aplica');
 B.window.__confirma=true;await B.aplicarRecalcInfonavit();eq(h.llamadas,['SIMULAR','APLICAR'],'aplica una vez');
 ok(/1 crédito\(s\) ajustados y 1 pendientes/.test(h.toasts.at(-1)[0])&&h.toasts.at(-1)[1]==='err','no presenta como éxito lo pendiente');
 // 3) Quien no es administrador ve qué falta y a quién pedirlo, sin botón.
 const c=await armar(false);c.box.RECALCINF={nunca:true};ok(!/openRecalcInfonavit/.test(c.box.recalcBadge())&&/administrador/.test(c.box.recalcBadge()),'sin botón');
 await c.box.openRecalcInfonavit();eq(c.llamadas,[],'no llama al servidor');
 console.log(`PASS recálculo INFONAVIT en pantalla: ${n} comprobaciones.`);
})().catch(e=>{console.error(e);process.exit(1);});
