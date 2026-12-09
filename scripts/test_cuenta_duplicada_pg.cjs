// R-2 (simulación 09/12/2026): CLABE o cuenta de otro trabajador. Prueba PostgreSQL contra el Postgres LOCAL del sandbox
// (nunca producción): base SANDBOX_DB (por omisión sim_corrector; créala con work/sandbox_runtime/reiniciar_sandbox.sh).
// Todo ocurre en una transacción con datos ficticios propios (centros, usuarios y trabajadores) y se revierte al final.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
let Client;try{({Client}=require('pg'));}catch{({Client}=require('../work/sandbox_runtime/node_modules/pg'));}
const CONN={host:'127.0.0.1',port:54322,user:'postgres',password:'sandbox-local',database:process.env.SANDBOX_DB||'sim_corrector'};
if(!/^(127\.0\.0\.1|localhost)$/.test(CONN.host)||CONN.port!==54322)throw Error('Sólo el Postgres local del sandbox');
const MIG=fs.readFileSync(path.join(__dirname,'../supabase/migrations/20261209130000_trabajadores_cuenta_duplicada.sql'),'utf8');
const FN='public.trabajador_cuenta_duplicada(uuid,text,text,text)';
const id=n=>'5ac00000-0000-4000-8000-'+String(n).padStart(12,'0');
const O={A:id(101),B:id(102),J:id(103)},U={admin:id(201),cap:id(202),jire:id(203),cons:id(204),fantasma:id(205)};
const K=n=>'646180000000000'+String(n).padStart(3,'0'),C={c1:'XAXX010101HHGRRR01',c2:'XBXX020202HHGRRR02',c3:'XCXX030303HHGRRR03',c4:'XDXX040404HHGRRR04',c5:'XEXX050505HHGRRR05'};
const W={a1:id(301),a2:id(302),b1:id(303),j1:id(304),baja:id(305),elim:id(306),pend:id(307)};
let n=0;const ok=(c,m)=>{assert(c,m);n++;};
(async()=>{
 const c=new Client(CONN),avisos=[];
 try{await c.connect();}catch(e){throw Error(`Sin conexión al sandbox (${CONN.database}): ${e.message}. Levántalo y crea la base con work/sandbox_runtime/reiniciar_sandbox.sh ${CONN.database}`);}
 c.on('notice',m=>avisos.push(m.message));
 const claims=u=>JSON.stringify({sub:u,role:'authenticated',email:'prueba@ficticio.test'});
 try{
  await c.query('begin');
  await c.query(MIG);await c.query(MIG);
  ok(avisos.some(a=>/trabajador_cuenta_duplicada ya existe; sin cambios/.test(a)),'la migración es idempotente con guarda: '+avisos.join(' | '));
  const f=(await c.query(`select prosecdef,proconfig,provolatile,has_function_privilege('anon',$1,'execute') anon,has_function_privilege('authenticated',$1,'execute') aut,
   exists(select 1 from aclexplode(proacl) a where a.grantee=0) publico from pg_proc where oid=$1::regprocedure`,[FN])).rows[0];
  ok(f.prosecdef&&f.proconfig.join()===`search_path=""`,'SECURITY DEFINER con search_path fijo vacío: '+JSON.stringify(f));
  ok(!f.anon&&!f.publico&&f.aut,'sin EXECUTE para anon ni PUBLIC; authenticated sí');
  // Datos ficticios: dos centros PLATINUM (A visible para el capturista, B no) y uno JIRE.
  await c.query('insert into auth.users(id) select unnest($1::uuid[])',[[U.admin,U.cap,U.jire,U.cons]]);
  await c.query(`insert into public.app_usuarios(user_id,email,rol,full_access,puede_escribir,empresas_permitidas,obras_permitidas) values
   ($1,'admin.prueba@ficticio.test','ADMIN',true,true,'{PLATINUM,JIRE}','{}'),($2,'cap.prueba@ficticio.test','CAPTURISTA',false,true,'{PLATINUM}',array[$5::uuid]),
   ($3,'jire.prueba@ficticio.test','CAPTURISTA',false,true,'{JIRE}','{}'),($4,'cons.prueba@ficticio.test','CONSULTA',false,false,'{PLATINUM}','{}')`,[U.admin,U.cap,U.jire,U.cons,O.A]);
  await c.query(`insert into public.obras(id,nombre,empresa_codigo,fecha_inicio) values($1,'CENTRO PRUEBA A','PLATINUM','2026-01-05'),($2,'CENTRO PRUEBA B','PLATINUM','2026-01-05'),($3,'CENTRO PRUEBA JIRE','JIRE','2026-01-05')`,[O.A,O.B,O.J]);
  await c.query(`select set_config('request.jwt.claims',$1,true)`,[claims(U.admin)]);
  const alta=(w,obra,no,est,curp,cuenta,clabe,elim=false)=>c.query(`insert into public.trabajadores(id,obra_id,no_trab,nombres,primer_apellido,estatus,fecha_alta,fecha_baja,curp,cuenta,clabe,forma_pago,sal_semanal,sd,sdi,eliminado)
   values($1,$2,$3::integer,'PERSONA','FICTICIA '||$3::text,$4::text,'2026-01-05',case when $4::text='BAJA' then date '2026-06-30' end,$5,$6,$7,'TRANSFERENCIA',2000,285.71,300,$8)`,[w,obra,no,est,curp,cuenta,clabe,elim]);
  await alta(W.a1,O.A,901,'ACTIVO',C.c1,'1111000001',K(1));await alta(W.a2,O.A,902,'ACTIVO',C.c2,'1111000002',K(2));
  await alta(W.b1,O.B,903,'ACTIVO',C.c3,'1111000003',K(3));await alta(W.j1,O.J,904,'ACTIVO',C.c1,'1111000004',K(1));
  await alta(W.baja,O.A,905,'BAJA',C.c4,'1111000005',K(4));await alta(W.elim,O.A,906,'ACTIVO',C.c5,'1111000007',K(5),true);
  await alta(W.pend,O.B,907,'PENDIENTE','','1111000006',K(6));
  const llamar=async(u,a,rol='authenticated')=>{
   await c.query('savepoint q');
   try{await c.query(`select set_config('request.jwt.claims',$1,true)`,[u?claims(u):'{}']);await c.query('set local role '+rol);
    const r=(await c.query(`select ${FN.split('(')[0]}($1,$2,$3,$4) r`,[a.id??null,a.curp??null,a.cuenta??null,a.clabe??null])).rows[0].r;
    await c.query('reset role');await c.query('release savepoint q');return r;
   }catch(e){await c.query('rollback to savepoint q');throw e;}
  };
  // Caso de origen: en la ficha de una persona se captura la CLABE de otra (CURP distinta) → se detecta en todos los centros.
  let r=await llamar(U.cap,{id:W.a2,curp:C.c2,cuenta:'1111000002',clabe:K(1)});
  ok(r.clabe===2&&r.cuenta===0&&r.centro==='CENTRO PRUEBA A','CLABE de otra persona: 2 coincidencias (A y JIRE), sólo el centro visible: '+JSON.stringify(r));
  ok(JSON.stringify(Object.keys(r).sort())==='["centro","clabe","cuenta"]'&&!/FICTICIA|XAXX|1111000001/.test(JSON.stringify(r)),'devuelve sólo conteos y un centro; nunca nombres, CURP ni cuentas');
  r=await llamar(U.cap,{id:W.a2,curp:C.c2,cuenta:'1111000002',clabe:K(2)});ok(r.clabe===0&&r.cuenta===0&&r.centro===null,'sus propios datos: sin coincidencias');
  r=await llamar(U.cap,{curp:C.c1.toLowerCase(),cuenta:'',clabe:K(1)});ok(r.clabe===0,'misma CURP en otro centro (reingreso): es la misma persona');
  r=await llamar(U.cap,{curp:'',clabe:K(1)});ok(r.clabe===2,'alta sin CURP: no prueba identidad, cuenta las coincidencias');
  r=await llamar(U.cap,{id:W.a2,curp:C.c2,cuenta:'1111000001',clabe:''});ok(r.cuenta===1&&r.clabe===0,'cuenta numérica de otra persona: 1');
  r=await llamar(U.cap,{id:W.a2,curp:C.c2,clabe:'6461 8000 0000 0000 01'});ok(r.clabe===2,'la CLABE se compara normalizada (sin espacios)');
  // La RLS oculta al capturista el centro B; la función sí lo considera, sin revelar su nombre.
  await c.query('savepoint v');await c.query(`select set_config('request.jwt.claims',$1,true)`,[claims(U.cap)]);await c.query('set local role authenticated');
  const visibles=Number((await c.query('select count(*) n from public.trabajadores where clabe=$1',[K(3)])).rows[0].n);await c.query('rollback to savepoint v');
  r=await llamar(U.cap,{id:W.a2,curp:C.c2,clabe:K(3)});ok(visibles===0&&r.clabe===1&&r.centro===null,'centro no visible: cuenta 1 sin nombre de centro (RLS: '+visibles+' visibles)');
  r=await llamar(U.cap,{id:W.a2,curp:C.c2,clabe:K(4)});ok(r.clabe===0,'BAJA no cuenta');
  r=await llamar(U.cap,{id:W.a2,curp:C.c2,clabe:K(5)});ok(r.clabe===0,'eliminado no cuenta');
  r=await llamar(U.cap,{id:W.a2,curp:C.c2,cuenta:'1111000006',clabe:K(6)});ok(r.clabe===1&&r.cuenta===1&&r.centro===null,'PENDIENTE sin CURP sí cuenta (CLABE y cuenta)');
  r=await llamar(U.cap,{id:W.a2,curp:C.c2,cuenta:'CREAR',clabe:'12345'});ok(r.clabe===0&&r.cuenta===0,'formatos inválidos o CREAR: no se comparan');
  // Separación PLATINUM/JIRE: un capturista sólo JIRE no ve el nombre del centro PLATINUM ni puede excluir un id que no ve.
  r=await llamar(U.jire,{id:W.b1,curp:C.c2,clabe:K(3)});ok(r.clabe===1&&r.centro===null,'id propio de un centro no visible: no se excluye; sin nombre PLATINUM: '+JSON.stringify(r));
  r=await llamar(U.jire,{curp:C.c2,clabe:K(1)});ok(r.clabe===2&&r.centro==='CENTRO PRUEBA JIRE','JIRE: sólo nombra su propio centro');
  // Permisos: sin escritura, sin registro o anónimo → rechazo.
  await assert.rejects(llamar(U.cons,{clabe:K(1)}),e=>e.code==='42501'&&/escritura/.test(e.message));n++;
  await assert.rejects(llamar(U.fantasma,{clabe:K(1)}),e=>e.code==='42501');n++;
  await assert.rejects(llamar(null,{clabe:K(1)},'anon'),e=>e.code==='42501'&&/permission denied/.test(e.message));n++;
  console.log(`PASS cuenta/CLABE duplicada (PostgreSQL ${CONN.database}): ${n} comprobaciones; SECURITY DEFINER, sólo conteos, misma CURP permitida, BAJA/eliminados fuera, centro sólo si es visible, separación PLATINUM/JIRE y permisos.`);
 }finally{await c.query('rollback').catch(()=>{});await c.end();}
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
