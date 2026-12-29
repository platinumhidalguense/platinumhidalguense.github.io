// Entorno de las pruebas del ajuste anual de ISR semanal: código real de todos los módulos, servidor simulado y personas ficticias. Sin red.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),acorn=require('acorn'),XLSX=require('xlsx-js-style'),{parseHTML}=require('linkedom');
const raiz=path.resolve(__dirname,'..'),O=exports.O='0b000000-0000-0000-0000-000000000003';
exports.id=n=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0');
exports.J=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
const PAR={dias_pago:4,dias_laborables:6,subsidio:'NORMAL',prestamos:'COMPLETO',parte:'1'};
/* Última nómina de 2026: cuatro días, del 28 al 31 de diciembre, pagada el 30. */
exports.PERIODO={semana:23,numero_noi:54,desde:'2026-12-28',hasta:'2026-12-31',fecha_pago:'2026-12-30',parametros:PAR};
exports.ULTIMA={semana:23,numero_noi:54,desde:'2026-12-28',hasta:'2026-12-31',fecha_pago:'2026-12-30'};
exports.crear=({diasMes=30.4,hoy='2026-12-29',periodo=exports.PERIODO}={})=>{
 const {document,window}=parseHTML('<html><body><div id="modals"></div></body></html>'),code=[],K=['PERIODOS','ISR_M','ISR_A','F_SEM','SEMANA1','normSem','ISRA_NOMBRE','ISRQ_METODOS','argJs'];
 for(const p of JSON.parse(fs.readFileSync(path.join(raiz,'frontend/modulos.json'),'utf8')).modules){const s=fs.readFileSync(path.join(raiz,p),'utf8');
  for(const k of acorn.parse(s,{ecmaVersion:'latest'}).body)if(k.type==='FunctionDeclaration'||k.type==='VariableDeclaration'&&k.declarations.some(d=>K.includes(d.id.name)))code.push(s.slice(k.start,k.end).replace(/^const /,'var '));}
 const box={CFGEMP:{motores_nomina:{SEMANAL:diasMes?{por_obra:{[O]:{dias_mes:diasMes,desde:'2026-12-28'}}}:{},QUINCENAL:{por_obra:{[O]:{codigo:'FICTICIO',dias_fiscales:15.21,divisor_isr:365/12,factor_falta:7/6,criterio_limite_inferior:'NOI_SUPERIOR_ANTERIOR'}}}}},
  DESC:[],WORKERS:[],DIFS:[],FINTRANS:[],ALTAS_CORTAS:[],OBRA:{id:O,nombre:'CENTRO FICTICIO',empresa_codigo:'JIRE',fecha_inicio:'2026-07-27'},OBRAS:[],USER:{id:'u'},console,document,setTimeout,clearTimeout,Uint8Array,XLSX};
 box.window=box;vm.createContext(box);vm.runInContext(code.join('\n'),box);
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
 box.PLATINUM_PERIODOS={estricto:()=>true,resolver:(o,q)=>o===O&&(q.semana===periodo.semana||q.fecha>=periodo.desde&&q.fecha<=periodo.hasta)?periodo:null,porRango:(o,d,h)=>o===O&&d===periodo.desde&&h===periodo.hasta?periodo:null,de:(o,q)=>box.PLATINUM_PERIODOS.resolver(o?.id,q)};
 Object.assign(box,{today:()=>hoy,$:id=>document.getElementById(id),esc,argJs:v=>esc(JSON.stringify(String(v??''))),money:v=>Number(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}),fmtD:f=>f?String(f).slice(0,10).split('-').reverse().join('/'):'',
  fullName:w=>[w.nombres,w.primer_apellido,w.segundo_apellido].filter(Boolean).join(' '),textoError:e=>e.message,toast(){},confirm:()=>true,puedeEditarTrabajador:()=>true,exigeEdicion:()=>true,ctrlEmpresaLinea:()=>'',modal:h=>{document.getElementById('modals').innerHTML='<div>'+h+'</div>';},
  pyDatosFrescos:async()=>true,sha256Hex:async()=>'a'.repeat(64),ST:{title:{},head:{},cell:{},cellC:{},money:{}}});
 box.FISC();return Object.assign(box,{documento:document,ventana:window});
};
exports.persona=(n,sd,x={})=>({id:exports.id(n),obra_id:O,no_trab:n,nombres:'PERSONA',primer_apellido:'FICTICIA',segundo_apellido:'N'+n,estatus:'ACTIVO',periodo_pago:'SEMANAL',sd,sdi:Math.round(sd*1.0493*100)/100,fecha_alta:'2026-02-02',cuenta:'1234567890',forma_pago:'TRANSFERENCIA',...x});
/* Cuenta de NOI escrita aparte: tarifa con el límite superior del renglón anterior. */
exports.noi=(tarifa,{total,local=0,subsidio,retenido})=>{const b=total-local,t=tarifa.filter(r=>b>=r[0]).at(-1),limite=t[0]>.01?Math.round((t[0]-.01)*100)/100:t[0],isr=t[2]+(b-limite)*t[3]/100;
 return {limite,cuota:t[2],tasa:t[3]/100,isr:Math.max(0,isr-subsidio)-retenido};};
/* Libro con la forma del «Desglose de ISR» de NOI. filas: [no, nombre, sd, total, subsidio, retenido, {limite,cuota,tasa,isr}, local]. */
exports.libro=(filas,{tipo='Anual',periodo='Del 28/Dic/26 al 31/Dic/26',factor='1.000000',alterar}={})=>{
 const h=[];h[0]='Trabajador';h[1]='Nombre';h[2]='Salario Diario';h[3]='Gravable Acumulado a la Fecha';h[4]=' - Impuesto Local Acumulado a la Fecha';h[9]=' - Límite Inferior';h[11]=' * Porcentaje';h[13]=' + Cuota Fija';h[19]=' - Acumulado Subsidio Empleo Aplicado';h[23]=' - ISR Acumulado';h[24]=' = ISR del Periodo';h[25]=' Subs. Empleo de la Nómina';
 const rows=[['Nombre de la Empresa: EMPRESA FICTICIA'],['Desglose de ISR'],['Periodo de Pago: '+periodo],['Deducción: D001 ISR'],['Tipo de Cálculo de ISR: '+tipo],['Factor anual (Días año/ Días transcurridos): '+factor],[],h];
 for(const [no,nombre,sd,total,subsidio,retenido,t,local=0] of filas){const x=[];Object.assign(x,{0:'         '+no,1:nombre,2:sd,3:total,4:local,9:t.limite,11:t.tasa,13:t.cuota,19:subsidio,23:retenido,24:t.isr,25:0});rows.push(x);}
 rows.push(['Total de trabajadores: '+filas.length]);if(alterar)alterar(rows);const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),'Desglose');return XLSX.read(XLSX.write(wb,{type:'buffer',bookType:'xlsx'}),{type:'buffer'});};
/* Tarifa anual que no es la oficial (la misma forma, límites y cuotas menores): simula la tabla sin actualizar en NOI. */
exports.vencida=oficial=>oficial.map((t,i)=>[i?Math.round(((oficial[i-1][1]*.88)+.01)*100)/100:.01,Math.round(t[1]*.88*100)/100,Math.round(t[2]*.88*100)/100,t[3]]);
