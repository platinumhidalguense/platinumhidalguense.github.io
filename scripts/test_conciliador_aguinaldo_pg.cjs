// Conciliador de aguinaldo en PostgreSQL local (PGlite): migración privada real, permisos simulados y datos ficticios.
// Recorre fotografía → NOI (cero diferencias) → pagos BBVA por parte → timbrados XML/PDF → cheques con folio → cierre.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'supabase/migrations');
const mig=fs.existsSync(dir)&&fs.readdirSync(dir).find(n=>n.endsWith('_conciliador_aguinaldo.sql'));
if(!mig){console.log('ALCANCE PÚBLICO: la prueba PostgreSQL del conciliador de aguinaldo requiere la migración privada; no se cuenta como ejecutada.');process.exit(0);}
let PGlite;try{({PGlite}=require('@electric-sql/pglite'));}catch{({PGlite}=require('../work/integracion_global_20261016/runtime/node_modules/@electric-sql/pglite'));}
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const u=i=>'60000000-0000-4000-8000-'+String(i).padStart(12,'0');
const ADMIN=u(1),ESCRIBE=u(2),CONSULTA=u(3),OBRA=u(10),OTRA=u(11),A=u(20),B=u(21),C=u(22),X=u(23);
(async()=>{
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
 create table public.control_bitacora(id uuid primary key default gen_random_uuid(),obra_id uuid,modulo text,accion text,entidad_tipo text,entidad_id uuid,detalle jsonb,actor_id uuid,actor_email text,created_at timestamptz default now());`);
 await db.query(`insert into public.usuarios_prueba values($1,'ADMIN',true,true,$4),($2,'OPERADOR',true,false,$4),($3,'CONSULTA',false,false,$4)`,[ADMIN,ESCRIBE,CONSULTA,[OBRA,OTRA]]);
 await db.query(`insert into public.obras values($1,'CENTRO FICTICIO','PLATINUM'),($2,'OTRO CENTRO','PLATINUM')`,[OBRA,OTRA]);
 for(const [id,o,no,curp] of [[A,OBRA,1,'AAAA800101HDFXXX01'],[B,OBRA,2,'BBBB800101HDFXXX02'],[C,OBRA,3,'CCCC800101HDFXXX03'],[X,OTRA,4,'XXXX800101HDFXXX04']])
  await db.query('insert into public.trabajadores(id,obra_id,no_trab,nombres,curp,rfc,nss) values($1,$2,$3,$4,$5,$6,$7)',[id,o,no,'PERSONA '+no,curp,'RFC'+no,'1111000111'+no]);
 await db.query("insert into public.cheques(obra_id,num_cheque,consecutivo) values($1,'0001234','C-77')",[OBRA]);
 const sql=fs.readFileSync(path.join(dir,mig),'utf8');await db.exec(sql);await db.exec(sql);ok(true,'migración reaplicable');
 const como=async uid=>db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:uid,email:uid.slice(-4)+'@prueba.test'})]);
 const rpc=async(uid,acc,datos)=>{await como(uid);return (await db.query('select public.control_conciliador_aguinaldo($1,$2::jsonb) r',[acc,JSON.stringify(datos)])).rows[0].r;};
 const falla=async(uid,acc,datos,re,m)=>{let e=null;try{await rpc(uid,acc,datos);}catch(x){e=x;}ok(e&&re.test(e.message),m+' → '+(e&&e.message));};
 const def=(await db.query("select prosecdef,proconfig from pg_proc where proname='control_conciliador_aguinaldo'")).rows[0];eq([def.prosecdef,def.proconfig],[true,['search_path=""']],'SECURITY DEFINER y search_path vacío');

 // 1) Fotografía (dos partes 04/12 y 11/12): A por transferencia, B por cheque.
 const parte=(k,f,b,e,g,i)=>({parte:k,fecha:f,bruto:b,exento:e,gravado:g,isr:i,neto:Math.round((b-i)*100)/100,dif:0,transferir:Math.round((b-i)*100)/100});
 const item=(tid,no,pago,ps)=>{const t=k=>Math.round(ps.reduce((s,p)=>s+p[k],0)*100)/100;return {trabajador_id:tid,numero:no,nombre:'PERSONA '+no,pago,cuenta_mask:'4321',bruto:t('bruto'),exento:t('exento'),gravado:t('gravado'),isr:t('isr'),neto:t('neto'),dif:0,transferir:t('transferir'),partes:ps};};
 const fechas=['2026-12-04','2026-12-11'];
 const snap=(items,o={})=>({version:'AG_CONCILIACION_V1',ejercicio:2026,empresa_codigo:'PLATINUM',obra_id:OBRA,componentes:'REGISTRADO',metodo_isr:'ART96',partes:2,fechas,items,...o});
 const iA=item(A,1,'TRANSFERENCIA',[parte(1,fechas[0],2178.08,1759.65,418.43,40.11),parte(2,fechas[1],2178.08,1759.65,418.43,40.1)]);
 const iB=item(B,2,'CHEQUE',[parte(1,fechas[0],1500.01,1500.01,0,0),parte(2,fechas[1],1500,1500,0,0)]);
 const crear=(s,uid=ESCRIBE)=>rpc(uid,'CREAR',{obra_id:OBRA,empresa_codigo:'PLATINUM',ejercicio:2026,snapshot:s});
 await falla(CONSULTA,'CREAR',{obra_id:OBRA,empresa_codigo:'PLATINUM',ejercicio:2026,snapshot:snap([iA])},/Sin permiso/,'consulta no crea');
 await falla(ESCRIBE,'CREAR',{obra_id:OBRA,empresa_codigo:'JIRE',ejercicio:2026,snapshot:snap([iA],{empresa_codigo:'JIRE'})},/razón social/,'JIRE y PLATINUM no se mezclan');
 await falla(ESCRIBE,'CREAR',{obra_id:OBRA,empresa_codigo:'PLATINUM',ejercicio:2026,snapshot:snap([{...iA,bruto:iA.bruto+1}])},/no cuadran/,'bruto ≠ exento + gravado');
 await falla(ESCRIBE,'CREAR',{obra_id:OBRA,empresa_codigo:'PLATINUM',ejercicio:2026,snapshot:snap([{...iA,trabajador_id:X}])},/no pertenece a este centro/,'persona de otro centro');
 await falla(ESCRIBE,'CREAR',{obra_id:OBRA,empresa_codigo:'PLATINUM',ejercicio:2026,snapshot:snap([{...iA,partes:[iA.partes[0],{...iA.partes[1],exento:iA.partes[1].exento-0.01,gravado:iA.partes[1].gravado+0.01}]}])},/no suman el total/,'las partes deben sumar el total');
 await falla(ESCRIBE,'CREAR',{obra_id:OBRA,empresa_codigo:'PLATINUM',ejercicio:2026,snapshot:snap([iA],{fechas:['2026-12-04','2027-01-08']})},/ejercicio 2026/,'fechas en el ejercicio');
 await falla(ESCRIBE,'CREAR',{obra_id:OBRA,empresa_codigo:'PLATINUM',ejercicio:2026,snapshot:snap([iA],{componentes:'DIFERENCIAL'})},/registrado/,'sólo diferencial no se concilia en NOI');
 await falla(ESCRIBE,'CREAR',{obra_id:OBRA,empresa_codigo:'PLATINUM',ejercicio:2026,snapshot:snap([iA,iA])},/repetida/,'persona repetida');
 const exp=await crear(snap([iA,iB]));eq([exp.folio,exp.snapshot_sha256.length],[1,64],'expediente folio 1 con huella');
 await falla(ESCRIBE,'CREAR',{obra_id:OBRA,empresa_codigo:'PLATINUM',ejercicio:2026,snapshot:snap([iA])},/ya están en otro expediente/,'nadie entra en dos expedientes vigentes del mismo ejercicio');
 const E=exp.id;let ab=await rpc(CONSULTA,'ABRIR',{expediente_id:E});
 eq([ab.solo_lectura,ab.resumen.personas.length,ab.resumen.noi.cero,ab.resumen.totales.transferir],[true,2,false,Math.round((iA.transferir+iB.transferir)*100)/100],'consulta abre en lectura con el resumen');
 eq((await rpc(ESCRIBE,'LISTAR',{obra_id:OBRA})).expedientes.map(x=>[x.folio,x.personas]),[[1,2]],'listado del centro');
 await falla(ESCRIBE,'PASO',{expediente_id:E,paso:2,revision:0},/NOI con cero diferencias/,'no avanza sin NOI');
 await falla(ESCRIBE,'ARCHIVO_INICIAR',{expediente_id:E,etapa:2,nombre:'banco.pdf',sha256:'a'.repeat(64)},/NOI debe tener cero/,'banco requiere NOI');

 // 2) NOI: primero con una diferencia, luego cuadrado al centavo.
 const archivo=async(etapa,nombre,sha)=>{const a=await rpc(ESCRIBE,'ARCHIVO_INICIAR',{expediente_id:E,etapa,nombre,sha256:sha,tamano:10,mime:'x'});await db.query("insert into storage.objects values('conciliacion-nomina',$1)",[a.ruta]);return rpc(ESCRIBE,'ARCHIVO_FINALIZAR',{expediente_id:E,archivo_id:a.id});};
 await falla(ESCRIBE,'ARCHIVO_INICIAR',{expediente_id:E,etapa:1,nombre:'noi.pdf',sha256:'b'.repeat(64)},/incompatible/,'NOI sólo Excel/CSV');
 {const a=await rpc(ESCRIBE,'ARCHIVO_INICIAR',{expediente_id:E,etapa:1,nombre:'noi.xlsx',sha256:'1'.repeat(64)});
  ok(a.ruta.startsWith(OBRA+'/aguinaldo/'+E+'/'),'ruta del original bajo el centro y expediente');
  await falla(ESCRIBE,'PROPUESTA',{expediente_id:E,archivo_id:a.id,revision:0,propuesta:{}},/no terminó de archivarse/,'sin original no hay lectura');}
 let n1=await archivo(1,'noi.xlsx','1'.repeat(64));eq(n1.estado,'ARCHIVADO','original archivado');
 const ex=(await rpc(ESCRIBE,'ABRIR',{expediente_id:E})).expediente;
 const filasNOI=(dA)=>({tipo:'NOI',snapshot_sha256:ex.snapshot_sha256,rows:[{trabajador_id:A,numero:1,nombre:'PERSONA 1',neto_noi:Math.round((iA.neto+dA)*100)/100},{trabajador_id:B,numero:2,nombre:'PERSONA 2',neto_noi:iB.neto},{trabajador_id:null,numero:99,nombre:'AJENO',neto_noi:0}]});
 n1=await rpc(ESCRIBE,'PROPUESTA',{expediente_id:E,archivo_id:n1.id,revision:n1.revision,propuesta:filasNOI(0.01)});
 let g=await rpc(ESCRIBE,'GUARDAR_NOI',{expediente_id:E,archivo_id:n1.id,revision:n1.revision});
 eq([g.cero,g.diferencias,g.filas.find(f=>f.trabajador_id===A).estado,g.filas.find(f=>f.numero===99).estado],[false,1,'DIFERENCIA','NOI_EN_CERO'],'un centavo de diferencia bloquea; renglón NOI en cero no cuenta');
 await falla(ESCRIBE,'PASO',{expediente_id:E,paso:2,revision:(await rpc(ESCRIBE,'ABRIR',{expediente_id:E})).expediente.revision},/cero diferencias/,'con diferencia no avanza');
 let n2=await archivo(1,'noi_corregido.xlsx','2'.repeat(64));n2=await rpc(ESCRIBE,'PROPUESTA',{expediente_id:E,archivo_id:n2.id,revision:n2.revision,propuesta:{...filasNOI(0),snapshot_sha256:'0'.repeat(64)}});
 await falla(ESCRIBE,'GUARDAR_NOI',{expediente_id:E,archivo_id:n2.id,revision:n2.revision},/otra fotografía/,'el reporte debe compararse contra la fotografía vigente');
 n2=await rpc(ESCRIBE,'PROPUESTA',{expediente_id:E,archivo_id:n2.id,revision:n2.revision,propuesta:filasNOI(0)});
 g=await rpc(ESCRIBE,'GUARDAR_NOI',{expediente_id:E,archivo_id:n2.id,revision:n2.revision});eq([g.cero,g.diferencias],[true,0],'NOI cuadrado al centavo');
 ab=await rpc(ESCRIBE,'ABRIR',{expediente_id:E});
 await falla(ESCRIBE,'PASO',{expediente_id:E,paso:2,revision:ab.expediente.revision-1},/Otro usuario/,'revisión obsoleta');
 eq((await rpc(ESCRIBE,'PASO',{expediente_id:E,paso:2,revision:ab.expediente.revision})).paso_actual,2,'avanza a pagos');

 // 3) Pagos BBVA: dos operaciones de A (una por parte), una ajena sin seleccionar.
 const rec=(o)=>({titular:'PERSONA 1',mask:'4321',estado:'EXITOSO',banco:'BBVA',asociacion:{estado:'COINCIDE'},seleccionado:true,trabajador_id:A,...o});
 let b1=await archivo(2,'bbva.pdf','3'.repeat(64));
 b1=await rpc(ESCRIBE,'PROPUESTA',{expediente_id:E,archivo_id:b1.id,revision:b1.revision,propuesta:{tipo:'GLOBAL',folio:'F1',validacion:{ok:true},records:[rec({importe:iA.partes[0].transferir,fecha:'2026-12-04'}),rec({importe:iA.partes[1].transferir,fecha:'2026-12-11'}),rec({trabajador_id:X,seleccionado:false,importe:10,fecha:'2026-12-04'})]}});
 await falla(ESCRIBE,'IMPORTAR_BANCO',{expediente_id:E,archivo_id:b1.id,revision:b1.revision},/confirma/,'exige confirmación');
 const im=await rpc(ESCRIBE,'IMPORTAR_BANCO',{expediente_id:E,archivo_id:b1.id,revision:b1.revision,confirmar:true});eq([im.importados,im.reutilizados],[2,0],'dos pagos registrados');
 await falla(ESCRIBE,'IMPORTAR_BANCO',{expediente_id:E,archivo_id:b1.id,revision:b1.revision+1,confirmar:true},/No hay operaciones seleccionadas/,'reimportar el mismo archivo no duplica: lo registrado se conserva');
 ab=await rpc(ESCRIBE,'ABRIR',{expediente_id:E});let pA=ab.resumen.personas.find(p=>p.trabajador_id===A);
 eq([pA.estado_pago,pA.pagado_partes.map(Number),ab.pagos.map(p=>p.parte).sort()],['PAGADO',[iA.partes[0].transferir,iA.partes[1].transferir],[1,2]],'cada operación asignada a su parte por fecha');
 let b2=await archivo(2,'bbva_copia.pdf','4'.repeat(64));
 b2=await rpc(ESCRIBE,'PROPUESTA',{expediente_id:E,archivo_id:b2.id,revision:b2.revision,propuesta:{tipo:'INDIVIDUAL',validacion:{ok:true},records:[rec({importe:iA.partes[0].transferir,fecha:'2026-12-04'})]}});
 await falla(ESCRIBE,'IMPORTAR_BANCO',{expediente_id:E,archivo_id:b2.id,revision:b2.revision,confirmar:true},/Posible pago duplicado/,'el mismo pago en otro comprobante exige vincular o confirmar');
 const pago1=ab.pagos.find(p=>p.parte===1);
 b2=await rpc(ESCRIBE,'PROPUESTA',{expediente_id:E,archivo_id:b2.id,revision:b2.revision,propuesta:{tipo:'INDIVIDUAL',validacion:{ok:true},records:[rec({importe:iA.partes[0].transferir,fecha:'2026-12-04',pago_existente_id:pago1.id})]}});
 eq(await rpc(ESCRIBE,'IMPORTAR_BANCO',{expediente_id:E,archivo_id:b2.id,revision:b2.revision,confirmar:true}),{archivo_id:b2.id,importados:0,reutilizados:1},'el comprobante repetido se vincula al pago existente');
 ab=await rpc(ESCRIBE,'ABRIR',{expediente_id:E});eq([ab.pagos.length,ab.resumen.personas.find(p=>p.trabajador_id===A).estado_pago],[2,'PAGADO'],'sin duplicar el pago');
 // 4) Timbrados: XML de la nómina extraordinaria por persona; PDF vinculado por UUID.
 const UA='AAAAAAAA-1111-4222-8333-444444444444',UB='BBBBBBBB-1111-4222-8333-444444444444';
 const datos=(it,uuid,o={})=>({uuid,curp:'',rfc:'',nss:'',fecha_pago:'2026-12-04',periodo_inicio:'2026-12-04',periodo_fin:'2026-12-04',tipo_nomina:'E',rfc_emisor:'EMP010101AAA',
  percepciones:it.bruto,deducciones:it.isr,isr:it.isr,neto:it.neto,aguinaldo_gravado:it.gravado,aguinaldo_exento:it.exento,...o});
 let xa=await archivo(3,'cfdi_1.xml','5'.repeat(64));
 await falla(ESCRIBE,'REGISTRAR_TIMBRADO',{expediente_id:E,archivo_id:xa.id,trabajador_id:A,datos:datos(iA,UA,{curp:'ZZZZ800101HDFXXX09'})},/no coincide con la ficha/,'identidad del CFDI ≠ ficha');
 await falla(ESCRIBE,'REGISTRAR_TIMBRADO',{expediente_id:E,archivo_id:xa.id,trabajador_id:X,datos:datos(iA,UA,{curp:'XXXX800101HDFXXX04'})},/fuera de esta fotografía/,'persona fuera de la fotografía');
 await falla(ESCRIBE,'REGISTRAR_TIMBRADO',{expediente_id:E,archivo_id:xa.id,trabajador_id:A,datos:datos(iA,UA,{curp:'AAAA800101HDFXXX01',fecha_pago:'2027-01-08'})},/ejercicio 2026/,'CFDI de otro ejercicio');
 await falla(ESCRIBE,'REGISTRAR_TIMBRADO',{expediente_id:E,archivo_id:xa.id,trabajador_id:A,datos:datos(iA,UA,{curp:'AAAA800101HDFXXX01',neto:iA.neto+1})},/check/i,'el neto del CFDI debe ser percepciones − deducciones');
 let rt=await rpc(ESCRIBE,'REGISTRAR_TIMBRADO',{expediente_id:E,archivo_id:xa.id,trabajador_id:A,datos:datos(iA,UA,{curp:'AAAA800101HDFXXX01'})});eq(rt.estado_timbrado,'COINCIDE','CFDI de A coincide con la fotografía');
 eq((await rpc(ESCRIBE,'REGISTRAR_TIMBRADO',{expediente_id:E,archivo_id:xa.id,trabajador_id:A,datos:datos(iA,UA,{curp:'AAAA800101HDFXXX01'})})).repetido,true,'mismo XML: idempotente');
 let xb=await archivo(3,'cfdi_2.xml','6'.repeat(64));
 await falla(ESCRIBE,'REGISTRAR_TIMBRADO',{expediente_id:E,archivo_id:xb.id,trabajador_id:B,datos:datos(iB,UA,{nss:'11110001112'})},/ya está registrado/,'un UUID pertenece a una sola persona');
 let pa=await archivo(3,'cfdi_1.pdf','7'.repeat(64));
 await falla(ESCRIBE,'VINCULAR_PDF',{expediente_id:E,archivo_id:pa.id,uuid:UB},/Registra primero el XML/,'PDF sin XML registrado');
 await rpc(ESCRIBE,'VINCULAR_PDF',{expediente_id:E,archivo_id:pa.id,uuid:UA});
 ab=await rpc(ESCRIBE,'ABRIR',{expediente_id:E});pA=ab.resumen.personas.find(p=>p.trabajador_id===A);
 eq([pA.timbrados,pA.timbrado_pdf,Number(pA.timbrado_neto),Number(pA.timbrado_isr)],[1,true,iA.neto,iA.isr],'A: CFDI y PDF con neto e ISR');

 // 5) Cheques: B (forma CHEQUE) es candidato sólo con su CFDI coincidente; una por parte.
 let cand=await rpc(ESCRIBE,'CANDIDATOS',{expediente_id:E});
 eq(cand.filas.map(f=>[f.numero,f.parte,f.elegible]),[[2,1,false],[2,2,false]],'sin CFDI no hay cheque');
 ok(cand.filas[0].motivo.includes('CFDI'),'motivo visible');
 await rpc(ESCRIBE,'REGISTRAR_TIMBRADO',{expediente_id:E,archivo_id:xb.id,trabajador_id:B,datos:datos(iB,UB,{nss:'11110001112'})});
 cand=await rpc(ESCRIBE,'CANDIDATOS',{expediente_id:E});eq(cand.filas.map(f=>[f.parte,f.elegible,Number(f.importe)]),[[1,true,1500.01],[2,true,1500]],'candidatos por parte con su importe');
 const sel=[{trabajador_id:B,parte:1},{trabajador_id:B,parte:2}];
 await falla(ESCRIBE,'CONFIRMAR_CHEQUES',{expediente_id:E,seleccion:sel,huella:cand.huella,confirmacion:'CONFIRMAR CHEQUES REVISADOS'},/administración o contabilidad/,'operador no confirma cheques');
 await falla(ADMIN,'CONFIRMAR_CHEQUES',{expediente_id:E,seleccion:sel,huella:'x',confirmacion:'CONFIRMAR CHEQUES REVISADOS'},/actualiza los candidatos/,'huella vigente');
 await falla(ADMIN,'CONFIRMAR_CHEQUES',{expediente_id:E,seleccion:[{trabajador_id:A,parte:1}],huella:cand.huella,confirmacion:'CONFIRMAR CHEQUES REVISADOS'},/sin respaldo o ya cubiertos/,'A ya pagado por transferencia: no es candidato');
 const cc=await rpc(ADMIN,'CONFIRMAR_CHEQUES',{expediente_id:E,seleccion:sel,huella:cand.huella,confirmacion:'CONFIRMAR CHEQUES REVISADOS'});eq(cc.creados,2,'dos cheques pendientes');
 cand=await rpc(ESCRIBE,'CANDIDATOS',{expediente_id:E});ok(cand.filas.every(f=>!f.elegible&&f.motivo==='Ya tiene cheque vigente'),'no se duplican');
 const [c1,c2]=cc.cheques;
 await falla(ESCRIBE,'EXPEDIR_CHEQUE',{cheque_id:c1.id,num_cheque:'1234',consecutivo:'C-90'},/Folio ocupado/,'folio ya usado por un cheque de nómina (canónico 0001234 = 1234)');
 const q1=await rpc(ESCRIBE,'EXPEDIR_CHEQUE',{cheque_id:c1.id,num_cheque:'5001',consecutivo:'C-91',fecha:'2026-12-04'});eq([q1.estatus,q1.num_cheque],['EXPEDIDO','5001'],'cheque expedido');
 await falla(ESCRIBE,'EXPEDIR_CHEQUE',{cheque_id:c2.id,num_cheque:'5001',consecutivo:'C-92'},/Folio ocupado/,'folio de aguinaldo no se repite');
 await falla(ESCRIBE,'EXPEDIR_CHEQUE',{cheque_id:c1.id,num_cheque:'5009',consecutivo:'C-99'},/ya está expedido/,'no se reexpide');
 await falla(ESCRIBE,'CERRAR',{expediente_id:E},/administración o contabilidad/,'operador no cierra');
 await falla(ADMIN,'CERRAR',{expediente_id:E},/sin pago completo: \[2\]/,'B sin la segunda parte pagada no cierra');
 const q2=await rpc(ESCRIBE,'EXPEDIR_CHEQUE',{cheque_id:c2.id,num_cheque:'5002',consecutivo:'C-92',fecha:'2026-12-11'});
 await falla(ESCRIBE,'CANCELAR_CHEQUE',{cheque_id:q2.id,motivo:'error de captura'},/requiere administración/,'operador no cancela un cheque expedido');
 await rpc(ADMIN,'CANCELAR_CHEQUE',{cheque_id:q2.id,motivo:'cheque dañado al imprimir'});
 ab=await rpc(ESCRIBE,'ABRIR',{expediente_id:E});let pB=ab.resumen.personas.find(p=>p.trabajador_id===B);
 eq([pB.estado_pago,pB.pagado_partes.map(Number)],['PARCIAL',[1500.01,0]],'cancelar revierte el pago del cheque (sin borrarlo)');
 eq(ab.pagos.filter(p=>p.medio==='CHEQUE').map(p=>p.estado).sort(),['EXITOSO','RECHAZADO'],'el pago cancelado queda como rechazado');
 cand=await rpc(ESCRIBE,'CANDIDATOS',{expediente_id:E});eq(cand.filas.map(f=>[f.parte,f.elegible]),[[1,false],[2,true]],'la parte 2 vuelve a ser candidata');
 const c3=(await rpc(ADMIN,'CONFIRMAR_CHEQUES',{expediente_id:E,seleccion:[{trabajador_id:B,parte:2}],huella:cand.huella,confirmacion:'CONFIRMAR CHEQUES REVISADOS'})).cheques[0];
 await falla(ESCRIBE,'EXPEDIR_CHEQUE',{cheque_id:c3.id,num_cheque:'5002',consecutivo:'C-95'},/Folio ocupado/,'el folio de un cheque cancelado sigue ocupado');
 await rpc(ESCRIBE,'EXPEDIR_CHEQUE',{cheque_id:c3.id,num_cheque:'5003',consecutivo:'C-93',fecha:'2026-12-11'});
 eq((await rpc(ESCRIBE,'ENTREGAR_CHEQUE',{cheque_id:c3.id})).estatus,'ENTREGADO','entrega registrada');

 // 6) Cierre: todos con CFDI coincidente y pago completo.
 ab=await rpc(ESCRIBE,'ABRIR',{expediente_id:E});
 eq([ab.resumen.totales.pagados,ab.resumen.totales.timbrados_coinciden,Number(ab.resumen.totales.pagado)],[2,2,Math.round((iA.transferir+iB.transferir)*100)/100],'todo pagado y timbrado');
 eq((await rpc(ADMIN,'CERRAR',{expediente_id:E})).estado,'CONCILIADO','expediente conciliado');
 await falla(ESCRIBE,'PASO',{expediente_id:E,paso:3,revision:0},/es de consulta/,'conciliado: sólo consulta');
 eq((await rpc(ESCRIBE,'ABRIR',{expediente_id:E})).solo_lectura,true,'abre en lectura');

 // 7) Cancelar: sólo sin efectos; C (otro expediente) se puede cancelar y volver a fotografiar.
 const iC=item(C,3,'TRANSFERENCIA',[parte(1,fechas[0],100,100,0,0),parte(2,fechas[1],100,100,0,0)]);
 const e2=await crear(snap([iC]));eq(e2.folio,2,'folio consecutivo');
 const cancelar=async(uid,id,motivo)=>{await como(uid);return (await db.query('select public.control_conciliador_aguinaldo_cancelar($1,$2) r',[id,motivo])).rows[0].r;};
 let err=null;try{await cancelar(ESCRIBE,e2.id,'ya no aplica');}catch(x){err=x;}ok(err&&/administración/.test(err.message),'operador no cancela');
 err=null;try{await cancelar(ADMIN,E,'intento');}catch(x){err=x;}ok(err&&/Sólo un expediente abierto/.test(err.message),'el conciliado no se cancela');
 eq((await cancelar(ADMIN,e2.id,'fotografía equivocada')).estado,'CANCELADO','cancelado sin efectos');
 eq((await crear(snap([iC]))).folio,3,'la persona puede entrar a un expediente nuevo');
 eq((await rpc(ESCRIBE,'LISTAR',{obra_id:OBRA})).expedientes.map(x=>[x.folio,x.estado]),[[3,'ABIERTO'],[1,'CONCILIADO']],'el cancelado no se lista');
 const bit=(await db.query("select accion,count(*)::int n from public.control_bitacora where modulo='CONCILIADOR_AGUINALDO' group by 1 order by 1")).rows.map(r=>r.accion);
 eq(bit,['CANCELAR','CANCELAR_CHEQUE','CERRAR','CREAR_CHEQUES','CREAR_FOTOGRAFIA','EXPEDIR_CHEQUE','GUARDAR_NOI','IMPORTAR_BANCO'],'bitácora de cada acción con efecto');
 eq((await db.query('select count(*)::int n from public.control_aguinaldo_pagos')).rows[0].n,5,'ningún pago se borró: 2 transferencias, 2 cheques vigentes y 1 cancelado conservado como rechazado');
 console.log(`PASS conciliador de aguinaldo (PostgreSQL): ${n} comprobaciones; fotografía validada, NOI al centavo, pagos por parte sin duplicar, CFDI por identidad y UUID, cheques con folio físico, cierre y cancelación sin efectos.`);
})().catch(e=>{console.error(e);process.exit(1);});
