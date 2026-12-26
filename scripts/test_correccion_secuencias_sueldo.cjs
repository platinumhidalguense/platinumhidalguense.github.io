// Todas las secuencias de 1 a 3 pasos en el formulario del trabajador (puesto, SM+, SD, SDI, salario, fechas y periodo de pago) con el motor real:
// lo escrito o borrado a mano y lo documentado en la ficha se conserva, y lo sugerido depende de los datos finales, no del orden. Datos ficticios, sin red.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');process.chdir(path.resolve(__dirname,'..'));
const {crear}=require('./soporte_padron_alta.cjs');
const hoy=crear({}).c.today(),hace=a=>new Date(Date.parse(`${Number(hoy.slice(0,4))-a}${hoy.slice(4)}T12:00:00Z`)-20*864e5).toISOString().slice(0,10);
// Motor semanal y quincenal reales, preparados como en test_motores_nomina_separados.
const motor=fs.readFileSync('scripts/test_motores_nomina_separados.cjs','utf8').split('\nconst rows=')[0].split('\n').slice(1).join('\n');
const box=new Function('require',motor+';return box;')(require('node:module').createRequire(path.resolve('scripts/x.cjs')));
box.CFGEMP.motores_nomina.QUINCENAL.por_obra.A={...box.CFGEMP.motores_nomina.QUINCENAL.por_obra.FICTICIA};
const base={id:'w1',obra_id:'A',no_trab:7,primer_apellido:'FICTICIO',segundo_apellido:'EXISTENTE',nombres:'PERSONA',estatus:'ACTIVO',contratista:'CONTRATISTA FICTICIO',id_cuadrilla:null,
 puesto:'AYUDANTE GENERAL',turno:'DIURNO',funciones:'APOYO',fecha_alta:hace(7),fecha_reingreso:null,fecha_baja:null,semana_ingreso:'NOMINA 23',periodo_pago:'SEMANAL',tipo_contrato:'TIEMPO DETERMINADO',
 fecha_fin_contrato:'2026-12-31',sd:362,sdi:400.408123,sal_semanal:2300,curp:'FIEP850101HHGCXR01',rfc:'FIEP850101XY1',nss:'11908511113',fecha_nacimiento:'1985-01-01',genero:'MASCULINO',
 cuenta:'2999000101',clabe:'012180001234567897',banco:'BBVA',forma_pago:'TRANSFERENCIA',docs:{},updated_at:'2026-11-01T10:00:00Z',eliminado:false};
const neto=(sd,sdi,per)=>Number(box.nominaPeriodo({...base,sd,sdi,periodo_pago:per},{faltas:0}).neto.toFixed(2));
const FICHAS={alta:null,ficha:{},'otro sueldo':{sd:450,sdi:480.1234,sal_semanal:2900,puesto:'OFICIAL ALBAÑIL'}};
async function abrir(extra){
 const h=crear({trabajadores:extra?[{...base,...extra}]:[],cfg:{tabulador:{'AYUDANTE GENERAL':362,'PEON':362,'OFICIAL ALBAÑIL':500}}}),{c}=h;c.catalogoPuestos=()=>['AYUDANTE GENERAL','OFICIAL ALBAÑIL','PEON','VELADOR'];
 h.cargar('33-finiquitos.js',['diasVacaciones']);h.cargar('29-bajas-creditos-motor.js',['smAssist']);h.cargar('54-asignacion-motores-nomina.js',['trabajadorNominaFormulario','nominaFormularioPeriodo']);c.minimoVigente=()=>({sm:315.04,texto:'mínimo'});
 c.sueldoNetoPeriodo=(sd,sdi,w)=>{const n=box.nominaPeriodo({...w,sd:Number(sd)||0,sdi:Number(sdi)||Number(c.sdiInicialSugerido(sd))},{faltas:0});return {neto:n.neto,isr:n.isr,imss:n.imssObr,sub:n.subsidio,bruto:n.bruto,periodo:n.periodo};};
 c.openForm(extra?'w1':undefined);await h.paso();await h.paso();c.actualizarResumenFormulario=()=>{};return h;}
const ev=(h,el,t)=>el.dispatchEvent(new h.window.Event(t,{bubbles:true}));
const teclea=(k,v)=>h=>{const el=h.$('f-'+k),antes=el.value;el.value=v;ev(h,el,'input');if(antes!==v)ev(h,el,'change');},elige=(k,v,fn)=>h=>{const el=h.$('f-'+k),x=typeof v==='function'?v(el.value):v;if(el.value===x)return;el.value=x;fn(h.c);ev(h,el,'change');};
const puesto=p=>elige('puesto',p,c=>c.tabAssist());
const PASOS={'puesto mismo sueldo':puesto('PEON'),'puesto mayor':puesto('OFICIAL ALBAÑIL'),'puesto sin tabulador':puesto('VELADOR'),'SM+10':h=>h.c.smAssist(10),'SD 450':teclea('sd','450'),'SD 500':teclea('sd','500'),
 'SDI a mano':teclea('sdi','600.1234'),'salario a mano':teclea('sal_semanal','2800'),'borra salario':teclea('sal_semanal',''),'alta hace 3':teclea('fecha_alta',hace(3)),'reingreso hoy':teclea('fecha_reingreso',hace(0)),'sin reingreso':teclea('fecha_reingreso',''),
 'periodo':elige('periodo_pago',v=>v==='SEMANAL'?'QUINCENAL':'SEMANAL',c=>c.nominaFormularioPeriodo())};
const MANO={'SD 450':['sd','450'],'SD 500':['sd','500'],'SDI a mano':['sdi','600.1234'],'salario a mano':['sal_semanal','2800'],'borra salario':['sal_semanal','']},FECHA=/^(alta|reingreso|sin reingreso|periodo)/;
const CAMPOS=['sd','sdi','sal_semanal','puesto','fecha_alta','fecha_reingreso','periodo_pago'];
const foto=h=>JSON.stringify(CAMPOS.map(k=>{const e=h.$('f-'+k);return e?[e.value??'',e.dataset.sugerido??null]:null;})),pone=(h,s)=>JSON.parse(s).forEach((x,i)=>{const e=h.$('f-'+CAMPOS[i]);if(!e)return;e.value=x[0];if(x[1]==null)delete e.dataset.sugerido;else e.dataset.sugerido=x[1];});
(async()=>{let total=0;const mal=[];
 for(const [nombre,extra] of Object.entries(FICHAS)){const h=await abrir(extra),F=extra&&{...base,...extra},cual=Object.keys(PASOS).filter(k=>F||!/reingreso/.test(k)),memo=new Map();
  const da=(s,k)=>{const q=s+k;if(!memo.has(q)){pone(h,s);PASOS[k](h);memo.set(q,foto(h));}return memo.get(q);};
  const rec=(s,seq)=>{if(seq.length){total++;const v=Object.fromEntries(CAMPOS.map((k,i)=>[k,JSON.parse(s)[i]?.[0]??''])),falla=m=>mal.push(`${nombre}: ${seq.join(' → ')} · ${m} · queda ${v.sd}|${v.sdi}|${v.sal_semanal}|${v.periodo_pago}`),mano={};
    // Elegir puesto o SM+ después de escribir es una petición nueva; corregir una fecha o el periodo nunca toca lo escrito ni lo borrado.
    seq.forEach(k=>{if(MANO[k])mano[MANO[k][0]]=MANO[k][1];else if(!FECHA.test(k)){delete mano.sd;delete mano.sdi;if(mano.sal_semanal==='')delete mano.sal_semanal;}});
    for(const [k,x] of Object.entries(mano))if(v[k]!==x&&!(F&&Number(x)===Number(F[k])))falla('se perdió '+k+' a mano');
    const aMano=c=>seq.some(k=>MANO[k]?.[0]===c),sd=Number(v.sd),igual=F&&sd===F.sd;
    if(igual&&!aMano('sdi')&&Number(v.sdi)!==F.sdi)falla('SDI de la ficha');
    if(igual&&!aMano('sdi')&&!aMano('sal_semanal')&&v.periodo_pago===F.periodo_pago&&!seq.includes('periodo')&&Number(v.sal_semanal)!==F.sal_semanal)falla('salario de la ficha');
    if(sd>0&&!igual&&!aMano('sdi')&&v.sdi){pone(h,s);const ley=h.c.sdiInicialSugerido(sd,v.fecha_reingreso||v.fecha_alta);if(!(F&&Number(v.sdi)===F.sdi)&&v.sdi!==ley)falla('SDI sugerido, tocaba '+ley);
     if(!F&&!aMano('sal_semanal')&&v.sal_semanal&&Math.abs(Number(v.sal_semanal)-neto(sd,Number(v.sdi),v.periodo_pago))>.011)falla('salario sugerido, tocaba '+neto(sd,Number(v.sdi),v.periodo_pago));}}
   if(seq.length<3)for(const k of cual)rec(da(s,k),[...seq,k]);};
  rec(foto(h),[]);}
 assert.deepEqual(mal.slice(0,12),[],mal.length+' secuencias con importes que no corresponden');assert(total>5500);
 console.log(`PASS secuencias de captura del sueldo: ${total} secuencias en alta y edición, sin perder lo escrito ni lo documentado.`);
})().catch(e=>{console.error(e);process.exit(1);});
