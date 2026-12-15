// Aguinaldo con todas las incidencias como NOI: séptimo día proporcional (7/6) por periodo de nómina con tope,
// los 19 tipos del catálogo NOI, incapacidades del expediente IMSS de cualquier ramo y avisos. Usa el código real
// (núcleo 72, corrida 74 y motores) en una caja aislada; los netos de referencia son los del reporte NOI de un
// centro real (sólo importes, sin datos personales). Sin red ni base de datos.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),{parseHTML}=require('linkedom');
const {document}=parseHTML('<html><body><div id="modals"></div></body></html>');
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{const j=x=>x===undefined?x:JSON.parse(JSON.stringify(x));assert.deepStrictEqual(j(a),j(b),m);n++;};
const code=[],mods=JSON.parse(fs.readFileSync('frontend/modulos.json','utf8')).modules;
for(const p of mods){const s=fs.readFileSync(p,'utf8');
 for(const node of acorn.parse(s,{ecmaVersion:'latest'}).body)if(node.type==='FunctionDeclaration'||node.type==='VariableDeclaration'&&node.declarations.every(x=>x.init&&['ISR_M','F_SEM','PERIODOS','ISR_TABLA','MOTOR_NOMINA_VERSION','SEMANA1'].includes(x.id.name)))code.push(s.slice(node.start,node.end));}
const obras=[{id:'O-S',nombre:'OBRA SEMANAL',fecha_inicio:'2026-03-30',empresa_codigo:'PLATINUM',activa:true},
 {id:'O-Q',nombre:'QUINCENAL CON PERFIL',fecha_inicio:'2026-03-30',empresa_codigo:'PLATINUM',activa:true},
 {id:'O-Q1',nombre:'QUINCENAL FACTOR 1',fecha_inicio:'2026-03-30',empresa_codigo:'PLATINUM',activa:true},
 {id:'O-QX',nombre:'QUINCENAL SIN PERFIL',fecha_inicio:'2026-03-30',empresa_codigo:'PLATINUM',activa:true},
 {id:'O-OF',nombre:'ADMINISTRATIVOS FICTICIOS',tipo:'OFICINA',fecha_inicio:'2026-03-30',empresa_codigo:'PLATINUM',activa:true}];
const perfil=f=>({codigo:'FICTICIO',dias_fiscales:15.21,divisor_isr:365/12,factor_falta:f,criterio_limite_inferior:'NOI_SUPERIOR_ANTERIOR'});
const box={ES_VIP:false,APP_USER:{rol:'CONSULTA'},window:null,document,console,Date,Math,JSON,Number,String,Array,Object,Set,Map,Promise,Error,RegExp,Symbol,Intl,
 OBRA:obras[0],OBRAS:obras,WORKERS:[],EMPRESA_ACTIVA:'PLATINUM',EMPRESAS:{PLATINUM:{nombre:'PLATINUM',corto:'PLATINUM'}},
 CFGEMP:{fiscal:{anio:2026,sm:315.04,uma:117.31,umi:100.81,subsidio_pct:15.02,subsidio_tope_mensual:11492.66,subsidio_semanal_metodo:'cuota_diaria_truncada'},
  motores_nomina:{QUINCENAL:{por_obra:{'O-Q':perfil(7/6),'O-Q1':perfil(1)}}}},
 CUADS:[],CONTRATISTAS:[],DESC:[],USER:{id:'u'},ST:{}};
box.window=box;box.globalThis=box;vm.createContext(box);
vm.runInContext(`const $=id=>document.getElementById(id);const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fullName=w=>[w.primer_apellido,w.nombres].filter(Boolean).join(' ');const money=v=>Number(v).toFixed(2);
const fmtD=v=>{if(!v)return'';const[y,m,d]=String(v).slice(0,10).split('-');return d+'/'+m+'/'+y;};const today=()=>'2026-12-04';`+code.join('\n'),box);
for(const m of ['72-aguinaldo-nucleo','74-aguinaldo-corrida','77-aguinaldo-evidencias','87-continuidad-laboral'])vm.runInContext(fs.readFileSync('frontend/modulos/'+m+'.js','utf8'),box);
const A=box.PLATINUM_AGUINALDO,UI=box.PLATINUM_AGUINALDO_UI,F=UI.fuentes,P=UI._pruebas;
const r4=v=>Math.round(v*1e4)/1e4;
const W=(o={})=>({id:'w',obra_id:'O-S',no_trab:1,nombres:'PRUEBA',primer_apellido:'A',estatus:'ACTIVO',periodo_pago:'SEMANAL',sd:362,sdi:380,sal_semanal:2534,fecha_alta:'2026-05-11',eliminado:false,...o});
const cal=(fecha,id=2,extra={})=>({id:'c'+fecha+id,fecha,id_incidencia:id,clase_catalogo:id===1||[3,5,7,10,12,14,16,17,18,19].includes(id)?'INCAPACIDAD':'AUSENTISMO',...extra});
const rango=(desde,hasta,faltas,extra={})=>({id:'d'+desde,tipo:'FALTA',motivo:faltas+' FALTAS · NETO NOI −$1',calculo:null,periodo:{desde,hasta},...extra});
const inc=(fecha,ramo='ENFERMEDAD_GENERAL',extra={})=>({id:'s:'+fecha,caso_id:'caso',anio:2026,semana:0,fecha,dias:1,pagador:'IMSS',estado_semana:'APLICADO',ramo,calificacion_rt:null,reservado:false,...extra});
function derecho(w,x,inicio,{eg=false,corte='2026-12-31'}={}){
 const aus=F.ausenciasDe(x,w);
 const d=A.calcularDerecho({ejercicio:2026,salario_base:Number(w.sd),dias_pactados:15,corte,hoy:'2026-12-04',tramos:[{desde:inicio,hasta:null}],
  politica:{computa:{ENFERMEDAD_GENERAL:eg}},ausencias:{digitales:aus.digitales,rangos:aus.rangos,historicas:aus.historicas,factor_falta:aus.factor_falta,periodoDe:aus.periodoDe}});
 return {aus,d};
}
const codigos=aus=>aus.avisos.map(a=>a.codigo);

// 1) Paridad con el reporte NOI real (neto = bruto: sin ISR por estar dentro de la exención).
{let {d}=derecho(W({sd:362}),{calendario:[cal('2026-11-25',2,{afecta_septimo:true,periodo:{desde:'2026-11-23',hasta:'2026-11-29'}})]},'2026-05-11');
 eq([r4(d.faltas_afectan),r4(d.dias_computables),d.bruto,d.faltas_dias_naturales],[1.1667,233.8333,3478.67,1],'1 falta del calendario = 7/6 de día: $3,478.67 como NOI (antes $3,481.15)');}
{let {d}=derecho(W({sd:329}),{faltas_semana:[rango('2026-09-21','2026-09-27',3),rango('2026-09-28','2026-10-04',1),rango('2026-11-02','2026-11-08',3)]},'2026-09-21');
 eq([r4(d.faltas_afectan),d.bruto],[8.1667,1268.68],'3 + 1 + 3 faltas en tres semanas = 49/6 días: $1,268.68 como NOI');}
{let {d}=derecho(W({sd:362}),{faltas_semana:[rango('2026-09-14','2026-09-20',6)]},'2026-06-15');
 eq([d.faltas_afectan,d.bruto],[7,2871.21],'6 faltas (lunes a sábado) = semana completa de 7 días: $2,871.21 como NOI');}
{let {d}=derecho(W({sd:329}),{calendario:['2026-11-23','2026-11-24','2026-11-25','2026-11-26','2026-11-29'].map(f=>cal(f,2,{afecta_septimo:true}))},'2026-10-19');
 eq([r4(d.faltas_afectan),d.bruto],[5.8333,921.65],'5 días del calendario (uno en domingo) en una semana = 35/6: $921.65 como NOI');}
{let x={calendario:[...['09','10','11','12','13','14','15'].map(f=>cal('2026-11-'+f)),...['17','18','19','20','21','22'].map(f=>cal('2026-11-'+f)),...['23','24','25','26','27'].map(f=>cal('2026-11-'+f))]};
 let {d}=derecho(W({sd:362}),x,'2026-11-09');
 eq([r4(d.faltas_afectan),r4(d.dias_computables),d.bruto],[19.8333,33.1667,493.41],'semana completa (7) + 6 días + 5 días: cada semana topada a 7; $493.41 como NOI sin la semana 36');
 x.calendario.push(...['2026-11-30','2026-12-01','2026-12-02','2026-12-03'].map(f=>cal(f)));
 ({d}=derecho(W({sd:362}),x,'2026-11-09'));eq([r4(d.faltas_afectan),d.bruto],[24.5,423.99],'con las 4 faltas de la semana 36 (30/11 a 03/12) que NOI aún no tenía');}
// Incapacidad por enfermedad general aplicada a nómina (2 días sin salario) + semana completa de faltas.
{const x={faltas_semana:[rango('2026-10-26','2026-11-01',7)],incapacidades:[inc('2026-10-19'),inc('2026-10-20',undefined,{pagador:'SIN_PAGO'})]};
 let {d,aus}=derecho(W({sd:362}),x,'2026-07-06');
 eq([d.faltas_afectan,d.bruto,codigos(aus)],[9,2529.04,[]],'7 faltas + 2 días de incapacidad EG: $2,529.04 como NOI (antes la corrida no leía el caso IMSS)');
 ({d}=derecho(W({sd:362}),x,'2026-07-06',{eg:true}));eq(d.faltas_afectan,7,'si la corrida pacta que la enfermedad general computa, sus días no se descuentan');}

// 2) Tope por periodo y periodos parciales.
{let {d}=derecho(W(),{faltas_semana:[rango('2026-10-19','2026-10-25',5)],incapacidades:[inc('2026-10-24'),inc('2026-10-25')]},'2026-07-06');
 eq(d.faltas_afectan,7,'5 faltas (5.83) + 2 días de incapacidad en la misma semana: tope de 7 días');}
{let {d}=derecho(W(),{calendario:['2026-11-23','2026-11-24','2026-11-25','2026-11-26','2026-11-27','2026-11-28','2026-11-29'].map(f=>cal(f))},'2026-07-06');
 eq([d.faltas_afectan,d.septimo_proporcional,d.faltas_dias_naturales],[7,0,7],'7 días de falta capturados (incluido domingo) = 7, no 8.17');}
{let {d}=derecho(W({fecha_alta:'2026-11-27'}),{calendario:['2026-11-27','2026-11-28','2026-11-29'].map(f=>cal(f))},'2026-11-27');
 eq(d.faltas_afectan,3,'alta en viernes: la semana sólo tiene 3 días de vínculo (3.5 → 3)');}
{let {d}=derecho(W({fecha_alta:'2026-11-25'}),{calendario:['2026-11-26','2026-11-27'].map(f=>cal(f))},'2026-11-25');
 eq(r4(d.faltas_afectan),2.3333,'alta en miércoles con 2 faltas: 7/6 cada una, sin llegar al tope de 5');}

// 3) Los 19 tipos del catálogo NOI.
eq([2,9,17,18,19].map(i=>A.naturalezaCatalogo(i)),['FALTA_INJUSTIFICADA','FALTA_INJUSTIFICADA','RIESGO_TRABAJO','RIESGO_TRABAJO','RIESGO_TRABAJO'],'2 y 9 faltas; 17 a 19 riesgo de trabajo');
eq(['ENFERMEDAD GENERAL','MATERNIDAD','RIESGO DE TRABAJO',null].map(r=>A.naturalezaCatalogo(1,r)),['ENFERMEDAD_GENERAL','MATERNIDAD','RIESGO_TRABAJO','SIN_CLASIFICAR'],'1 por el ramo del certificado');
eq([4,6,8,11,13,15].map(i=>A.naturalezaCatalogo(i,null,'AUSENTISMO')),Array(6).fill('FALTA_INJUSTIFICADA'),'genéricos de ausentismo (4, 6, 8, 11, 13, 15): día no laborado ni pagado');
eq([3,5,7,10,12,14,16].map(i=>A.naturalezaCatalogo(i,null,'INCAPACIDAD')),Array(7).fill('SIN_CLASIFICAR'),'genéricos de incapacidad sin ramo: pendientes, no se adivinan');
eq([A.naturalezaCatalogo(3,'ENFERMEDAD_GENERAL','INCAPACIDAD'),A.naturalezaCatalogo(10,'RIESGO_TRABAJO','INCAPACIDAD'),A.naturalezaCatalogo(12,'MATERNIDAD','INCAPACIDAD')],['ENFERMEDAD_GENERAL','RIESGO_TRABAJO','MATERNIDAD'],'genéricos de incapacidad con ramo');
eq(A.naturalezaCatalogo(99,null,'AUSENTISMO'),'SIN_CLASIFICAR','clave fuera del catálogo NOI: pendiente');
{const semana=['2026-11-23','2026-11-24'];
 let {d}=derecho(W(),{calendario:semana.map(f=>cal(f,9,{afecta_septimo:false}))},'2026-07-06');eq(d.faltas_afectan,2,'tipo 9 (ausentismo sin séptimo): 1 día cada uno');
 ({d}=derecho(W(),{calendario:semana.map(f=>cal(f,4,{afecta_septimo:true}))},'2026-07-06'));eq(r4(d.faltas_afectan),2.3333,'tipo 4 (ausentismo que afecta el séptimo): 7/6');
 ({d}=derecho(W(),{calendario:semana.map(f=>cal(f,11,{afecta_septimo:false}))},'2026-07-06'));eq(d.faltas_afectan,2,'tipo 11 (ausentismo sin séptimo): 1');
 ({d}=derecho(W(),{calendario:[cal('2026-11-23',2,{afecta_septimo:true}),cal('2026-11-24',9,{afecta_septimo:false})]},'2026-07-06'));eq(r4(d.faltas_afectan),2.1667,'en la misma semana: 7/6 + 1');
 ({d}=derecho(W(),{calendario:semana.map(f=>cal(f,10,{afecta_septimo:true,ramo:'RIESGO DE TRABAJO'}))},'2026-07-06'));eq(d.faltas_afectan,0,'incapacidad genérica de riesgo de trabajo: computa');
 ({d}=derecho(W(),{calendario:semana.map(f=>cal(f,3,{afecta_septimo:false,ramo:'ENFERMEDAD GENERAL'}))},'2026-07-06'));eq(d.faltas_afectan,2,'incapacidad genérica de enfermedad general: no computa, sin séptimo');
 const sin=derecho(W(),{calendario:[cal('2026-11-23',5)]},'2026-07-06');eq([sin.d.faltas_afectan,sin.d.ausencias.sin_clasificar],[0,1],'incapacidad genérica sin ramo: queda pendiente');
 ({d}=derecho(W(),{calendario:semana.map(f=>({...cal(f,2),afecta_septimo:undefined}))},'2026-07-06'));eq(r4(d.faltas_afectan),2.3333,'contexto anterior sin afecta_septimo: el tipo 2 afecta el séptimo');}

// 4) Incapacidades del expediente IMSS por ramo, estado y permisos.
{const base=['2026-11-23','2026-11-24','2026-11-25'];
 const corre=(e,o)=>derecho(W(),{incapacidades:base.map(f=>inc(f,...e))},'2026-07-06',o);
 eq(corre(['ENFERMEDAD_GENERAL']).d.faltas_afectan,3,'enfermedad general: 3 días (sin séptimo)');
 eq(corre(['RIESGO_TRABAJO']).d.faltas_afectan,0,'riesgo de trabajo: computa (LFT 42-II)');
 eq(corre(['MATERNIDAD']).d.faltas_afectan,0,'maternidad: computa (LFT 170)');
 eq(corre(['ENFERMEDAD_GENERAL',{calificacion_rt:'SI_TRABAJO'}]).d.faltas_afectan,0,'calificada como riesgo de trabajo (ST-7): computa');
 let r=corre(['SIN_CERTIFICADO']);eq([r.d.faltas_afectan,codigos(r.aus)],[0,['INCAPACIDAD_SIN_CERTIFICADO']],'sin certificado: no se descuenta y se avisa (NOI tampoco lo registra como incapacidad)');
 ok(r.aus.avisos[0].bloquea===false&&/3 día\(s\)/.test(r.aus.avisos[0].texto),'aviso con los días, no bloquea');
 r=corre(['ENFERMEDAD_GENERAL',{estado_semana:'PENDIENTE'}]);eq([r.d.faltas_afectan,codigos(r.aus)],[0,['INCAPACIDAD_SIN_APLICAR']],'semana sin aplicar a nómina: no se descuenta y se avisa');
 r=derecho(W(),{faltas_semana:[rango('2026-11-23','2026-11-29',7)],incapacidades:base.map(f=>inc(f,'ENFERMEDAD_GENERAL',{estado_semana:'PENDIENTE'}))},'2026-07-06');
 eq([r.d.faltas_afectan,codigos(r.aus)],[7,[]],'semana pendiente ya cubierta por faltas: sin aviso y sin contar dos veces');
 r=corre([null,{reservado:true}]);eq([r.d.ausencias.sin_clasificar,codigos(r.aus)],[3,['SALUD_RESERVADA']],'sin permiso de salud: reservada y pendiente de clasificar');
 r=derecho(W(),{incapacidades:[{id:'s1',anio:2026,semana:31,fecha:null,dias:4,sin_fechas:true,estado_semana:'APLICADO',ramo:'ENFERMEDAD_GENERAL'}]},'2026-07-06');
 ok(r.aus.avisos.some(a=>a.codigo==='INCAPACIDAD_SIN_FECHAS'&&a.bloquea),'días sin calendario por día: bloquea, no se reparten por suposición');
 r=derecho(W(),{calendario:[cal('2026-11-23')],incapacidades:[inc('2026-11-23')]},'2026-07-06');
 eq(r4(r.d.faltas_afectan),1.1667,'el mismo día en el calendario y en el caso IMSS cuenta una vez');}

// 5) Descuentos semanales.
{let r=derecho(W(),{faltas_semana:[{id:'m',tipo:'INCIDENCIA',motivo:'INCIDENCIA',monto:1000,calculo:{modo:'MANUAL',faltas:0,incapacidad_imss:0},periodo:{desde:'2026-10-26',hasta:'2026-11-01'}}]},'2026-07-06');
 eq([r.d.faltas_afectan,codigos(r.aus)],[0,[]],'incidencia monetaria con 0 faltas: no afecta');
 r=derecho(W(),{faltas_semana:[{id:'p',tipo:'INCIDENCIA',motivo:'AJUSTE PROVISIONAL NOI S27 POR INCAPACIDAD REFERIDA; CERTIFICADO PENDIENTE',monto:2400.26,calculo:null,periodo:{desde:'2026-09-28',hasta:'2026-10-04'}}]},'2026-07-06');
 eq([r.d.faltas_afectan,codigos(r.aus)],[0,['INCIDENCIA_SIN_DIAS']],'incidencia sin días ni caso IMSS: se avisa, no se deduce del importe');
 r=derecho(W(),{faltas_semana:[{id:'i',tipo:'FALTA',motivo:'X',calculo:{modo:'INCREMENTAL_IMSS',faltas:2,incapacidad_imss:3},periodo:{desde:'2026-10-19',hasta:'2026-10-25'}}],
  incapacidades:['2026-10-21','2026-10-22','2026-10-23'].map(f=>inc(f))},'2026-07-06');
 eq(r4(r.d.faltas_afectan),5.3333,'falta incremental sobre incapacidad: los 3 días IMSS salen del caso (una vez) + 2 faltas × 7/6');
 r=derecho(W(),{faltas_semana:[{id:'s',tipo:'FALTA',motivo:'NOTA LIBRE',calculo:null,periodo:{desde:'2026-10-19',hasta:'2026-10-25'}}]},'2026-07-06');
 ok(r.aus.avisos.some(a=>a.codigo==='FALTA_SIN_CANTIDAD'&&a.bloquea),'falta sin cantidad: sigue bloqueando');
 ok(/19\/10\/2026 a 25\/10\/2026/.test(r.aus.avisos.find(a=>a.codigo==='FALTA_SIN_CANTIDAD').texto),'el aviso dice el periodo de la falta');}
// Falta sin desglose (ajuste único NOI) dentro del total de faltas históricas del año: el total ya la cuenta y no bloquea.
{const ajuste={id:'s13',tipo:'FALTA',motivo:'1 FALTA · AJUSTE ÚNICO NOI S13 (19–25/10/2026)',calculo:null,monto:333.51,periodo:{desde:'2026-10-19',hasta:'2026-10-25'}};
 const total=(o={})=>({id:'ht',modo:'TOTAL_AL_CORTE',estado:'VIGENTE',naturaleza:'FALTA_INJUSTIFICADA',rango_desde:'2026-01-01',fecha_corte:'2026-12-10',total_acreditado:11,...o});
 let r=derecho(W({fecha_alta:'2025-11-24'}),{faltas_semana:[ajuste],calendario:[cal('2026-12-07')],historicas:[total()]},'2025-11-24');
 eq([codigos(r.aus),r.aus.avisos[0].bloquea,r.d.faltas_afectan,r.d.faltas_historicas,r.d.ausencias.pendientes.length],[['FALTA_SIN_CANTIDAD_EN_TOTAL'],false,11,10,0],
  'ajuste NOI sin desglose dentro del total de 11: no bloquea; cuentan las 11 del total (10 de complemento + la falta del calendario)');
 ok(/incluida en el total de faltas históricas \(11 del 01\/01\/2026 al 10\/12\/2026\)/.test(r.aus.avisos[0].texto),'el aviso dice qué total la incluye');
 r=derecho(W({fecha_alta:'2025-11-24'}),{faltas_semana:[ajuste],historicas:[total({fecha_corte:'2026-10-20'})]},'2025-11-24');
 ok(r.aus.avisos.some(a=>a.codigo==='FALTA_SIN_CANTIDAD'&&a.bloquea),'si el total no abarca toda la semana, sigue bloqueando');
 r=derecho(W({fecha_alta:'2025-11-24'}),{faltas_semana:[ajuste],historicas:[total({naturaleza:'ENFERMEDAD_GENERAL'})]},'2025-11-24');
 ok(r.aus.avisos.some(a=>a.codigo==='FALTA_SIN_CANTIDAD'&&a.bloquea),'un total de incapacidad no incluye una falta: sigue bloqueando');
 r=derecho(W({fecha_alta:'2025-11-24'}),{faltas_semana:[ajuste],historicas:[total({estado:'SUSTITUIDA'})]},'2025-11-24');
 ok(r.aus.avisos.some(a=>a.codigo==='FALTA_SIN_CANTIDAD'&&a.bloquea),'un total sustituido no cuenta');}

// 6) Faltas históricas: el total al corte ya está en días.
{const h={id:'h',modo:'TOTAL_AL_CORTE',estado:'VIGENTE',naturaleza:'FALTA_INJUSTIFICADA',rango_desde:'2026-07-06',fecha_corte:'2026-09-30',total_acreditado:5};
 let {d}=derecho(W(),{historicas:[h],calendario:[cal('2026-08-18'),cal('2026-10-06')]},'2026-07-06');
 eq(r4(d.faltas_afectan),6.1667,'total de 5 (consume la falta del rango) + 1 falta posterior × 7/6');}

// 7) Factor del motor de nómina de la persona.
{const q=W({obra_id:'O-Q',periodo_pago:'QUINCENAL'}),q1=W({obra_id:'O-Q1',periodo_pago:'QUINCENAL'}),qx=W({obra_id:'O-QX',periodo_pago:'QUINCENAL'});
 const x={calendario:['2026-11-17','2026-11-18'].map(f=>cal(f))};
 let r=derecho(q,x,'2026-07-06');eq([r.d.factor_falta,r4(r.d.faltas_afectan)],[7/6,2.3333],'quincenal con perfil 7/6');
 eq(r.aus.periodoDe('2026-11-17'),{desde:'2026-11-16',hasta:'2026-11-30'},'periodo quincenal: 16 a fin de mes');
 r=derecho(q1,x,'2026-07-06');eq([r.d.factor_falta,r.d.faltas_afectan],[1,2],'quincenal con perfil de factor 1');
 r=derecho(qx,x,'2026-07-06');eq([r.d.factor_falta,r.d.faltas_afectan,codigos(r.aus)],[1,2,['FACTOR_FALTA_SIN_PERFIL']],'quincenal sin perfil: 1 día y aviso');
 r=derecho(W(),x,'2026-07-06');eq([r.d.factor_falta,r.aus.periodoDe('2026-11-17')],[7/6,{desde:'2026-11-16',hasta:'2026-11-22'}],'semanal: 7/6 y semana del calendario del centro');}

// 8) Corrida completa: la fila lleva el factor y los avisos.
{const fx=JSON.parse(fs.readFileSync('scripts/fixtures/aguinaldo-continuidad.json','utf8')).contexto;
 const x={...JSON.parse(JSON.stringify(fx)),ciclo:{...fx.ciclo,inicio:'2026-07-06',desde:'2026-07-06'},faltas_semana:[rango('2026-10-26','2026-11-01',7)],calendario:[],historicas:[],
  incapacidades:[inc('2026-10-19'),inc('2026-10-20'),inc('2026-11-10','SIN_CERTIFICADO')]};
 delete x.ciclo.continuidad;delete x.ciclo.incorporacion;
 const w=W({id:fx.trabajador_id,fecha_alta:'2026-07-06',sd:362});
 const p={ejercicio:2026,modo:'VINCULO',desde:'2026-01-01',hasta:'2026-12-31',estatus:'ACTIVOS_HOY',fecha_estatus:'2026-12-04',corte:'2026-12-31',dias_pactados:15,respaldo_pactado:'',
  eg_computa:false,baja_inclusiva:true,exigir_cobertura:false,fecha_destino:'2026-12-07',metodo_isr:'ART96',periodicidad:'TODOS'};
 const f=P.calcularPersona(w,x,p);
 eq([f.fila.derecho.factor_falta,f.fila.derecho.faltas_afectan,f.fila.bruto_causado],[7/6,9,2529.04],'la corrida aplica el factor del motor y lee el caso IMSS');
 ok(f.fila.observaciones.some(o=>o.codigo==='INCAPACIDAD_SIN_CERTIFICADO'&&!o.bloquea),'el aviso de incapacidad sin certificado llega a la fila sin bloquearla');
 eq(A.VERSION,'AGUINALDO_2026_V3','versión de reglas actualizada');

 // Corrida de una persona con baja y reingreso en el año: un total del año completo no se puede ubicar en el ciclo vigente.
 const ciclo=y=>({...JSON.parse(JSON.stringify(fx)),ciclo:{...fx.ciclo,inicio:'2026-07-13',desde:'2026-07-13'},faltas_semana:[],calendario:[],incapacidades:[],historicas:y});
 const wr=W({id:fx.trabajador_id,fecha_alta:'2025-09-01',fecha_baja:'2026-06-29',fecha_reingreso:'2026-07-13',sd:362});
 const anual={id:'ha',modo:'TOTAL_AL_CORTE',estado:'VIGENTE',naturaleza:'FALTA_INJUSTIFICADA',rango_desde:'2026-01-01',fecha_corte:'2026-12-10',total_acreditado:1};
 const xc=ciclo([anual]);delete xc.ciclo.continuidad;delete xc.ciclo.incorporacion;
 let g=P.calcularPersona(wr,xc,p),o=g.fila.observaciones.find(z=>z.codigo==='AGREGADO_SIN_DESGLOSE');
 ok(o&&o.bloquea&&g.fila.estado!=='LISTA','total del 01/01 con reingreso el 13/07: sigue sin poder ubicarse (no se reparte por suposición)');
 ok(/empieza antes del periodo que se calcula \(desde el 13\/07\/2026/.test(o.texto)&&/«Corregir»/.test(o.texto)&&/que el rango empiece el 13\/07\/2026/.test(o.texto),'el mensaje dice el inicio del ciclo y cómo corregirlo');
 const xd=ciclo([{...anual,rango_desde:'2026-07-13'}]);delete xd.ciclo.continuidad;delete xd.ciclo.incorporacion;
 g=P.calcularPersona(wr,xd,p);
 eq([g.fila.observaciones.some(z=>z.bloquea),g.fila.derecho.faltas_afectan],[false,1],'corregido para empezar en el reingreso: se calcula con 1 falta');
 const xa=ciclo([{...anual,rango_desde:'2026-01-01',fecha_corte:'2026-06-29'}]);delete xa.ciclo.continuidad;delete xa.ciclo.incorporacion;
 g=P.calcularPersona(wr,xa,p);
 eq([g.fila.observaciones.some(z=>z.bloquea),g.fila.derecho.faltas_afectan],[false,0],'corregido al ciclo anterior: no afecta el ciclo vigente');}

// 8b) Centro administrativo (tipo OFICINA): las faltas y ausencias sólo afectan el salario; el aguinaldo se causa con los
//     días completos (política de la empresa, 15/12/2026). Una obra con las mismas capturas sí las descuenta.
{const fx=JSON.parse(fs.readFileSync('scripts/fixtures/aguinaldo-continuidad.json','utf8')).contexto;
 const x={...JSON.parse(JSON.stringify(fx)),ciclo:{...fx.ciclo,inicio:'2026-01-01',desde:'2026-01-01'},faltas_semana:[rango('2026-10-26','2026-11-01',2),{id:'sin',tipo:'FALTA',motivo:'NOTA SIN CANTIDAD',calculo:null,periodo:{desde:'2026-11-16',hasta:'2026-11-22'}}],
  calendario:[cal('2026-03-03')],incapacidades:[inc('2026-10-19')],
  historicas:[{id:'ho',modo:'TOTAL_AL_CORTE',estado:'VIGENTE',naturaleza:'FALTA_INJUSTIFICADA',rango_desde:'2026-01-01',fecha_corte:'2026-10-31',total_acreditado:'5.00'}]};
 delete x.ciclo.continuidad;delete x.ciclo.incorporacion;
 const p={ejercicio:2026,modo:'VINCULO',desde:'2026-01-01',hasta:'2026-12-31',estatus:'ACTIVOS_HOY',fecha_estatus:'2026-12-04',corte:'2026-12-31',dias_pactados:15,respaldo_pactado:'',
  eg_computa:false,baja_inclusiva:true,exigir_cobertura:true,fecha_destino:'2026-12-07',metodo_isr:'ART174',periodicidad:'TODOS'};
 const wo=W({id:fx.trabajador_id,obra_id:'O-OF',periodo_pago:'QUINCENAL',fecha_alta:'2025-01-01',sd:316});
 const f=P.calcularPersona(wo,x,p,{cobertura:{desde:'2026-11-01'}});
 eq([f.fila.derecho.dias_vinculo,f.fila.derecho.faltas_afectan,f.fila.derecho.dias_computables,f.fila.bruto_causado,f.fila.estado],[365,0,365,4740,'LISTA'],'administrativo: 0 faltas, 15 días completos y fila lista');
 const of=f.fila.observaciones.find(o=>o.codigo==='OFICINA_SIN_FALTAS');
 ok(of&&!of.bloquea&&/sólo afectan el salario/.test(of.texto),'la fila explica que en el centro administrativo las faltas no descuentan aguinaldo');
 ok(!f.fila.observaciones.some(o=>['SIN_COBERTURA_FALTAS','FALTA_SIN_CANTIDAD','AUSENCIA_SIN_CLASIFICAR','DISCREPANCIA_FALTAS'].includes(o.codigo)),'sin bloqueos ni avisos de faltas: ni cobertura, ni notas sin cantidad');
 eq(F.ausenciasDe(x,wo).digitales.length+F.ausenciasDe(x,wo).rangos.length+F.ausenciasDe(x,wo).historicas.length,0,'el lector de ausencias no entrega nada para un administrativo');
 const ws=W({id:fx.trabajador_id,obra_id:'O-S',fecha_alta:'2025-01-01',sd:316});
 const xs={...x,faltas_semana:[rango('2026-10-26','2026-11-01',2)],historicas:[{...x.historicas[0],total_acreditado:5}]};
 const g=P.calcularPersona(ws,xs,{...p,exigir_cobertura:false});
 ok(g.fila.derecho.faltas_afectan>5&&g.fila.derecho.dias_computables<365&&!g.fila.observaciones.some(o=>o.codigo==='OFICINA_SIN_FALTAS'),'obra con las mismas capturas: sí descuenta faltas');}

// 9) Servidor: migración privada, fuera del repositorio público.
{const ign=fs.readFileSync('.gitignore','utf8');ok(ign.includes('supabase/migrations/*_aguinaldo_incidencias_noi.sql'),'la migración de incidencias es privada');
 const mig=fs.existsSync('supabase/migrations')&&fs.readdirSync('supabase/migrations').find(x=>x.endsWith('_aguinaldo_incidencias_noi.sql'));
 if(mig){const s=fs.readFileSync('supabase/migrations/'+mig,'utf8');
  ok(/aguinaldo_incapacidades\(p_ficha uuid,p_desde date,p_hasta date,p_salud boolean\)/.test(s)&&/revoke all on function platinum_internal\.aguinaldo_incapacidades/.test(s),'lector de incapacidades interno y sin permisos públicos');
  ok(/case when p_salud then c\.ramo_certificado end/.test(s)&&/'reservado',not p_salud/.test(s),'el ramo es dato de salud: reservado sin permiso');
  ok((s.match(/not exists\(select 1 from public\.control_casos_imss_semanas cs where cs\.descuento_id=d\.id\)/g)||[]).length===2,'el descuento de un caso IMSS no se cuenta dos veces (ciclo y ejercicio)');
  ok((s.match(/'afecta_septimo',c(at)?\.afecta_septimo/g)||[]).length===2,'el calendario entrega si el tipo NOI afecta el séptimo');}}
console.log(`PASS aguinaldo con incidencias NOI: ${n} comprobaciones (séptimo proporcional 7/6 con tope por periodo y paridad con NOI al centavo, 19 tipos del catálogo, incapacidades IMSS por ramo y estado, salud reservada, descuentos, históricas, factor del motor semanal/quincenal y corrida completa).`);
