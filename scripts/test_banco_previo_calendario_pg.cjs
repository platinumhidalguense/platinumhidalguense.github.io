// Comprobantes bancarios 08/12/2026 (servidor): contexto «Varios periodos» (sin semana) con nómina semanal.
// Migración privada 20261208170000: banco_previo elige, entre varias obligaciones con nombre y cuenta, la del periodo que
// contiene la fecha bancaria (única). Sin la migración la misma transferencia queda en vinculación pendiente (control).
// PGlite con las copias privadas del flujo bancario y la base sintética del revisor. Sin el paquete privado: ALCANCE PÚBLICO.
'use strict';
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const RAIZ=path.join(__dirname,'..'),MIG3=path.join(RAIZ,'supabase/migrations/20261208170000_banco_previo_calendario.sql'),MIG4=path.join(RAIZ,'supabase/migrations/20261208180000_banco_previo_calendario_unico.sql');
let S;try{S=require('./test_revisor_banco_soporte.cjs');}catch(e){console.log('ALCANCE PÚBLICO test_banco_previo_calendario_pg: sin arnés ('+e.message+').');process.exit(0);}
if(!S.disponible()||!fs.existsSync(MIG3)||!fs.existsSync(MIG4)){console.log('ALCANCE PÚBLICO test_banco_previo_calendario_pg: faltan copias privadas o las migraciones 20261208170000/180000.');process.exit(0);}
let n=0;const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const ctx=semana=>({empresa_codigo:'PLATINUM',anio:2026,periodicidad:'SEMANAL',semana,concepto:'TODOS'});
async function previa(db,{k=18,fecha='2026-12-04',importe=1800,semana=null,id}){
 const p=S.persona(k);
 await db.query(`insert into public.control_importaciones_bancarias(id,obra_id,empresa_codigo,contexto,nombre,sha256,ruta,tamano,mime,estado,propuesta,revision)
  values($1::uuid,$2,'PLATINUM',$3,$4::text,md5($4::text)||md5($4::text),'r/'||$1::text,1000,'application/pdf','LEIDO',$5,1)`,
  [id,S.OB,ctx(semana),'CAL_'+id.slice(-4)+'.pdf',{tipo:'INDIVIDUAL',lector_version:'BANCO_ROLES_V3',records:[{titular:p.nombre,cuenta:p.cuenta,mask:p.cuenta.slice(-4),fecha,importe,estado:'EXITOSO',folio:'F'+id.slice(-4),trabajador_id:p.id,seleccionado:true}]}]);
 await db.query('delete from auth.sesion');await db.query('insert into auth.sesion values($1)',[S.U]);
 const r=(await db.query(`select public.control_importacion_bancaria('PREVISUALIZAR',$1::jsonb) r`,[JSON.stringify({archivo_id:id,revision:1})])).rows[0].r;
 const f=r.filas[0];return{estado:f.estado,semana:f.periodo?.semana??null,fuente:f.fuente?.semana??null};
}
const uid=k=>'7e100000-0000-4000-8000-'+String(k).padStart(12,'0');
(async()=>{
 // Control: sin la migración, la nómina semanal (S34, S35 y S36) deja la transferencia sin obligación.
 process.env.RV_MIG3='0';let b=await S.crearBase();
 try{const r=await previa(b.db,{id:uid(1)});eq(r.estado,'VINCULACION_PENDIENTE','Sin la migración: «Varios periodos» con S34–S36 no elige obligación');}finally{await b.db.close();}
 delete process.env.RV_MIG3;b=await S.crearBase();
 try{
  ok(['20261208170000','20261208180000'].every(m=>b.avisos.some(a=>new RegExp(m+'.*parchada').test(a))&&b.avisos.some(a=>new RegExp(m+'.*ya aplicada').test(a))),'Migraciones 170000 y 180000 aplicadas una vez; la segunda vez «ya aplicada»');
  const r1=await previa(b.db,{id:uid(2)});eq([r1.estado,r1.fuente],['LISTO',36],'04/12 (S36 = 30/11–06/12): Listo con la obligación de S36');
  const r2=await previa(b.db,{id:uid(3),k:19,fecha:'2026-11-27',importe:1900});eq([r2.estado,r2.fuente],['LISTO',35],'27/11 (S35 = 23–29/11): Listo con la obligación de S35');
  const r3=await previa(b.db,{id:uid(4),fecha:'2026-12-09'});ok(r3.estado!=='LISTO','09/12 (S37, sin obligación; S35 y S36 candidatas): ningún periodo la contiene, no elige ('+r3.estado+')');
  // N1 (20261208180000): una sola obligación candidata de otra semana tampoco se elige sin periodo que contenga la fecha.
  const r5=await previa(b.db,{id:uid(6),k:9,fecha:'2026-12-04',importe:1500});ok(r5.estado!=='LISTO','Única obligación (S35) y transferencia del 04/12 (S36): no se elige ('+r5.estado+')');
  const r6=await previa(b.db,{id:uid(7),k:9,fecha:'2026-11-27',importe:1500});eq([r6.estado,r6.fuente],['LISTO',35],'Única obligación (S35) y transferencia del 27/11 (dentro de S35): Listo en S35');
  const r7=await previa(b.db,{id:uid(8),k:9,fecha:'2026-12-04',importe:1500,semana:35});eq([r7.estado,r7.fuente],['LISTO',35],'Con semana fija S35 manda el contexto aunque la fecha sea de S36');
  const r4=await previa(b.db,{id:uid(5),semana:35});eq([r4.estado,r4.fuente],['LISTO',35],'Con semana fija (S35) manda el contexto, no la fecha');
  const resp=(await b.db.query(`select migracion,md5,md5_nuevo from platinum_internal.migracion_respaldo_funciones where migracion like '2026120817%' or migracion like '2026120818%' order by migracion`)).rows;
  ok(resp.length===2&&resp.every(x=>x.md5_nuevo&&x.md5!==x.md5_nuevo)&&resp[0].md5_nuevo===resp[1].md5,'Respaldos encadenados: 170000 (antes → después) y 180000 parte de la definición que dejó 170000');
 }finally{await b.db.close();}
 // Guarda: sin la marca local, una definición distinta de la revisada en producción detiene la migración.
 process.env.RV_MIG3='0';b=await S.crearBase();
 try{await b.db.exec("reset platinum.migracion_local");await assert.rejects(b.db.exec(fs.readFileSync(MIG3,'utf8')),/cambió desde la revisión/);n++;}finally{await b.db.close();delete process.env.RV_MIG3;}
 console.log(`PASS banco previo por calendario (servidor): ${n} comprobaciones («Varios periodos» elige la obligación del periodo que contiene la fecha bancaria; sin periodo no elige; semana fija manda; candidata única con la misma regla (N1); guarda de producción e idempotencia).`);
})().catch(e=>{console.error('FAIL banco previo por calendario:',e.message);process.exit(1);});
