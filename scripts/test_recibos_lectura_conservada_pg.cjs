// Flujo documental 08/12/2026 (servidor): una lectura fallida (p. ej. tiempo de espera del servidor informado por el
// cliente) no reemplaza la lectura válida guardada de un original. PostgreSQL WASM local con datos ficticios; requiere la
// migración privada 20261208100000 y la copia privada de control_recibo_libre (si faltan: ALCANCE PÚBLICO y sale con 0).
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const raiz=path.resolve(__dirname,'..');
const mig=path.join(raiz,'supabase/migrations/20261208100000_recibos_lectura_conservada.sql');
const soporte=require('./soporte_expediente_pg.cjs');
if(!fs.existsSync(mig)||!fs.existsSync(path.join(raiz,'work/fixtures_privadas/control_recibo_libre_20261204.sql'))){
 console.log('ALCANCE PÚBLICO lectura conservada: requiere la migración privada 20261208100000 y la copia privada de control_recibo_libre.');process.exit(0);}
let n=0;const ok=(c,m)=>{assert(c,m);n++;};
const U='10000000-0000-4000-8000-000000000001',O='20000000-0000-4000-8000-000000000001',W='30000000-0000-4000-8000-000000000001';
(async()=>{
 const {db}=await soporte.crearBase();
 const md5=async()=>(await db.query("select md5(replace(pg_get_functiondef('platinum_internal.control_recibo_libre(text,jsonb)'::regprocedure),chr(13),'')) h")).rows[0].h;
 ok(await md5()==='807c9c674f43c756d7f38d0ff520fe11','La copia local coincide con la definición de producción revisada');
 const avisos=[];await db.exec(fs.readFileSync(mig,'utf8'),{onNotice:x=>avisos.push(x.message)});const h1=await md5();
 await db.exec(fs.readFileSync(mig,'utf8'),{onNotice:x=>avisos.push(x.message)});
 ok(h1!=='807c9c674f43c756d7f38d0ff520fe11'&&await md5()===h1&&avisos.some(a=>/ya aplicada/.test(a)),'Migración aplicada una vez e idempotente');
 const r=(await db.query("select md5,md5_nuevo from platinum_internal.migracion_respaldo_funciones where migracion='20261208100000_recibos_lectura_conservada'")).rows;
 ok(r.length===1&&r[0].md5==='807c9c674f43c756d7f38d0ff520fe11'&&r[0].md5_nuevo===h1,'Respaldo de la definición previa con md5 antes/después');
 await db.query(`insert into public.obras values($1,'CENTRO O','PLATINUM')`,[O]);
 await db.query(`insert into public.app_usuarios(user_id,activo,full_access,puede_escribir,empresas_permitidas,obras_permitidas) values($1,true,true,true,'{PLATINUM}','{}')`,[U]);
 await db.query(`insert into public.trabajadores(id,obra_id,nombres,rfc,curp,no_trab) values($1,$2,'PERSONA FICTICIA','XAXX010101AB1','XAXX010101HHGXXX01',7)`,[W,O]);
 const ctx={semana:'36',desde:'2026-11-30',hasta:'2026-12-06',periodicidad:'SEMANAL',empresa_codigo:'PLATINUM'};
 const lectura={desde:'2026-11-30',hasta:'2026-12-06',rfc:'XAXX010101AB1',neto:'2400.26',uuid:'AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE',concepto:'NOMINA',formato:'XML'};
 const ins=async(ruta,datos,trab)=>{const id=(await db.query(`insert into platinum_internal.archivo_recibo_periodo(obra_id,trabajador_id,actor_id,ruta,huella,formato,datos,contexto,estado)
   values($1,$2,$3,$4,$5,'XML',$6,$7,'CONFLICTO') returning id`,[O,trab,U,ruta,'h-'+ruta,datos,ctx])).rows[0].id;
  await db.query(`insert into storage.objects values('expedientes',$1,'{"size":"10"}')`,[ruta]);return id;};
 await db.exec('reset role');
 const A=await ins('x/a.xml',{...lectura,nombre:'a.xml',tamano:'10',resultado:{estado:'VALIDO',trabajador_id:W,trabajador:'PERSONA FICTICIA'}},W);
 const B=await ins('x/b.xml',{nombre:'b.xml',tamano:'10'},null);
 // En producción la llama control_archivo_recibos (SECURITY DEFINER): aquí, como dueño con la sesión del usuario.
 const leer=async(id,lect)=>{await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:U,role:'authenticated',email:'qa@example.test'})]);const x=(await db.query(`select platinum_internal.control_recibo_libre('LECTURA',$1) r`,[{obra_id:O,archivo_id:id,contexto:ctx,lectura:lect}])).rows[0].r;await db.exec('reset role');return x;};
 const fila=async id=>(await db.query('select datos,trabajador_id,revisiones,contexto from platinum_internal.archivo_recibo_periodo where id=$1',[id])).rows[0];
 // 1) Con lectura válida guardada: el error no la reemplaza.
 let x=await leer(A,{error:'canceling statement due to statement timeout'});let f=await fila(A);
 ok(x.lectura_conservada===true&&/se conserva la lectura guardada/.test(x.aviso),'La respuesta indica que se conservó la lectura');
 ok(f.datos.desde==='2026-11-30'&&f.datos.rfc==='XAXX010101AB1'&&f.datos.uuid===lectura.uuid&&f.datos.neto==='2400.26'&&!f.datos.error,'Fechas, RFC, UUID y neto conservados; sin campo error');
 ok(f.trabajador_id===W&&f.datos.resultado.trabajador_id===W,'La identidad asociada se conserva');
 ok(f.revisiones.at(-1).accion==='LECTURA_FALLIDA'&&f.revisiones.at(-1).lectura_conservada===true&&/statement timeout/.test(f.revisiones.at(-1).error),'El intento fallido queda auditado en revisiones');
 // 2) Reintento repetido: idempotente (sigue conservando y sólo agrega el evento).
 x=await leer(A,{error:'canceling statement due to statement timeout'});f=await fila(A);
 ok(f.datos.desde==='2026-11-30'&&f.revisiones.filter(v=>v.accion==='LECTURA_FALLIDA').length===2,'Un segundo fallo tampoco borra la lectura');
 // 3) Una lectura nueva válida sí se guarda (la ruta normal no cambia).
 x=await leer(A,{...lectura,neto:'2400.26'});f=await fila(A);
 ok(x.lectura_conservada!==true&&f.datos.desde==='2026-11-30'&&f.revisiones.at(-1).accion==='LECTURA','La lectura válida sigue el camino normal');
 // 4) Sin lectura previa: el error se registra como antes (no hay nada que conservar).
 x=await leer(B,{error:'XML ilegible'});f=await fila(B);
 ok(x.lectura_conservada!==true&&f.datos.error==='XML ilegible','Sin lectura previa el error se registra como antes');
 console.log(`PASS lectura conservada: ${n} comprobaciones (copia de producción 807c9c67…, idempotente, auditoría, ruta normal intacta).`);
})().catch(e=>{console.error('FAIL lectura conservada:',e.message);process.exit(1);});
