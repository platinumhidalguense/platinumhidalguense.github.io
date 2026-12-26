// Conciliador de aguinaldo: flujo completo desde la interfaz. Código real de la plataforma (corrida 72/74, lector NOI 35,
// lector bancario 58, lector CFDI 44, conciliador 88) con DOM sintético. Con la migración privada presente, el servidor es
// la migración real en PostgreSQL local (PGlite); sin ella sólo corren las pruebas de los lectores. Datos ficticios.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),XLSX=require('xlsx-js-style'),{parseHTML}=require('linkedom');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'supabase/migrations');
const mig=fs.existsSync(dir)&&fs.readdirSync(dir).find(n=>n.endsWith('_conciliador_aguinaldo.sql'));
const mig2=fs.existsSync(dir)&&fs.readdirSync(dir).find(n=>n.endsWith('_conciliador_aguinaldo_reemplazo.sql'));
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;},eq=(a,b,m)=>{const j=x=>x===undefined?x:JSON.parse(JSON.stringify(x));assert.deepStrictEqual(j(a),j(b),m);n++;};
const tick=async(k=10)=>{for(let i=0;i<k;i++)await new Promise(r=>setTimeout(r,8));};
const {window,document}=parseHTML('<html><body><div id="modals"></div></body></html>');
const u=i=>'70000000-0000-4000-8000-'+String(i).padStart(12,'0');
const OBRA={id:u(10),nombre:'CENTRO FICTICIO',empresa_codigo:'PLATINUM',fecha_inicio:'2026-03-30',activa:true},OTRA={id:u(11),nombre:'OTRO CENTRO',empresa_codigo:'PLATINUM'};
const W=(id,no,o)=>({id,obra_id:OBRA.id,no_trab:no,estatus:'ACTIVO',periodo_pago:'SEMANAL',eliminado:false,...o});
const A=W(u(20),1,{nombres:'JUAN CARLOS',primer_apellido:'PEREZ',curp:'PEJC800101HDFRRN01',rfc:'PEJC800101AB1',nss:'11110000111',cuenta:'0123457890',banco:'BBVA',forma_pago:'TRANSFERENCIA'});
const B=W(u(21),2,{nombres:'ANA',primer_apellido:'LOPEZ',curp:'LOAA800101MDFPNN02',rfc:'LOAA800101AB2',nss:'11110000222',cuenta:'5555555555',banco:'BBVA',forma_pago:'CHEQUE'});
// ---------- Código real ----------
const code=[],mods=JSON.parse(fs.readFileSync('frontend/modulos.json','utf8')).modules;
for(const p of mods){const s=fs.readFileSync(p,'utf8');for(const node of acorn.parse(s,{ecmaVersion:'latest'}).body)if(node.type==='FunctionDeclaration'||node.type==='VariableDeclaration'&&node.declarations.every(x=>x.init&&['ISR_M','F_SEM','PERIODOS','ISR_TABLA','MOTOR_NOMINA_VERSION','SEMANA1'].includes(x.id.name)))code.push(s.slice(node.start,node.end));}
const toasts=[],llamadas=[];let uid=u(2),respuestas=[];
const box={window:null,document,console,Date,Math,JSON,Number,String,Array,Object,Set,Map,Promise,Error,RegExp,Symbol,Intl,setImmediate,TextDecoder,TextEncoder,Uint8Array,DOMParser:window.DOMParser,XLSX,
 crypto:require('node:crypto').webcrypto,OBRA,OBRAS:[OBRA,OTRA],WORKERS:[A,B],USER:{id:u(2),email:'operador@prueba.test'},EMPRESA_ACTIVA:'PLATINUM',EMPRESAS:{PLATINUM:{nombre:'PLATINUM'}},
 CFGEMP:{fiscal:{anio:2026,sm:315.04,uma:117.31,umi:100.81}},confirm:()=>true,prompt:()=>respuestas.shift()??null,scrollTo:()=>{}};
box.window=box;box.globalThis=box;vm.createContext(box);
vm.runInContext(`const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fullName=w=>[w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' ').trim();
const money=v=>v==null||v===''?'':Number(v).toLocaleString('es-MX',{minimumFractionDigits:2,maximumFractionDigits:2});
const fmtD=v=>{if(!v)return'';const[y,m,d]=String(v).slice(0,10).split('-');return d+'/'+m+'/'+y;};
const today=()=>'2026-12-03';
`+code.join('\n'),box);
for(const m of ['58-conciliador-core','44-respaldo-recibos','72-aguinaldo-nucleo','74-aguinaldo-corrida','88-conciliador-aguinaldo'])vm.runInContext(fs.readFileSync('frontend/modulos/'+m+'.js','utf8'),box);
Object.assign(box,{toast:(s,t)=>toasts.push({s,t}),puedeEditarTrabajador:()=>true,razonSocialEmpresa:()=>'RAZÓN FICTICIA',pdfBytesToText:async b=>new TextDecoder().decode(b)});
const CA=box.PLATINUM_CONCILIADOR_AGUINALDO,P=CA._pruebas,AG=box.PLATINUM_AGUINALDO,UI=box.PLATINUM_AGUINALDO_UI._pruebas,$=id=>document.getElementById(id);
const click=el=>{assert(el,'elemento inexistente');el.dispatchEvent(new window.Event('click',{bubbles:true}));};
const archivo=(nombre,contenido,type='')=>{const bytes=typeof contenido==='string'?new TextEncoder().encode(contenido):new Uint8Array(contenido);return {name:nombre,size:bytes.length,type,arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)};};
const subirA=async(id,files)=>{const el=$(id);assert(el,'falta '+id);Object.defineProperty(el,'files',{value:files,configurable:true});el.dispatchEvent(new window.Event('change',{bubbles:true}));await tick(40);};
// ---------- Proyección real de la corrida (dos partes) ----------
const entrada={ejercicio:2026,salario_base:500,dias_pactados:15,corte:'2026-12-31',hoy:'2026-12-03',tramos:[{desde:'2026-01-01',hasta:null}],ausencias:{digitales:[],rangos:[],historicas:[]},
 fiscal_anual:{exento_usado:0,pendientes:[]},fecha_pago:'2026-12-11',metodo_isr:'ART174',ingreso_mensual_ordinario:15200,tarifa_mensual:[[0.01,1e12,0,10]]};
const fila=(w,sb)=>{const f=AG.calcularComponentes({...entrada,salario_base:sb},null,'REGISTRADO',[]);return {w,fila:f,x:{},dest:{fecha_pago:'2026-12-11'},puede_aplicar:f.estado==='LISTA'};};
const pr=UI.armarProyeccion([fila(A,500),fila(B,333.33)],{p:{ejercicio:2026,centro:OBRA.id,metodo_isr:'ART174',componentes:'REGISTRADO'},empresa:'PLATINUM',pago:{partes:2,fecha1:'2026-12-04',fecha2:'2026-12-11'}});
const tA=pr.filas.find(x=>x.w.id===A.id),tB=pr.filas.find(x=>x.w.id===B.id);
// ---------- Documentos ficticios ----------
const noiLibro=(ajusteA=0)=>{const wb=XLSX.utils.book_new(),rows=[['REPORTE DE NÓMINA EXTRAORDINARIA · AGUINALDO'],[],['NO. EMPLEADO','NOMBRE','RFC','CURP','PERCEPCIONES','ISR','NETO'],
 [1,'PEREZ JUAN CARLOS',A.rfc,A.curp,tA.total.bruto,tA.total.isr,Math.round((tA.total.neto+ajusteA)*100)/100],[2,'LOPEZ ANA',B.rfc,B.curp,tB.total.bruto,tB.total.isr,tB.total.neto]];
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),'NOMINA');return XLSX.write(wb,{type:'array',bookType:'xlsx'});};
const imp=v=>Number(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const banco=`Resumen general Número de registros: 2 Importe total: ${imp(tA.total.transferir)} 04/12/2026 *7890 PEREZ JUAN CARLOS EXITOSO ${imp(tA.partes[0].transferir)} MXP 11/12/2026 *7890 PEREZ JUAN CARLOS EXITOSO ${imp(tA.partes[1].transferir)} MXP`;
const UA='A1A1A1A1-1111-4222-8333-444444444444',UB='B2B2B2B2-1111-4222-8333-444444444444';
const cfdi=(w,t,uuid,o={})=>{const f=v=>Number(v).toFixed(2);return `<?xml version="1.0" encoding="UTF-8"?><cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" xmlns:nomina12="http://www.sat.gob.mx/nomina12" xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital" Version="4.0" Serie="AG" Folio="${w.no_trab}" Total="${f(t.neto)}" TipoDeComprobante="N">
<cfdi:Emisor Rfc="EMP010101AAA"/><cfdi:Receptor Rfc="${w.rfc}"/><cfdi:Complemento><nomina12:Nomina TipoNomina="E" FechaPago="${o.fecha||'2026-12-04'}" FechaInicialPago="2026-12-04" FechaFinalPago="2026-12-04" TotalPercepciones="${f(t.bruto)}" TotalDeducciones="${f(t.isr)}">
<nomina12:Receptor Curp="${w.curp}" NumSeguridadSocial="${w.nss}" NumEmpleado="${w.no_trab}"/><nomina12:Percepciones><nomina12:Percepcion TipoPercepcion="002" Concepto="AGUINALDO" ImporteGravado="${f(t.gravado)}" ImporteExento="${f(t.exento)}"/>${o.extra||''}</nomina12:Percepciones>
<nomina12:Deducciones TotalImpuestosRetenidos="${f(t.isr)}"><nomina12:Deduccion TipoDeduccion="002" Concepto="ISR" Importe="${f(t.isr)}"/></nomina12:Deducciones></nomina12:Nomina>
<tfd:TimbreFiscalDigital UUID="${uuid}" SelloSAT="${'S'.repeat(60)}"/></cfdi:Complemento></cfdi:Comprobante>`;};

(async()=>{
 // ---------- 1) Lectores (siempre) ----------
 const fotos=P.fotografias(pr);
 eq(fotos.map(f=>[f.obra_id,f.snapshot.items.length,f.snapshot.partes,f.snapshot.fechas]),[[OBRA.id,2,2,['2026-12-04','2026-12-11']]],'una fotografía por centro con sus partes y fechas');
 {const i=fotos[0].snapshot.items.find(x=>x.trabajador_id===A.id);eq([i.bruto,i.exento,i.gravado,i.isr,i.neto,i.transferir,i.pago,i.cuenta_mask],[tA.total.bruto,tA.total.exento,tA.total.gravado,tA.total.isr,tA.total.neto,tA.total.transferir,'TRANSFERENCIA','7890'],'mismos importes que la proyección');
  eq(i.partes.map(p=>p.transferir),tA.partes.map(p=>p.transferir),'partes idénticas a las del Excel');}
 assert.throws(()=>P.fotografias({...pr,p:{...pr.p,componentes:'DIFERENCIAL'}}),/aguinaldo registrado/);n++;
 {const wb=XLSX.read(noiLibro(0.01),{type:'array'}),hojas=wb.SheetNames.map(nombre=>({nombre,matriz:XLSX.utils.sheet_to_json(wb.Sheets[nombre],{header:1,defval:'',raw:true,blankrows:true})}));
  const l=P.leerNOI(hojas,fotos[0].snapshot.items,[A,B],OBRA.id);eq([l.rows.map(r=>r.trabajador_id),l.diferencias,l.comparacion[0].estado,l.comparacion[0].diferencia],[[A.id,B.id],1,'DIFERENCIA',-0.01],'NOI: identidad por RFC/CURP y diferencia al centavo');}
 {const l=P.leerBanco(banco,fotos[0].snapshot.items,[A,B],fotos[0].snapshot.fechas);
  eq([l.validacion.ok,l.records.map(r=>[r.trabajador_id,r.parte,r.seleccionado,r.asociacion.estado])],[true,[[A.id,1,true,'COINCIDE'],[A.id,2,true,'COINCIDE']]],'banco: asociación por nombre y cuenta y parte por fecha');}
 {const c=P.leerCFDI(cfdi(A,tA.total,UA),fotos[0].snapshot.items,[A,B]);eq([c.trabajador_id,c.datos.uuid,c.datos.tipo_nomina,c.datos.isr,c.datos.neto,c.datos.aguinaldo_gravado+c.datos.aguinaldo_exento],[A.id,UA,'E',tA.total.isr,tA.total.neto,tA.total.bruto],'CFDI: identidad, UUID, tipo E, ISR, neto y aguinaldo');
  assert.throws(()=>P.leerCFDI(cfdi(A,{...tA.total,bruto:tA.total.bruto+100,neto:tA.total.neto+100},UA,{extra:'<nomina12:Percepcion TipoPercepcion="001" Concepto="SUELDO" ImporteGravado="100.00" ImporteExento="0.00"/>'}),fotos[0].snapshot.items,[A,B]),/distintas al aguinaldo/);n++;
  assert.throws(()=>P.leerCFDI(cfdi({...A,curp:'XXXX800101HDFRRN09',rfc:'XXXX800101AB9',nss:'99999999999'},tA.total,UA),fotos[0].snapshot.items,[A,B]),/no corresponde a nadie/);n++;}
 eq(P.uuidDePDF('Folio fiscal: '+UA.toLowerCase()+' Sello'),UA,'UUID del PDF');
 if(!mig){console.log(`PASS conciliador de aguinaldo (lectores): ${n} comprobaciones. ALCANCE PÚBLICO: el flujo con servidor requiere la migración privada.`);return;}

 // ---------- 2) Servidor real (PGlite) ----------
 let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require('../work/integracion_global_20261016/runtime/node_modules/@electric-sql/pglite'));}
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create schema auth;create schema storage;create schema platinum_internal;
 create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
 create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$;
 create table storage.objects(bucket_id text,name text);
 create table public.usuarios_prueba(uid uuid primary key,rol text,escribe boolean,admin boolean,obras uuid[]);
 create function public.app_registrado() returns boolean language sql stable as $$select exists(select 1 from public.usuarios_prueba where uid=auth.uid())$$;
 create function public.app_puede_escribir() returns boolean language sql stable as $$select coalesce((select escribe from public.usuarios_prueba where uid=auth.uid()),false)$$;
 create function public.app_ve_obra(o uuid) returns boolean language sql stable as $$select coalesce((select o=any(obras) from public.usuarios_prueba where uid=auth.uid()),false)$$;
 create function public.control_es_admin_cierre() returns boolean language sql stable as $$select coalesce((select admin from public.usuarios_prueba where uid=auth.uid()),false)$$;
 create function public.app_rol() returns text language sql stable as $$select rol from public.usuarios_prueba where uid=auth.uid()$$;
 create function platinum_internal.autorizar(p_obra uuid,p_escritura boolean default false) returns void language plpgsql stable as $$begin
  if auth.uid() is null or not public.app_ve_obra(p_obra) or (p_escritura and not public.app_puede_escribir()) then raise exception 'Sin permiso para esta operación y centro de trabajo';end if;end$$;
 create function platinum_internal.folio_canonico(t text) returns text language sql immutable as $$select nullif(ltrim(regexp_replace(upper(coalesce(t,'')),'[^A-Z0-9]','','g'),'0'),'')$$;
 create table public.obras(id uuid primary key,nombre text,empresa_codigo text);
 create table public.trabajadores(id uuid primary key,obra_id uuid,no_trab integer,nombres text,curp text,rfc text,nss text,eliminado boolean default false);
 create table public.cheques(id uuid primary key default gen_random_uuid(),obra_id uuid,num_cheque text,consecutivo text,eliminado boolean default false);
 create table public.control_bitacora(id uuid primary key default gen_random_uuid(),obra_id uuid,modulo text,accion text,entidad_tipo text,entidad_id uuid,detalle jsonb,actor_id uuid,actor_email text,created_at timestamptz default now());
 create function public.control_inmutable() returns trigger language plpgsql as $$begin raise exception 'La bitácora de control es inmutable';end$$;
 create trigger bitacora_inmutable before update or delete on public.control_bitacora for each row execute function public.control_inmutable();`);
 await db.query(`insert into public.usuarios_prueba values($1,'ADMIN',true,true,$3),($2,'OPERADOR',true,false,$3)`,[u(1),u(2),[OBRA.id,OTRA.id]]);
 await db.query(`insert into public.obras values($1,$2,'PLATINUM'),($3,$4,'PLATINUM')`,[OBRA.id,OBRA.nombre,OTRA.id,OTRA.nombre]);
 for(const w of [A,B])await db.query('insert into public.trabajadores(id,obra_id,no_trab,nombres,curp,rfc,nss) values($1,$2,$3,$4,$5,$6,$7)',[w.id,w.obra_id,w.no_trab,w.nombres,w.curp,w.rfc,w.nss]);
 await db.query("insert into public.cheques(obra_id,num_cheque,consecutivo) values($1,'7001','N-1')",[OBRA.id]);
 await db.exec(fs.readFileSync(path.join(dir,mig),'utf8'));if(mig2)await db.exec(fs.readFileSync(path.join(dir,mig2),'utf8'));
 const finq={llamadas:[],respuestas:[]};
 box.sb={rpc:async(fn,args)=>{if(fn==='control_finiquitos_aguinaldo_pagado'){finq.llamadas.push({accion:args.p_accion,datos:args.p_datos});return {data:finq.respuestas.shift(),error:null};}
  llamadas.push(fn==='control_conciliador_aguinaldo'?args.p_accion:fn);await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:uid,email:'x@prueba.test'})]);
   try{const r=fn==='control_conciliador_aguinaldo'?await db.query('select public.control_conciliador_aguinaldo($1,$2::jsonb) r',[args.p_accion,JSON.stringify(args.p_datos)])
    :fn==='control_conciliador_aguinaldo_cancelar'?await db.query('select public.control_conciliador_aguinaldo_cancelar($1,$2) r',[args.p_expediente,args.p_motivo])
    :await db.query(`select public.${fn}($1::jsonb) r`,[JSON.stringify(args.p_datos)]);return {data:r.rows[0].r,error:null};}catch(e){return {data:null,error:{message:e.message}};}},
  storage:{from:b=>({upload:async ruta=>{await db.query('insert into storage.objects values($1,$2)',[b,ruta]);return {error:null};}})}};
 const panel=()=>$('cag-panel')?.textContent||'',msg=()=>$('cag-msg')?.textContent||'';

 // Desde la corrida: enviar a conciliación crea el expediente y lo abre en el paso 1.
 const creados=await CA.enviar(pr);await tick();
 eq(creados.map(c=>[c.centro,c.folio]),[['CENTRO FICTICIO',1]],'expediente creado desde la proyección');
 let S=P.estado();ok(S&&S.vista===1&&panel().includes('Sin NOI guardado'),'abre el paso 1 sin NOI');
 ok([...document.querySelectorAll('[data-cag="vista"][data-paso="3"],[data-cag="vista"][data-paso="4"]')].every(b=>b.disabled)&&!document.querySelector('.cg-paso[data-paso="2"]').disabled,'pasos 3-4 bloqueados hasta NOI; el 2 sólo registra pagos ya realizados');
 {const antes=llamadas.length;click(document.querySelector('.cg-paso[data-paso="2"]'));await tick(20);
  ok(P.estado().vista===2&&panel().includes('NOI aún no está en cero')&&!llamadas.slice(antes).includes('PASO'),'paso 2 con NOI pendiente: consulta y registro de pagos realizados sin mover el expediente');
  click(document.querySelector('.cg-paso[data-paso="1"]'));await tick(20);ok(P.estado().vista===1,'regresa al paso 1');}
 // NOI con un centavo de diferencia → guardado con diferencia; corregido → cero.
 await subirA('cag-noi',[archivo('noi_aguinaldo.xlsx',noiLibro(0.01))]);
 ok(panel().includes('1 diferencia')&&msg().includes('Pendiente de guardar'),'lectura NOI comparada antes de guardar');
 click(document.querySelector('[data-cag="guardar-noi"]'));await tick(40);
 ok(panel().includes('NOI guardado con 1 diferencia'),'guardado con diferencia: no avanza');
 // Volver a conciliar: la corrida se envía de nuevo con la fotografía 1 abierta (sin pagos, timbrados ni cheques).
 if(mig2){
  const folio1=P.estado().id;
  let err=null;try{await CA.enviar(pr);}catch(e){err=e;}
  ok(err&&/Sólo administración o contabilidad pueden reemplazarla/.test(err.message)&&err.message.includes('folio 1 (abierto)'),'operador: explica el expediente abierto y quién puede reemplazarlo → '+(err&&err.message));
  ok(!llamadas.slice(-3).includes('CREAR'),'operador: no intenta crear');
  uid=u(1);respuestas=['Corrida de aguinaldo recalculada'];
  const re=await CA.enviar(pr);await tick();
  eq(re.map(c=>[c.centro,c.folio,c.reemplazados.map(x=>x.folio)]),[['CENTRO FICTICIO',2,[1]]],'contabilidad/administración: folio 2 reemplaza al folio 1');
  ok(toasts.at(-1).s.includes('Reemplazan a CENTRO FICTICIO folio 1'),'aviso del reemplazo');
  const f1=(await db.query('select estado,motivo_cancelacion from public.control_aguinaldo_expedientes where id=$1',[folio1])).rows[0];
  eq([f1.estado,f1.motivo_cancelacion],['CANCELADO','Reemplazado por una nueva fotografía: Corrida de aguinaldo recalculada'],'folio 1 cancelado con su motivo, sin borrarse');
  S=P.estado();ok(S.id!==folio1&&S.d.expediente.folio===2&&S.vista===1&&panel().includes('Sin NOI guardado'),'abre el folio 2 en el paso 1');
  uid=u(2);
 }
 await subirA('cag-noi',[archivo('noi_corregido.xlsx',noiLibro(0))]);click(document.querySelector('[data-cag="guardar-noi"]'));await tick(40);
 ok(panel().includes('cero diferencias')&&!document.querySelector('[data-cag="vista"][data-paso="2"]').disabled,'NOI cuadrado al centavo habilita los pasos');
 // Pagos BBVA (A en dos partes).
 click(document.querySelector('[data-cag="vista"][data-paso="2"]'));await tick(30);S=P.estado();eq(S.vista,2,'paso 2');
 // Finiquitos de bajas con aguinaldo pagado en esta nómina (la función de servidor vive en otra migración privada: aquí se simula su respuesta).
 {const fila={trabajador_id:A.id,numero:1,nombre:'PEREZ JUAN CARLOS',fecha_baja:'2026-12-07',pagado_extraordinaria:238.03,aguinaldo_antes:104.14,aguinaldo_despues:0,excedente_no_descontado:133.89,monto_actual:221.32,monto_nuevo:117.18,estado:'ACTUALIZAR'};
  finq.respuestas=[{trabajadores:[A.id,B.id],puede_confirmar:true},{filas:[{...fila,huella:'h1'},{...fila,huella:'h2',trabajador_id:B.id,numero:2,nombre:'LOPEZ ANA',estado:'BLOQUEADO',motivo:'El cheque del finiquito ya fue expedido o entregado: usa cancelación y reposición'}],huella:'g1',puede_confirmar:true,por_actualizar:1},
   {actualizados:1,trabajadores:[A.id]}];
  click(document.querySelector('[data-cag="finiquitos-revisar"]'));await tick(20);
  ok(panel().includes('117.18')&&panel().includes('133.89')&&panel().includes('Por actualizar')&&panel().includes('usa cancelación y reposición'),'finiquitos: antes/después, pagado de más sin descontar y bloqueo explicado');
  ok(document.querySelector('[data-cag="finiquitos-actualizar"]').textContent.includes('Actualizar 1 finiquito'),'botón con el número por actualizar');
  click(document.querySelector('[data-cag="finiquitos-actualizar"]'));await tick(30);
  eq(finq.llamadas.map(c=>c.accion),['CANDIDATOS','PREVISUALIZAR','CONFIRMAR'],'lista → revisión por tandas → confirmar, sin volver a recalcular todo');
  eq(finq.llamadas[2].datos,{obra_id:OBRA.id,ejercicio:2026,trabajadores:[A.id],huellas:{[A.id]:'h1'}},'confirma sólo los finiquitos por actualizar, con la huella revisada de cada persona');
  ok(panel().includes('Al corriente')&&!document.querySelector('[data-cag="finiquitos-actualizar"]')&&toasts.at(-1).s.includes('1 finiquito(s) actualizados'),'tras actualizar: al corriente y sin botón');
  finq.respuestas=[{trabajadores:[A.id],puede_confirmar:false},{filas:[{...fila,huella:'h3'}],huella:'g3',puede_confirmar:false,por_actualizar:1}];click(document.querySelector('[data-cag="finiquitos-revisar"]'));await tick(20);
  ok(!document.querySelector('[data-cag="finiquitos-actualizar"]')&&panel().includes('administración o la contadora autorizada'),'sin permiso: se ve la propuesta pero no se actualiza');}
 await subirA('cag-banco',[archivo('bbva_aguinaldo.pdf',banco,'application/pdf')]);
 ok(panel().includes('2 operación(es)')&&document.querySelectorAll('[data-cag-rec]:checked').length===2,'operaciones asociadas y seleccionadas');
 click(document.querySelector('[data-cag="importar-banco"]'));await tick(40);
 ok(toasts.at(-1).s.includes('2 pago(s) registrados'),'pagos registrados');
 S=P.estado();eq(S.d.resumen.personas.map(p=>[p.numero,p.estado_pago]),[[1,'PAGADO'],[2,'PENDIENTE']],'A pagado en sus dos partes; B pendiente (cheque)');
 // Timbrados: XML de A y B + PDF de A; un XML ajeno se rechaza con su motivo.
 click(document.querySelector('[data-cag="vista"][data-paso="3"]'));await tick(30);
 await subirA('cag-cfdi',[archivo('a.xml',cfdi(A,tA.total,UA)),archivo('b.xml',cfdi(B,tB.total,UB)),archivo('a.pdf','Recibo de nómina Folio fiscal '+UA,'application/pdf'),
  archivo('otro.xml',cfdi({...A,curp:'ZZZZ800101HDFRRN09',rfc:'ZZZZ800101AB9',nss:'99999999999'},tA.total,'C3C3C3C3-1111-4222-8333-444444444444'))]);
 S=P.estado();eq(S.d.resumen.personas.map(p=>[p.numero,p.estado_timbrado,p.timbrado_pdf]),[[1,'COINCIDE',true],[2,'COINCIDE',false]],'CFDI coinciden; PDF de A vinculado');
 ok(S.mensajes.some(m=>!m.ok&&m.texto.includes('otro.xml')&&m.texto.includes('no corresponde a nadie')),'el XML ajeno se informa sin registrarse');
 // Cheques: B por parte; operador no confirma, administración sí; expedir, folio repetido, entregar y cerrar.
 click(document.querySelector('[data-cag="vista"][data-paso="4"]'));await tick(30);S=P.estado();
 eq(S.candidatos.filas.map(f=>[f.numero,f.parte,f.elegible]),[[2,1,true],[2,2,true]],'candidatos de B por parte');
 ok(!document.querySelector('[data-cag="confirmar-cheques"]'),'operador: sin botón de confirmación');
 uid=u(1);S.d.permisos.aprobar=true;click(document.querySelector('[data-cag="candidatos"]'));await tick(30);
 for(const i of [0,1]){const c=document.querySelector(`[data-cag-cand="${i}"]`);c.checked=true;c.dispatchEvent(new window.Event('change',{bubbles:true}));await tick(3);}
 click(document.querySelector('[data-cag="confirmar-cheques"]'));await tick(40);
 ok(toasts.at(-1).s.includes('2 cheque(s) pendientes'),'cheques creados');
 respuestas=['7001','N-9'];click(document.querySelector('[data-cag="expedir"]'));await tick(30);
 ok(toasts.at(-1).t==='err'&&toasts.at(-1).s.includes('Folio ocupado'),'folio de nómina ocupado: se rechaza');
 // Antes de registrar el pago se ve de quién es el cheque; decir que no, no registra nada.
 {const si=box.confirm,pide=box.prompt,vistos=[];box.prompt=m=>{vistos.push(m);return pide(m);};box.confirm=m=>{vistos.push(m);return false;};const antes=toasts.length;
  respuestas=['8001','A-1'];click(document.querySelector('[data-cag="expedir"]'));await tick(30);
  ok(vistos.length===3&&vistos.every(v=>/#2 .+ · \$[\d,.]+/.test(v))&&/8001 \/ A-1/.test(vistos[2])&&toasts.length===antes,'dice persona, importe y folio, y se puede cancelar');box.confirm=si;box.prompt=pide;}
 respuestas=['8001','A-1'];click(document.querySelector('[data-cag="expedir"]'));await tick(30);
 respuestas=['8002','A-2'];click(document.querySelector('[data-cag="expedir"]'));await tick(30);
 click(document.querySelector('[data-cag="entregar"]'));await tick(30);
 S=P.estado();eq(S.d.resumen.personas.map(p=>p.estado_pago),['PAGADO','PAGADO'],'B pagado con dos cheques');
 ok(!document.querySelector('[data-cag="cerrar"]').disabled,'cierre habilitado');
 click(document.querySelector('[data-cag="cerrar"]'));await tick(30);
 S=P.estado();eq([S.d.expediente.estado,S.d.solo_lectura],['CONCILIADO',true],'expediente conciliado y de consulta');
 ok(!$('cag-noi')&&!document.querySelector('[data-cag="expedir"]'),'consulta: sin cargas ni acciones');
 eq((await db.query('select count(*)::int n from public.control_aguinaldo_pagos where estado=$1',['EXITOSO'])).rows[0].n,4,'4 pagos: 2 transferencias + 2 cheques');
 ok(!llamadas.some(a=>/APLICAR/.test(a)),'no se aplica nada a la nómina ordinaria');
 // Listado y reapertura del expediente desde el menú.
 const fol=mig2?2:1;
 await CA.abrir();await tick(20);ok($('cag-sel')&&$('cag-sel').textContent.includes('folio '+fol+' · CONCILIADO'),'el listado muestra el expediente conciliado');
 if(mig2){
  ok(!$('cag-sel').textContent.includes('folio 1 ·'),'el folio reemplazado (cancelado) no aparece en el listado');
  // Enviar de nuevo con el expediente conciliado: no se crea otro (evita pagar dos veces) y se ofrece abrirlo.
  const antes=(await db.query('select count(*)::int n from public.control_aguinaldo_expedientes')).rows[0].n;
  uid=u(1);const otra=await CA.enviar(pr);await tick(20);uid=u(2);
  eq([otra,(await db.query('select count(*)::int n from public.control_aguinaldo_expedientes')).rows[0].n],[[],antes],'conciliado: no se crea otra fotografía');
  ok(P.estado().d.expediente.folio===2&&P.estado().d.expediente.estado==='CONCILIADO','ofrece y abre el expediente conciliado');
 }
 console.log(`PASS conciliador de aguinaldo (interfaz + servidor real): ${n} comprobaciones; corrida → fotografía, ${mig2?'reenvío que reemplaza la fotografía abierta, ':''}NOI al centavo, BBVA por parte, CFDI XML/PDF por identidad, cheques con folio físico y cierre.`);
})().catch(e=>{console.error(e);process.exit(1);});
