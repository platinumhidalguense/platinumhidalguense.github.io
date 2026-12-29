// Respuesta del banco (.exp y Excel): sólo se guarda lo confiable, nunca se pisa una cuenta existente sin marcarla y el acuse
// lleva sólo a quien tiene en su ficha la cuenta que contestó el banco. Ejecuta el módulo 18 real con archivos ficticios.
'use strict';const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const XLSX=require('xlsx-js-style');const R=path.join(__dirname,'..');
const src=fs.readFileSync(path.join(R,'frontend/modulos/18-exportacion-banca-tarjetas.js'),'utf8')+'\n'+fs.readFileSync(path.join(R,'frontend/modulos/114-guardado-confirmado.js'),'utf8');
const dv=c=>{const s=[...c].reduce((t,d,i)=>t+(d*[3,7,1][i%3])%10,0);return c+(10-s%10)%10;},clabe=cta=>dv('0121800'+cta);
const curp=n=>`PEGJ8001${String(n).padStart(2,'0')}HHGRRN0${n%10}`;
const ficha=(n,o={})=>({id:'t'+n,curp:curp(n),nombre:'PERSONA '+n,obra_id:'o1',estatus:'ACTIVO',cuenta:'CREAR',clabe:'',banco:'',observaciones:'',contratista:'C1',updated_at:'v'+n,...o});
function app(gente,{duplicada={},editor=true,conflictoVersion=new Set(),sinTabla=false}={}){
 const el={},$=id=>el[id]=el[id]||{id,innerHTML:'',value:'39',classList:{s:new Set(),add(c){this.s.add(c)},remove(c){this.s.delete(c)},toggle(c,v){v?this.s.add(c):this.s.delete(c)},contains(c){return this.s.has(c)}},closest(){return el.pie=el.pie||{innerHTML:''};}};
 const reg={upd:[],rpc:[],acuses:[],avisos:[],preguntas:[]};
 const sb={from:t=>({update:u=>{const f={};const q={eq:(k,v)=>(f[k]=v,q),select:async()=>{const w=gente.find(w=>w.id===f.id);if(conflictoVersion.has(f.id))w.updated_at='otra';if(f.updated_at&&w.updated_at!==f.updated_at)return {data:[],error:null};reg.upd.push([f.id,u]);Object.assign(w,u);return {data:[{id:f.id}],error:null};}};return q;},
   select:()=>{const q={eq:(k,v)=>(q.id=v,q),maybeSingle:async()=>({data:gente.find(w=>w.id===q.id)||null,error:null})};return q;}}),
  rpc:async(n,p)=>{reg.rpc.push([n,p]);if(n==='trabajador_cuenta_duplicada')return {data:duplicada[p.p_cuenta]||{clabe:0,cuenta:0},error:null};return sinTabla?{data:null,error:{message:'no existe'}}:{data:1,error:null};}};
 const c={console,TextDecoder,Uint8Array,BigInt,Promise,XLSX,sb,$,OBRA:{id:'o1',nombre:'OBRA'},USER:{id:'u'},CFGEMP:{},BORD:{},ST:new Proxy({},{get:()=>({})}),RX:{curp:/^[A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d$/,clabe:/^\d{18}$/},
  bankFromClabe:k=>({'012':'BBVA','072':'BANORTE'})[String(k||'').slice(0,3)]||'',PUEDE_EDITAR_TRABAJADORES:editor,puedeEditarTrabajador:()=>editor,
  modal(){},closeModal(){},toast:(m,t)=>reg.avisos.push([m,t]),confirm:m=>(reg.preguntas.push(m),true),markWrite(){},skeletonRows:()=>'',isoWeek:()=>39,today:()=>'2026-12-22',fmtD:x=>x,fechaMexico:x=>x,
  esc:x=>String(x??''),fullName:w=>w.nombre,leerPorEmpresa:async()=>({data:gente.map(w=>({...w})),error:null}),fetchAllRows:async()=>({data:[],error:null}),loadObraData:async()=>{},buildSheet:rows=>rows,dl(){}};
 vm.createContext(c);vm.runInContext(src+';this._I=()=>IMPB;exportAcuseTarjetas=(l,s)=>_reg.acuses.push([l,s]);',Object.assign(c,{_reg:reg}));
 const cargar=async(nombre,buf)=>{await c.bancoRespuestaLeer({files:[{name:nombre,arrayBuffer:async()=>buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength)}]});return c._I().filas;};
 return {c,reg,el,cargar,gente};
}
const excel=(filas,cabeza=['CURP','NOMBRE','CUENTA CLABE','CUENTA','RESOLUCION'],toca)=>{const s=XLSX.utils.aoa_to_sheet([['RESPUESTA DEL BANCO'],cabeza,...filas]);toca?.(s);const b=XLSX.utils.book_new();XLSX.utils.book_append_sheet(b,s,'R');return XLSX.write(b,{type:'buffer',bookType:'xlsx'});};
const pad=(v,n)=>String(v||'').padEnd(n).slice(0,n);
const linea=(c,cta,k,code,desc)=>'02'+pad(c,18)+pad('correo@ejemplo.mx',50)+pad('7710000000',10)+pad('',49)+pad('NOMBRE',20)+pad('MUÑOZ',20)+pad('X',20)+pad(cta,10)+pad('',16)+pad(k,18)+pad(code,15)+pad(desc,52);
(async()=>{let n=0;
 {// 1) Lo dudoso no se puede marcar ni se guarda; la columna CUENTA no se confunde con CUENTA CLABE.
  const gente=[1,2,3,4,5,6,7].map(i=>ficha(i));gente[6]=ficha(7,{cuenta:'1511111111',clabe:clabe('1511111111')});
  const a=app(gente),f=await a.cargar('r.xlsx',excel([
   [curp(1),'A',clabe('1500000001'),'1500000001','ALTA OK'],[curp(2),'B',null,1500000002,''],[curp(3),'C','1.2180015E+17','1500000003',''],
   [curp(4),'D',clabe('1500000004').slice(0,17)+((+clabe('1500000004')[17]+1)%10),'1500000004',''],[curp(5),'E','','150000005',''],
   [curp(6),'F','',4152313000000001,''],[curp(7),'G',clabe('1500000007'),'1500000007','']],undefined,s=>{s.C4={t:'n',v:12180015000000020};}));
  assert.deepEqual(Array.from(f,x=>x.estado),['ASIGNAR','REVISAR','REVISAR','REVISAR','REVISAR','REVISAR','CONFLICTO']);
  assert.equal(f[0].cta,'1500000001');assert.equal(f[0].clabe,clabe('1500000001'));assert(f.slice(1).every(x=>!x.sel));
  assert.match(f[1].dudas.join(),/número y perdió/);assert.match(f[2].dudas.join(),/notación científica/);assert.match(f[3].dudas.join(),/último dígito/);assert.match(f[4].dudas.join(),/9 dígitos/);
  f.forEach(x=>{if(x.estado==='REVISAR')x.sel=true;}); // aunque algo lo marque, no se guarda
  await a.c.applyImportExp();
  assert.deepEqual(a.reg.upd.map(x=>x[0]),['t1']);assert.equal(a.gente[6].cuenta,'1511111111','La cuenta existente queda intacta');
  assert.deepEqual(Array.from(a.reg.acuses[0][0],x=>x.nombre),['PERSONA 1'],'El acuse lleva sólo a quien quedó guardado');
  assert.match(a.el['impx-prev'].innerHTML,/PERSONA 7[\s\S]*no se marcó/);n++;}
 {// 2) Cambiar una cuenta existente exige marcarla y se pregunta con el dato anterior y el nuevo.
  const a=app([ficha(1,{cuenta:'1511111111',clabe:clabe('1511111111')})]),f=await a.cargar('r.xlsx',excel([[curp(1),'A',clabe('1500000001'),'1500000001','']]));
  a.c.bancoMarcar(0,true);await a.c.applyImportExp();assert.match(a.reg.preguntas[0],/1511111111 → 1500000001/);assert.equal(a.gente[0].clabe,clabe('1500000001'));assert.equal(f[0].hecho,'GUARDADA');n++;}
 {// 3) Una cuenta que ya es de otra persona, o repetida en el archivo, queda en duda.
  const a=app([1,2,3].map(i=>ficha(i)),{duplicada:{1500000001:{clabe:0,cuenta:1,centro:'VILLAS'}}}),f=await a.cargar('r.xlsx',excel([[curp(1),'A','','1500000001',''],[curp(2),'B','','1500000002',''],[curp(3),'C','','1500000002','']]));
  assert.deepEqual(Array.from(f,x=>x.estado),['REVISAR','REVISAR','REVISAR']);assert.match(f[0].dudas.join(),/otra persona en VILLAS/);n++;}
 {// 4) .exp: rechazos con su motivo registrado, plástico existente anotado y nombres con Ñ (archivo del banco en ANSI).
  const a=app([1,2,3].map(i=>ficha(i))),f=await a.cargar('r.exp',Buffer.from(['01',linea(curp(1),'1500000001',clabe('1500000001'),'OK',''),linea(curp(2),'0000000000','','ERR','TELEFONO NO VALIDO'),linea(curp(3),'1500000003',clabe('1500000003'),'OK','CLIENTE CON PLASTICO EXISTENTE')].join('\r\n'),'latin1'));
  assert.deepEqual(Array.from(f,x=>x.estado),['ASIGNAR','RECHAZADO','ASIGNAR']);assert.equal(f[0].nombre,'NOMBRE MUÑOZ X');
  await a.c.applyImportExp();const r=a.reg.rpc.find(x=>x[0]==='banco_respuestas_registrar')[1].p_filas;
  assert.equal(r.length,3);assert.match(r[1].motivo,/TELÉFONO/);assert.match(a.gente[2].observaciones,/EXISTENTE/);assert.equal(a.reg.acuses[0][1],'39','La semana capturada llega al acuse');n++;}
 {// 5) Si la ficha cambió mientras se revisaba no se pisa, no entra al acuse y se nombra con su causa.
  const a=app([ficha(1),ficha(2)],{conflictoVersion:new Set(['t1'])});await a.cargar('r.xlsx',excel([[curp(1),'A','','1500000001',''],[curp(2),'B','','1500000002','']]));
  await a.c.applyImportExp();assert.equal(a.gente[0].cuenta,'CREAR');assert.deepEqual(Array.from(a.reg.acuses[0][0],x=>x.nombre),['PERSONA 2']);assert.match(a.el['impx-prev'].innerHTML,/PERSONA 1[\s\S]*cambió mientras/);n++;}
 {// 6) Sin permiso de escritura no se guarda nada; si no se puede registrar el rechazo, se avisa.
  const a=app([ficha(1)],{editor:false});await a.cargar('r.xlsx',excel([[curp(1),'A','','1500000001','']]));await a.c.applyImportExp();assert.equal(a.reg.upd.length,0);assert.equal(a.reg.acuses.length,0);
  const b=app([ficha(1)],{sinTabla:true});await b.cargar('r.xlsx',excel([[curp(1),'A','','1500000001','']]));await b.c.applyImportExp();assert.equal(b.gente[0].cuenta,'1500000001');assert.match(b.el['impx-prev'].innerHTML,/No quedó guardado el motivo/);n++;}
 {// 7) Verificadores: CLABE y tarjeta de 16.
  const {c}=app([]);assert(c.clabeVerificada('012180015148038060'));assert(!c.clabeVerificada('012180015148038061'));assert(!c.clabeVerificada('01218001514803806'));assert(c.tarjetaVerificada('4111111111111111'));assert(!c.tarjetaVerificada('4111111111111112'));
  assert.equal(c.bancoCelda({t:'n',v:123456789,w:'0123456789'}).d,'0123456789','El formato con ceros iniciales se respeta');n++;}
 console.log(`PASS ${n} contratos de la respuesta del banco.`);
})().catch(e=>{console.error(e);process.exitCode=1;});
