// Entorno de las pruebas del ajuste anual de ISR semanal: código real de todos los módulos, servidor simulado y personas ficticias. Sin red.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),acorn=require('acorn'),XLSX=require('xlsx-js-style'),{parseHTML}=require('linkedom');
const raiz=path.resolve(__dirname,'..'),O=exports.O='0b000000-0000-0000-0000-000000000003';
exports.id=n=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0');
exports.J=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
const PAR={dias_pago:4,dias_laborables:6,subsidio:'NORMAL',prestamos:'COMPLETO',parte:'1'};
/* Última nómina de 2026: cuatro días, del 28 al 31 de diciembre, pagada el 30. */
exports.PERIODO={semana:23,numero_noi:54,desde:'2026-12-28',hasta:'2026-12-31',fecha_pago:'2026-12-30',parametros:PAR};
exports.ULTIMA={semana:23,numero_noi:54,desde:'2026-12-28',hasta:'2026-12-31',fecha_pago:'2026-12-30'};
/* Las nóminas de diciembre anteriores a la última: la primera empieza el 30 de noviembre. */
exports.DICIEMBRE=[...[['2026-11-30','2026-12-06'],['2026-12-07','2026-12-13'],['2026-12-14','2026-12-20'],['2026-12-21','2026-12-27']].map(([desde,hasta],i)=>({semana:19+i,numero_noi:50+i,desde,hasta,fecha_pago:null})),exports.PERIODO];
exports.crear=({diasMes=30.4,hoy='2026-12-29',periodo=exports.PERIODO,periodos=[periodo]}={})=>{
 const {document,window}=parseHTML('<html><body><div id="modals"></div></body></html>'),code=[],K=['PERIODOS','ISR_M','ISR_A','F_SEM','SEMANA1','normSem','ISRA_NOMBRE','ISRQ_METODOS','argJs'];
 for(const p of JSON.parse(fs.readFileSync(path.join(raiz,'frontend/modulos.json'),'utf8')).modules){const s=fs.readFileSync(path.join(raiz,p),'utf8');
  for(const k of acorn.parse(s,{ecmaVersion:'latest'}).body)if(k.type==='FunctionDeclaration'||k.type==='VariableDeclaration'&&k.declarations.some(d=>K.includes(d.id.name)))code.push(s.slice(k.start,k.end).replace(/^const /,'var '));}
 const box={CFGEMP:{motores_nomina:{SEMANAL:diasMes?{por_obra:{[O]:{dias_mes:diasMes,desde:'2026-12-28'}}}:{},QUINCENAL:{por_obra:{[O]:{codigo:'FICTICIO',dias_fiscales:15.21,divisor_isr:365/12,factor_falta:7/6,criterio_limite_inferior:'NOI_SUPERIOR_ANTERIOR'}}}}},
  DESC:[],WORKERS:[],DIFS:[],FINTRANS:[],ALTAS_CORTAS:[],OBRA:{id:O,nombre:'CENTRO FICTICIO',empresa_codigo:'JIRE',fecha_inicio:'2026-07-27'},OBRAS:[],USER:{id:'u'},console,document,setTimeout,clearTimeout,Uint8Array,XLSX};
 box.window=box;vm.createContext(box);vm.runInContext(code.join('\n'),box);
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
 box.PLATINUM_PERIODOS={estricto:()=>true,fechaLocal:d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'),resolver:(o,q)=>o===O&&periodos.find(p=>q.semana===p.semana||q.fecha>=p.desde&&q.fecha<=p.hasta)||null,porRango:(o,d,h)=>o===O&&periodos.find(p=>d===p.desde&&h===p.hasta)||null,de:(o,q)=>box.PLATINUM_PERIODOS.resolver(o?.id,q)};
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
/* Libro «Ajustado». filas: [no, nombre, sd, acumulado del mes sin esta nómina, gravable de esta nómina, retenido, ISR del periodo, local]. */
exports.libroAjustado=(filas,{periodo='Del 28/Dic/26 al 31/Dic/26',alterar}={})=>{
 const h=[];h[0]='Trabajador';h[1]='Nombre';h[2]='Salario Diario';h[3]='Gravable Acumulado';h[4]=' + Gravable de la Nómina';h[5]=' - Impuesto Local';h[21]=' - ISR Retenido';h[22]=' = ISR del Periodo';
 const rows=[['Nombre de la Empresa: EMPRESA FICTICIA'],['Desglose de ISR'],['Periodo de Pago: '+periodo],['Deducción: D001 ISR'],['Tipo de Cálculo de ISR: Ajustado'],['Factor mensual: 1.000000'],[],h];
 for(const [no,nombre,sd,acumulado,actual,retenido,isr,local=0] of filas){const x=[];Object.assign(x,{0:'         '+no,1:nombre,2:sd,3:acumulado,4:actual,5:local,21:retenido,22:isr});rows.push(x);}
 rows.push(['Total de trabajadores: '+filas.length]);if(alterar)alterar(rows);const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),'Desglose');return XLSX.read(XLSX.write(wb,{type:'buffer',bookType:'xlsx'}),{type:'buffer'});};
/* «Desglose de ISR» de una persona por hoja, como lo imprime NOI: rótulos y datos sueltos, con el dato unos puntos arriba o abajo de su rótulo.
   persona: igual que en «Ajustado», más el renglón de la tarifa {limite,tasa,cuota}. Devuelve [texto, x, y desde arriba]. */
exports.hojaPersona=([no,nombre,sd,acumulado,actual,retenido,isr],t,{tipo='AJUSTADO',fecha='31/Dic/26',dias=4,alterar}={})=>{
 const f=v=>v.toLocaleString('en-US',{minimumFractionDigits:4,maximumFractionDigits:4}),b=acumulado+actual,exc=b-t.limite,mar=exc*t.tasa,det=mar+t.cuota,ps=[['EMPRESA FICTICIA',212,47],['Desglose de ISR',240,70],['TIPO DE CALCULO '+tipo,190,92],['Trabajador:',31,112],[String(no),103,112],[nombre,129,112],['Nomina:',31,126],[fecha,85,128],['Dias de pago:',31,139],[f(dias),85,140],['Salario Diario',31,154],[f(sd),99,154],['Ba se gra va ble me nsua l',32,182],
  ...[['Gravable acumulado',acumulado,202,-2],['+Gravable del periodo',actual,214,-2],['=Gravable mensual',b,234,1]].flatMap(([k,v,y,d])=>[[k,45,y],[f(v),232,y+d]]),['Impuesto determinado(art.113)',31,266],['Subs. E.de te rmina do(a rt. Octa vo)',316,263],
  ['Numero de la tabla de impuesto',45,286],['1',282,288],...[['Gravable mensual',b,299,3],['-Limte inferior',t.limite,313,2],['=Exc limite inf.',exc,333,2],['*Porcentaje',t.tasa*100,346,5],['=Imp. marginal',mar,368,3],['+Cuota fija',t.cuota,391,2],['=Impuesto determinado(art 113)',det,414,0]].flatMap(([k,v,y,d])=>[[k,45,y],[f(v),232,y+d]]),
  ['Numero de la tabla del Subs. Empleo',325,287],['3',560,287],['Subs.Empleo acumulado anual',325,301],[f(b),513,301],['Subs. E. determinado(art.octavo)',325,316],[f(0),537,316],['ISR de la nomina',29,436],['Subs. Emple o de la nómina',318,436],
  ...[['ISR determinado',retenido+isr,456,2],['-ISR acumulado',retenido,472,1],['=ISR de la nomina',isr,494,0]].flatMap(([k,v,y,d])=>[[k,43,y],[f(v),237,y+d]]),['S.E. determinado(art.octavo)',327,457],[f(det),527,455],['-Subs. Empleo acumulado',327,470],[f(retenido),535,470],['=Subs.Empleo de la nómina',327,494],[f(0),546,494],['Usuario:',32,754],['Administrador',70,754],['30/12/2026 10:00:00 a. m.',300,754],['Pág.',496,753],['1',518,753]];
 return alterar?alterar(ps)||ps:ps;};
exports.pdfHojas=async hojas=>{const {PDFDocument,StandardFonts}=require('pdf-lib'),d=await PDFDocument.create(),l=await d.embedFont(StandardFonts.Helvetica);for(const ps of hojas){const p=d.addPage([612,792]);for(const [t,x,y] of ps)p.drawText(t,{x,y:792-y,size:9,font:l});}return Buffer.from(await d.save());};
/* El mismo reporte en Excel. renglon: alto en puntos; juntas: todas las personas en una sola hoja del libro. */
exports.excelHojas=(hojas,{renglon=13,columna=20,numeros=true,juntas=false,bookType='xlsx',fechaExcel=false}={})=>{const wb=XLSX.utils.book_new();let ws={},base=0;const cierra=()=>{ws['!ref']='A1:IV999';XLSX.utils.book_append_sheet(wb,ws,'Hoja '+(wb.SheetNames.length+1));ws={};base=0;};
 hojas.forEach((ps,i)=>{for(const [t,x,y] of ps){const v=fechaExcel&&/^\d+\/[A-Za-z]+\/\d+$/.test(t)?46387:numeros&&/^-?[\d,]+(\.\d+)?$/.test(t)?Number(t.replace(/,/g,'')):t;let c=Math.round(x/columna),a;while(ws[a=XLSX.utils.encode_cell({r:base+Math.round(y/renglon),c})])c++;ws[a]={t:typeof v==='number'?'n':'s',v};}
  if(juntas&&i<hojas.length-1)base+=Math.ceil(792/renglon);else cierra();});return XLSX.write(wb,{type:'buffer',bookType});};
/* pdf.js del sitio, sin red ni avisos de fuentes. */
exports.pdfjs=()=>{const d=path.join(raiz,'assets/vendor/pdfjs-3.11.174'),l=require(path.join(d,'pdf.min.js'));l.GlobalWorkerOptions.workerSrc=path.join(d,'pdf.worker.min.js');return {GlobalWorkerOptions:l.GlobalWorkerOptions,getDocument:o=>l.getDocument({...o,verbosity:0})};};
/* Tablas del conciliador de aguinaldo que lee el ajuste del mes y que no vienen en la base de las pruebas PostgreSQL. */
exports.TABLAS_AGUINALDO=`create table if not exists public.control_aguinaldo_expedientes(id uuid not null default gen_random_uuid(),obra_id uuid not null,empresa_codigo text not null,ejercicio integer not null,folio integer not null default 1,estado text not null default 'ABIERTO',snapshot jsonb not null);
create table if not exists public.control_aguinaldo_pagos(id uuid not null default gen_random_uuid(),expediente_id uuid not null,obra_id uuid not null,trabajador_id uuid not null,parte integer not null default 1,medio text not null default 'BANCO',importe numeric not null,estado text not null,fecha_pago date not null);
create table if not exists public.control_aguinaldo_timbrados(id uuid not null default gen_random_uuid(),expediente_id uuid not null,obra_id uuid not null,trabajador_id uuid not null,fecha_pago date not null,isr numeric not null,aguinaldo_gravado numeric not null,aguinaldo_exento numeric not null default 0,vigente boolean not null default true);`;
