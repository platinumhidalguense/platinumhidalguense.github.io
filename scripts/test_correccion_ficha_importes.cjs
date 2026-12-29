/* Importes imposibles o muy apartados: sueldos de la ficha y días trabajados por pagar en una baja. Lo imposible no se guarda;
   lo raro pero posible se pregunta con cifras. Formulario, cálculo y baja reales; personas ficticias, sin red. */
'use strict';
const assert=require('node:assert/strict'),{partes,pagina}=require('./soporte_interfaz.cjs'),{montar}=require('./soporte_correccion_finiquito.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a??null)),b,m);n++;},ok=(v,m)=>{assert(v,m);n++;};
(async()=>{
 // ---------- Sueldos de la ficha ----------
 {const p=pagina('<input id="f-sd"><input id="f-sdi"><input id="f-sal_semanal">',{fullName:()=>'PERSONA FICTICIA',money:v=>Number(v).toFixed(2),$:id=>p.document.getElementById(id)});
  p.usar(partes('05',['sueldoIncongruente'])+"function minimoVigente(){return {sm:315.04};} function sueldoNetoPeriodo(sd){return {neto:sd*7-133.74,periodo:'SEMANAL'};}");
  const ficha={estatus:'ACTIVO',periodo_pago:'SEMANAL',sd:362,sdi:379.85,sal_semanal:2400.26},ver=(x,previo=ficha,c=true)=>p.sueldoIncongruente({...(previo||{}),...x},previo,c).map(r=>[r.k,!!r.avisa,r.m]);
  eq(ver({}),[],'sin cambios no pregunta nada');
  for(const [k,v] of [['sal_semanal',-2400.26],['sal_semanal',0],['sd',-362],['sd',0],['sdi',0],['sd','abc']]){const r=ver({[k]:v});eq(r.map(x=>x.slice(0,2)),[[k,false]],k+' '+v+' no se guarda');ok(/debe ser mayor que cero/.test(r[0][2]));}
  const vacio=ver({sal_semanal:null});eq(vacio.map(x=>x.slice(0,2)),[['sal_semanal',false]],'a quien está activo no se le borra el sueldo');ok(/PERSONA FICTICIA está ACTIVO/.test(vacio[0][2])&&/Tenía \$2400\.26/.test(vacio[0][2]));
  eq(ver({sal_semanal:null},{...ficha,sal_semanal:null}),[],'si ya estaba vacío, se puede guardar lo demás');eq(ver({sd:null,sdi:null,sal_semanal:null},null),[],'un alta sin sueldo todavía sí se guarda (queda pendiente)');
  eq(ver({sal_semanal:-5},{...ficha,sal_semanal:-5}).map(x=>x[1]),[true],'lo que ya venía mal se avisa, pero no impide corregir otro dato');
  let r=ver({sal_semanal:24002.6});eq(r.map(x=>x.slice(0,2)),[['sal_semanal',true]]);ok(/es 10 veces lo que corresponde.*unos \$2400\.26 por semana.*¿Es correcto\?/.test(r[0][2]),r[0][2]);
  r=ver({sdi:37.985});eq(r.map(x=>x.slice(0,2)),[['sdi',true]]);ok(/menor que el salario diario/.test(r[0][2]));
  r=ver({sd:300,sdi:315,sal_semanal:1966.26});eq(r.map(x=>x.slice(0,2)),[['sd',true]]);ok(/menor que el salario mínimo \(\$315\.04\)/.test(r[0][2]));
  eq(ver({sal_semanal:2600}),[],'un sueldo pactado cercano no pregunta');eq(ver({sal_semanal:24002.6},ficha,false),[],'mientras se escribe no pregunta');eq(ver({},{...ficha,sal_semanal:24002.6}),[],'sin tocar el sueldo no vuelve a preguntar');
  const malo=p.document.getElementById('f-sd');Object.defineProperty(malo,'validity',{value:{badInput:true}});ok(/no es un número/.test(ver({sd:null})[0][2]),'letras en el campo: se dice, no se guarda vacío');}
 // ---------- Días por pagar en la baja (62 o más días de antigüedad; la plataforma propone 2) ----------
 {const h=montar('ANIVERSARIO',{admin:true}),preguntas=[];let responde=false;h.box.confirm=m=>{preguntas.push(m);return responde;};await h.abrir('RENUNCIA VOLUNTARIA');h.$('pr-dias-ok').checked=true;
  h.$('f-pr-dias').value='5000';h.box.calcPrestaciones(h.w.id);ok(/no pueden ser más que los \d+ día\(s\) que lleva trabajando/.test(h.$('pr-out').textContent)&&/Escribiste 5000/.test(h.$('pr-out').textContent)&&h.$('pr-usar').disabled,'el tope se dice en el cálculo: '+h.$('pr-out').textContent.slice(0,120));
  h.$('f-pr-dias').value='22';h.box.calcPrestaciones(h.w.id);await h.clic('[data-bf="revisar"]');const t=h.$('bf-panel').textContent;ok(/propuso 2 y pusiste 22/.test(t),'la revisión resalta la diferencia');
  await h.confirmar();ok(/Pusiste 22 días.*más de los 7 que tiene una semana.*propuso 2/s.test(preguntas.at(-1)),preguntas.at(-1));eq(h.confirmados.length,0,'si responde que no, no se registra');ok(/Regresar/.test(h.aviso()),h.aviso());
  responde=true;await h.confirmar();eq(h.confirmados.length,1,'si confirma, sigue');
  const f=h.$('bf-panel').textContent;ok(/22\/12\/2026/.test(f)&&!/2026-12-22/.test(f)&&!/Operación|c0ffee00/.test(f),'la pantalla final no trae claves internas ni fechas de sistema: '+f.slice(0,160));}
 {const h=montar('ANIVERSARIO',{admin:true}),preguntas=[];h.box.confirm=m=>{preguntas.push(m);return true;};await h.abrir('RENUNCIA VOLUNTARIA');h.$('pr-dias-ok').checked=true;await h.clic('[data-bf="revisar"]');ok(!/pusiste/.test(h.$('bf-panel').textContent));await h.confirmar();eq([preguntas.filter(x=>/días trabajados por pagar/.test(x)).length,h.confirmados.length],[0,1],'con lo propuesto no hay pregunta de más');}
 console.log('PASS importes de la ficha y de la baja: '+n+' comprobaciones.');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
