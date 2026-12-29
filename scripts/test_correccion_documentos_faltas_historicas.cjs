// Ficha → Faltas históricas: el soporte tiene que ser un PDF o una imagen de verdad, y si se corta el internet no se dice «guardado» cuando
// lo último que se escribió no quedó. Código real de 72, 74, 75, 77, 113 y 114; persona ficticia, sin red.
'use strict';
const assert=require('node:assert/strict'),{pagina,partes,modulo,espera}=require('./soporte_interfaz.cjs'),{red}=require('./soporte_documentos_red.cjs');
let n=0;const J=v=>v===undefined?null:JSON.parse(JSON.stringify(v)),eq=(a,b,m)=>{assert.deepEqual(J(a),J(b),m);n++;},ok=(c,m)=>{assert(c,m);n++;};
const W={id:'w1',obra_id:'o',no_trab:7,nombres:'UNO',primer_apellido:'FICTICIA',curp:'CURP7',estatus:'ACTIVO',periodo_pago:'SEMANAL',sd:500,sdi:524.65,fecha_alta:'2026-06-03'},PNG=Buffer.from('iVBORw0KGgoAAAA=','base64');
async function mundo(permisos={captura:true,correccion:true}){
 const regs=[],avisos=[],falla=m=>{throw Error(m);};let k=0;
 const servidor=({p_accion:a,p_datos:d})=>{
  if(a==='LEER')return {registros:regs,cobertura:{},permisos};
  if(a==='REVERTIR'){const x=regs.find(r=>r.id===d.id);if(x.estado!=='VIGENTE')falla('El registro cambió; vuelve a cargar');x.estado='REVERTIDA';return x;}
  if(a==='CORREGIR'&&regs.find(r=>r.id===d.id)?.estado!=='VIGENTE')falla('El registro cambió; vuelve a cargar');
  const ya=regs.find(r=>r.clave_idempotencia===d.clave_idempotencia);if(ya)return {...ya,repetido:true};
  const antes=regs.find(r=>r.id===d.id),{id,version,motivo_cambio,...datos}=d,x={referencia:'',fechas:[],total_acreditado:null,soporte_archivo:null,...datos,id:'h'+(regs.length+1),cadena_id:antes?.cadena_id||'c'+regs.length,version:antes?antes.version+1:1,estado:'VIGENTE',digitales_al_registrar:0,actor_email:'prueba@ficticio.test',created_at:'2026-11-10'};
  if(antes)antes.estado='SUSTITUIDA';regs.push(x);return x;};
 const ctx=()=>({ejercicio:2026,contrato_version:'AG_CICLO_V1',salud:true,coberturas:[],personas:[{trabajador_id:'w1',obra_id:'o',empresa_codigo:'PLATINUM',identidad:'CURP7',huella_fuentes:'H',movimientos:[],calendario:[],faltas_semana:[],historicas:regs.filter(r=>r.estado==='VIGENTE'),aplicaciones:[],papeles:[],finiquitos:[]}]});
 const s=red({rpc:{control_faltas_historicas:servidor,control_aguinaldo:ctx}}),O={id:'o',nombre:'CENTRO FICTICIO',empresa_codigo:'PLATINUM',fecha_inicio:'2026-03-30'};
 const b=pagina('<div id="ficha"></div>',{sb:s.sb,avisos,crypto:{randomUUID:()=>'clave-'+(++k)},Uint8Array,Intl,USER:{id:'u',email:'prueba@ficticio.test'},OBRA:O,OBRAS:[O],WORKERS:[W],EMPRESAS:{PLATINUM:{corto:'PLATINUM'}},CFGEMP:{},prompt:()=>'CAPTURADO POR ERROR',
  esc:v=>String(v??''),fmtD:v=>String(v||'').slice(0,10).split('-').reverse().join('/'),money:v=>Number(v||0).toFixed(2),today:()=>'2026-11-10',redondearCentavos:v=>Math.round(v*100)/100,textoError:e=>String(e?.message??e),fullName:w=>w.primer_apellido+' '+w.nombres,empresaDeObra:o=>o.empresa_codigo,empresaDeTrabajador:()=>'PLATINUM',puedeEditarTrabajador:()=>true,periodoPago:w=>w.periodo_pago,
  dmyAiso:v=>{const m=String(v||'').match(/^(\d\d)\/(\d\d)\/(\d{4})$/);return m?`${m[3]}-${m[2]}-${m[1]}`:null;},ctrlTabla:(_c,f,v)=>'<table>'+(f.join('')||v||'')+'</table>'});
 const lista=Object.getPrototypeOf(b.document.createElement('select'));Object.defineProperty(lista,'value',{configurable:true,get(){const o=this.querySelector('option[selected]')||this.querySelector('option');return this._v??o?.getAttribute('value')??'';},set(v){this._v=v;}});
 b.$=i=>b.document.getElementById(i);b.toast=(m,t)=>avisos.push([t||'',m]);b.usar(modulo('72'),modulo('74'),modulo('75'),modulo('77'),modulo('113'));await b.PLATINUM_FALTAS_HIST.montar(b.$('ficha'),W,()=>true);
 const boton=q=>{const x=b.$('ficha').querySelector(`[data-fh="${q}"]`);assert(x,'botón '+q+': '+b.$('ficha').textContent.replace(/\s+/g,' ').slice(-400));return x;};
 return {b,s,regs,avisos,ultimo:()=>avisos.at(-1)||[],pulsa:async q=>{b.clic(boton(q));await espera(8);},pon:o=>{for(const [i,v] of Object.entries(o))b.$('fh-'+i).value=v;},archivo:f=>Object.defineProperty(b.$('fh-soporte'),'files',{configurable:true,value:f?[f]:[]})};
}
const base={desde:'2026-06-03',corte:'2026-09-30',total:'5',motivo:'Lista firmada de la obra'},totales=r=>r.map(x=>[x.total_acreditado,x.estado]);
(async()=>{
 /* ---------- El soporte ---------- */
 {const m=await mundo();await m.pulsa('total');m.pon(base);
  for(const [f,re] of [[new File([],'lista.pdf'),/vacío \(0 bytes\)/],[new File(['esto no es un pdf'],'lista.pdf'),/no es un PDF, JPG o PNG/]]){m.archivo(f);await m.pulsa('guardar');ok(m.ultimo()[0]==='err'&&re.test(m.ultimo()[1]),'se rechaza con la causa');}
  eq([m.regs.length,m.s.subidos.size],[0,0],'y no se guarda nada');m.archivo(new File([PNG],'lista.pdf'));await m.pulsa('guardar');eq([m.regs.length,m.s.subidos.size,m.ultimo()[0]],[1,1,'ok'],'una imagen de verdad sí entra');}
 /* ---------- La respuesta se pierde y se corrige el dato ---------- */
 {const m=await mundo();await m.pulsa('total');m.pon(base);m.archivo(new File([PNG],'lista.png'));m.s.fallar(/:REGISTRAR/,'perdida');await m.pulsa('guardar');eq([totales(m.regs),m.ultimo()[0]],[[[5,'VIGENTE']],'ok'],'se comprueba con la clave de la captura y se dice que sí quedó');}
 for(const correccion of [true,false]){const m=await mundo({captura:true,correccion});await m.pulsa('total');m.pon(base);m.archivo(new File([PNG],'lista.png'));m.s.fallar(/:REGISTRAR/,'perdida');m.s.fallar(/:LEER/,'red');await m.pulsa('guardar');ok(/no sabemos si/.test(m.ultimo()[1]),'sin poder comprobarlo no se afirma nada');
  m.pon({total:'8'});await m.pulsa('guardar');eq([totales(m.regs),m.s.subidos.size],[[[5,'VIGENTE']],1],'el soporte se sube una sola vez');ok(m.ultimo()[0]==='err'&&/sí se guardó con 5 falta\(s\)/.test(m.ultimo()[1])&&!m.avisos.some(a=>/Registro guardado/.test(a[1])),'no dice que el 8 quedó');
  if(!correccion){ok(/NO se guardó: tu usuario no puede corregir/.test(m.ultimo()[1]),'y a quién pedirlo');continue;}
  ok(/NO está guardado/.test(m.b.$('fh-form').textContent)&&m.b.$('fh-total').getAttribute('value')==='8','abre la corrección con lo que se acaba de escribir');m.pon({total:'8',motivo:'Eran ocho'});await m.pulsa('guardar');eq(totales(m.regs),[[5,'SUSTITUIDA'],[8,'VIGENTE']],'y queda como versión nueva, con su motivo');
  m.s.fallar(/:REVERTIR/,'perdida');await m.pulsa('revertir');eq([m.regs[1].estado,m.ultimo()[0]],['REVERTIDA','ok'],'revertir: igual');}
 /* ---------- Doble clic ---------- */
 {const m=await mundo();await m.pulsa('total');m.pon(base);m.s.fallar(/:REGISTRAR/,'lento');await m.pulsa('guardar');await m.pulsa('guardar');m.s.soltar();await espera(8);eq([m.s.cuantas(/:REGISTRAR/),m.avisos.length],[1,1],'un registro y un aviso');}
 console.log(`PASS documentos · faltas históricas: ${n} comprobaciones.`);
})().catch(e=>{console.error(e);process.exit(1);});
