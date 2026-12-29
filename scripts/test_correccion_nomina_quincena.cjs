/* Centros que cobran por quincena: la proyección y las listas abren en la quincena en curso, un número que no está en el
   calendario no se cuenta por semanas y la fotografía conserva el número de semana. Código real de 10, 20 y 32. */
'use strict';
const assert=require('node:assert/strict'),{partes,pagina}=require('./soporte_interfaz.cjs');
const Q=(semana,desde,hasta)=>({semana,desde,hasta,periodicidad:'QUINCENAL'}),CALENDARIO=[Q(23,'2026-12-01','2026-12-15'),Q(24,'2026-12-16','2026-12-31'),Q(2701,'2027-01-01','2027-01-15')];
/* hoy, si el centro tiene calendario de quincenas y cómo cobra su gente. */
function centro({hoy='2027-01-05',quincenal=true,calendario=quincenal,estricto=false,html=''}={}){
 const lista=calendario?CALENDARIO:[],resolver=(o,{semana,fecha,periodicidad})=>lista.find(p=>periodicidad==='QUINCENAL'&&(fecha?p.desde<=fecha&&fecha<=p.hasta:p.semana===Number(semana)))||null;
 const c=pagina(html,{OBRA:{id:'o',nombre:'CENTRO FICTICIO'},WORKERS:[],CHEQUES:[],CIERRES:[],today:()=>hoy,esClaveQuincenal:n=>n>520,semBase:()=>'2026-03-30',avisos:[],
  semObra:()=>Math.floor((Date.parse(hoy+'T12:00Z')-Date.parse('2026-03-30T12:00Z'))/604800000)+1,semanaValida:n=>Number(n)>0,weekBounds:()=>['2027-01-04','2027-01-10'],
  fmtD:d=>String(d).split('-').reverse().join('/'),esc:x=>String(x??''),fullName:w=>w.nombre,semSincroniza(id,a,b,cb){c.sincronizado=[id,c.document.getElementById(id).value];cb?.();},
  puedeEditarTrabajador:()=>true,proySelector:()=>'',proySirocSelector:()=>'',skeletonRows:()=>'',esVip:()=>false,esAdmin:()=>false,pyDatosFrescos:async()=>true});
 const S=Object.getPrototypeOf(c.document.createElement('select'));Object.defineProperty(S,'value',{configurable:true,get(){return this._v??(this.querySelector('option[selected]')||this.querySelector('option'))?.getAttribute('value')??'';},set(v){this._v=v;}});
 c.$=id=>c.document.getElementById(id);c.toast=(m,t)=>c.avisos.push([m,t]);c.modal=h=>{c.$('modals').innerHTML=h;};
 c.PLATINUM_PERIODOS={campo:(x,o)=>`<input id="${x}-sem" value="${o.valorNumero}">`,estricto:()=>estricto,lista:()=>lista,resolver,cargar:async()=>lista,de:(o,s)=>resolver(o?.id,s),porRango:(o,d,h)=>lista.find(p=>p.desde===d&&p.hasta===h)||null};
 const semanaFoto=()=>{const q=quincenal&&resolver('o',{fecha:hoy,periodicidad:'QUINCENAL'});return q&&q.semana>520?q.semana:c.semObra();};
 c.PLATINUM_CONCILIADOR={periodicidadCentro:()=>quincenal?'QUINCENAL':'SEMANAL',semanaFotografia:semanaFoto};
 c.usar(partes('20',['semRange','semanaVigenteCentro','centroSoloQuincenal','centroPorQuincena','semPeriodicidad','semAyuda','periodoSincroniza']));return c;
}
(async()=>{
 // La quincena que sigue a la 24 es la 2701: el 25 no se convierte en siete días de septiembre.
 {const c=centro();assert.throws(()=>c.semRange(25,'QUINCENAL'),e=>/25 no está en el calendario/.test(e.message)&&/2701 \(01\/01\/2027 al 15\/01\/2027\)/.test(e.message)
   &&/la anterior es la 24 \(16\/12\/2026 al 31\/12\/2026\)/.test(e.message)&&!/escribe sus fechas/.test(e.message),'da los números que sí sirven: con sólo las fechas los descuentos salen del número equivocado');
  assert.deepEqual([...c.semRange(24,'QUINCENAL')],['2026-12-16','2026-12-31']);assert.deepEqual([...c.semRange(2701,'QUINCENAL')],['2027-01-01','2027-01-15']);
  assert.deepEqual([...c.semRange(25)],['2026-09-14','2026-09-20'],'sin pedir quincena se sigue contando por semanas');
  // Donde todavía no hay calendario de quincenas nada cambia.
  assert.deepEqual([...centro({calendario:false}).semRange(25,'QUINCENAL')],['2026-09-14','2026-09-20']);}
 // Número fuera del calendario con fechas que no son suyas: se avisa en rojo y se ofrece el número correcto. La 39 sí paga el 16–31 de diciembre.
 {const c=centro();c.usar(partes('10',['proyAvisoFechas']));c.calendarioNominaDe=(w,sem)=>{const d=c.semRange(Number(String(sem).slice(1)))[0];return {desde:d.slice(0,8)+(d.slice(8)<'16'?'01':'16'),hasta:d.slice(8)<'16'?d.slice(0,8)+'15':new Date(Date.UTC(+d.slice(0,4),+d.slice(5,7),0)).toISOString().slice(0,10)};};
  const aviso=(n,a,b,per='QUINCENAL')=>c.proyAvisoFechas('S'+n,a,b,per);
  assert.match(aviso(25,'2026-12-16','2026-12-31'),/son las de la quincena 24, no las del número 25[\s\S]*Usar el número 24/);assert.match(aviso(25,'2027-01-01','2027-01-15'),/Usar el número 2701/);
  assert.match(aviso(25,'2026-12-20','2026-12-31'),/no son las del número 25/);assert(!/Usar el número/.test(aviso(25,'2026-12-20','2026-12-31')));
  for(const [n,a,b] of [[39,'2026-12-16','2026-12-31'],[39,'2026-12-21','2026-12-27'],[24,'2026-12-16','2026-12-31'],[2701,'2027-01-01','2027-01-15'],[25,'','']])assert.equal(aviso(n,a,b),'',`${n} ${a}`);
  assert.match(aviso(24,'2026-12-01','2026-12-15'),/no son las de la semana 24/);}
 // Fotografía: mientras la quincena no tenga número propio se conserva el de la semana; la proyección sí usa el de la quincena.
 for(const [hoy,x,numero] of [['2026-12-29','cc','40'],['2026-12-29','py','24'],['2027-01-05','cc','2701'],['2027-01-05','py','2701']]){
  const c=centro({hoy,html:`<input id="${x}-sem" value="1"><select id="${x}-per"><option value="QUINCENAL" selected>Q</option></select>`});
  c.periodoSincroniza(x);assert.equal(c.$(x+'-sem').value,numero,x+' '+hoy);assert.equal(c.semPeriodicidad(x+'-sem'),x==='cc'?undefined:'QUINCENAL');}
 // De «Solo quincenales» a «Todos» el número de la quincena no se toma como semana; la clave propia (2701) y una semana elegida se conservan.
 for(const [hoy,x,n,d1,queda] of [['2026-12-22','py','24','2026-12-16','39'],['2026-12-22','pc','23','2026-12-01','39'],['2027-01-05','py','2701','2027-01-01','2701'],['2026-12-22','py','24','2026-09-07','24'],['2026-12-22','py','40','2026-12-28','40']]){
  const c=centro({hoy,html:`<input id="${x}-sem" value="${n}"><input id="${x}-d1" value="${d1}"><select id="${x}-periodo"><option value="TODOS" selected>T</option></select>`});
  c.periodoSincroniza(x);assert.equal(c.$(x+'-sem').value,queda,`Todos desde ${n} (${d1})`);assert.deepEqual([...c.sincronizado],[x+'-sem',queda]);}
 // Clave en curso para abrir listas.
 assert.equal(centro().semanaVigenteCentro(),2701);assert.equal(centro({hoy:'2026-12-29'}).semanaVigenteCentro(),40);assert.equal(centro({quincenal:false}).semanaVigenteCentro(),41);
 assert.equal(centro().centroSoloQuincenal(),true);assert.equal(centro({quincenal:false}).centroSoloQuincenal(),false);assert.equal(centro({estricto:true}).centroSoloQuincenal(),false,'un centro con lista documentada elige su periodo ahí');
 // La proyección abre en la quincena donde todos cobran así; en una obra semanal sigue en «Solo semanales».
 for(const [op,per,sem] of [[{},'QUINCENAL','2701'],[{hoy:'2026-12-31'},'QUINCENAL','24'],[{quincenal:false},'SEMANAL','41']]){
  const c=centro(op);c.pyPreview=()=>{};c.usar(partes('10',['openProyeccion']));await c.openProyeccion();
  assert.equal(c.$('py-periodo').value,per,'periodo al abrir');assert.equal(String(c.$('py-sem').value),sem,'número al abrir');}
 // Si llega un periodo elegido en otra pantalla, se respeta.
 {const c=centro();c.pyPreview=()=>{};c.usar(partes('10',['openProyeccion']));await c.openProyeccion({semana:39,desde:'2026-12-21',hasta:'2026-12-27',periodo:'SEMANAL'});assert.equal(String(c.$('py-sem').value),'39');}
 // «Faltan recibos» sin cierres abre en la quincena; con cierres, en el último.
 for(const [cierres,sem] of [[[],2701],[[{semana:39,estado:'AUTORIZADO'}],'39']]){
  const c=centro();c.CIERRES=cierres;c.concSemanaDefault=()=>String(cierres[0]?.semana||41);c.frecCargar=()=>{};c.usar(partes('32',['openFaltanRecibos']));c.openFaltanRecibos();
  assert.equal(c.$('fr-sem').value,String(sem),'la quincena se escribe sin S de semana');assert.match(c.$('modals').innerHTML,/<label for="fr-sem">Periodo<\/label>/);}
 {const c=centro({quincenal:false});c.concSemanaDefault=()=>'41';c.frecCargar=()=>{};c.usar(partes('32',['openFaltanRecibos']));c.openFaltanRecibos();assert.equal(c.$('fr-sem').value,'S41');assert.match(c.$('modals').innerHTML,/<label for="fr-sem">Semana<\/label>/);}
 console.log('OK centros quincenales: periodo al abrir, números fuera de calendario y fotografía');
})().catch(e=>{console.error(e);process.exit(1);});
