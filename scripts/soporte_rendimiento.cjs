// Soporte de rendimiento (2026-12-05): Supabase/PostgREST simulado para medir el frontend de PLATINUM OS con datos
// 100 % sintéticos y deterministas, sin red. Lo usan test_rendimiento_*.cjs y medir_rendimiento_navegador.cjs.
// - Datos: generador determinista (sin PII real). Centro grande ~1,000 trabajadores / ~16,000 documentos,
//   centro pequeño ~50 trabajadores, más centros chicos para lecturas por empresa.
// - Latencia: base + por filas (configurable). Máximo 1,000 filas por respuesta como PostgREST.
// - Cada solicitud queda registrada: tabla/RPC, columnas, filtros, orden, rango, filas, bytes, inicio/fin.
'use strict';
const crypto=require('node:crypto');
/* La tabla fiscal del servidor responde siempre con renglones: aquí, los mismos 2025-2026 que el programa trae de respaldo. */
let _fiscales=null;
function valoresFiscales(){
 if(!_fiscales){const vm=require('node:vm'),c=vm.createContext({});vm.runInContext(require('node:fs').readFileSync(require('node:path').join(__dirname,'../frontend/modulos/27-fiscal-costos.js'),'utf8')+';FISC();',c);_fiscales=vm.runInContext('JSON.stringify(FISC.base)',c);}
 return JSON.parse(_fiscales);
}

function prng(seed){let s=seed>>>0||1;return ()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};}
const pad=(n,l=4)=>String(n).padStart(l,'0');
const uuid=(p,i)=>{const h=crypto.createHash('md5').update(p+':'+i).digest('hex');return h.slice(0,8)+'-'+h.slice(8,12)+'-4'+h.slice(13,16)+'-a'+h.slice(17,20)+'-'+h.slice(20,32);};
const iso=d=>d.toISOString().slice(0,10);
const sumaDias=(s,n)=>{const d=new Date(s+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return iso(d);};
const INICIO='2026-03-30';
// Altas programadas siempre futuras respecto a la fecha de ejecución (07/12/2026: la base fija '2026-12-07' quedó
// vencida y la apertura del centro activaba programados). No altera la secuencia pseudoaleatoria.
const BASE_PROGRAMADOS=(()=>{const m=sumaDias(iso(new Date()),1);return m>'2026-12-08'?m:'2026-12-08';})();
const PUESTOS=['AYUDANTE GENERAL','OFICIAL ALBAÑIL','OFICIAL CARPINTERO','OFICIAL FIERRERO','CABO','ELECTRICISTA','PLOMERO','OPERADOR','VELADOR','AUXILIAR ADMINISTRATIVO'];
const CONTRATISTAS=['CONTRATISTA A','CONTRATISTA B','CONTRATISTA C','CONTRATISTA D','CONTRATISTA E','CONTRATISTA F'];
const BANCOS=['BBVA','BANORTE','SANTANDER','BANAMEX','HSBC'];

function trabajador(obra,i,r,semanas){
 const alta=sumaDias(INICIO,Math.floor(r()*semanas*7));
 const est=r();const estatus=est<.62?'ACTIVO':est<.95?'BAJA':'PENDIENTE';const altaPend=estatus==='PENDIENTE'?sumaDias(BASE_PROGRAMADOS,Math.floor(r()*14)):null;
 const baja=estatus==='BAJA'?sumaDias(alta,7+Math.floor(r()*60)):null;
 const reing=r()<.08?sumaDias(alta,30):null;
 const sd=315+Math.round(r()*300);
 return {id:uuid(obra.id+'w',i),obra_id:obra.id,siroc:null,no_trab:i+1,estatus,primer_apellido:'APELLIDO'+pad(i%400,3),segundo_apellido:'SEGUNDO'+pad((i*7)%300,3),nombres:'PERSONA '+pad(i),
  curp:'XEXX'+pad(i,6)+'HXXXXX'+pad(i%100,2),rfc:'XEXX'+pad(i,6)+'XX'+(i%10),nss:pad(10000000000+i,11),fecha_nacimiento:'1990-01-'+pad(1+i%28,2),genero:i%2?'MASCULINO':'FEMENINO',estado_civil:'SOLTERO',escolaridad:'SECUNDARIA',nacionalidad:'MEXICANA',edo_nacimiento:'HIDALGO',
  direccion:'CALLE FICTICIA '+i+' COLONIA DE PRUEBA',cp:'42'+pad(i%1000,3),telefono:'55'+pad(i,8),correo:'persona'+i+'@example.test',beneficiario:'BENEFICIARIO FICTICIO '+i,benef_parentesco:'MADRE',benef_telefono:'55'+pad(i+1,8),benef_porcentaje:100,
  contratista:CONTRATISTAS[i%CONTRATISTAS.length],id_cuadrilla:uuid(obra.id+'c',i%30),puesto:PUESTOS[i%PUESTOS.length],funciones:'FUNCIONES DE PRUEBA',turno:'DIURNO',area:'OBRA',tipo_contrato:'OBRA DETERMINADA',fecha_fin_contrato:null,
  semana_ingreso:'NOMINA '+(1+Math.floor((Date.parse(alta)-Date.parse(INICIO))/604800000)),fecha_alta:altaPend||alta,fecha_reingreso:reing,fecha_baja:baja,motivo_baja:baja?'RENUNCIA VOLUNTARIA':null,monto_finiquito:baja?1500+Math.round(r()*3000):null,
  periodo_pago:i%17===0?'QUINCENAL':'SEMANAL',sd,sdi:+(sd*1.0493).toFixed(2),sal_semanal:sd*7,forma_pago:i%9===0?'CHEQUE':'TRANSFERENCIA',banco:BANCOS[i%5],cuenta:i%23===0?'CREAR':pad(1000000000+i,10),clabe:'012'+pad(i,15),num_tarjeta:'4152'+pad(i,12),
  movimiento_imss:i%3?'ALTA CON ACUSE':'ALTA PRESENTADA',fecha_mov_imss:alta,registro_patronal:obra.registro_patronal,prima_rt:7.58875,docs:{'INE':'ENTREGADO','CURP (documento)':'ENTREGADO','SOLICITUD DE EMPLEO':i%4?'ENTREGADO':'PENDIENTE'},
  observaciones:i%5?null:'OBSERVACION DE PRUEBA',pendiente_manual:false,motivo_pendiente:null,drive_link:null,creado_por:'qa@example.test',actualizado_por:'qa@example.test',eliminado:false,created_at:alta+'T15:00:00Z',updated_at:'2026-11-'+pad(1+i%28,2)+'T10:00:00.000Z'};
}

function snapshotCierre(obra,sem,ws,r){
 const desde=sumaDias(INICIO,(sem-1)*7),hasta=sumaDias(desde,6);
 const campos=['id','obra_id','no_trab','nombres','primer_apellido','segundo_apellido','contratista','puesto','periodo_pago','cuenta','clabe','banco','forma_pago','fecha_baja'];
 const filas=ws.map(w=>{const ww=Object.fromEntries(campos.map(k=>[k,w[k]??null]));const sueldo=w.sd*7,prev=Math.round(w.sd*.3*7),inc=Math.round(r()*200);
  const items=[{concepto:'SUELDO',importe:sueldo,w:ww},{concepto:'PREVISION',importe:prev,w:ww},{concepto:'INCIDENCIAS',importe:-inc,w:ww}];
  return {w:ww,items,sueldo,prevision:prev,incidencias:inc,creditos:0,otras:0,neto:sueldo+prev-inc,fin:false,pago:w.forma_pago,dias:7,faltas:0};});
 const items=filas.map(f=>({trabajador_id:f.w.id,numero:f.w.no_trab,nombre:f.w.nombres,tipo:'NOMINA',metodo_pago:f.pago,sueldo_nomina:f.sueldo,prevision_social:f.prevision,retenciones:f.incidencias,monto:f.neto}));
 const traz={trabajadores:Object.fromEntries(filas.map(f=>[f.w.id,{sd:f.sueldo/7,sdi:f.sueldo/7*1.0493,dias:7,faltas:0,incidencias:[],creditos:[],fuente:'S'+sem,referencias:['descuentos','diferenciales']}]))};
 return {obra_id:obra.id,empresa_codigo:obra.empresa_codigo,obra:obra.nombre,semana:sem,periodo:'SEMANAL',desde,hasta,formula_version:'2026-11',total_nomina:0,total_neto:filas.reduce((a,f)=>a+f.neto,0),total_trabajadores:filas.length,
  modelo:{filas,items:filas.flatMap(f=>f.items),act:filas.map(f=>f.w),fins:[],neto:filas.reduce((a,f)=>a+f.neto,0)},items,trazabilidad:traz};
}

function centro(datos,obra,n,escalaDocs,r){
 const semanas=36,ws=Array.from({length:n},(_,i)=>trabajador(obra,i,r,semanas));
 datos.trabajadores.push(...ws);
 const docs=Math.round(n*16*escalaDocs);
  control_isr_saldo_favor:({p_datos})=>({ejercicio:p_datos?.ejercicio,filas:[],fotografias:[]}),
 for(let i=0;i<docs;i++){
  const w=ws[i%n],t=i%8,cat=t===0?'ACUSE_IMSS':t<5?'RECIBO_NOMINA':t<7?'CFDI_NOMINA':'OTRO';const sem=1+(i%semanas);
  datos.documentos.push({id:uuid(obra.id+'d',i),obra_id:obra.id,trabajador_id:w.id,categoria:cat,subtipo:cat==='ACUSE_IMSS'?(i%3?'ALTA':'BAJA'):null,semana:'S'+sem,anio:2026,periodicidad:'SEMANAL',
   fecha_doc:cat==='ACUSE_IMSS'?w.fecha_alta:sumaDias(INICIO,(sem-1)*7+4),nombre_archivo:'documento-'+i+'.pdf',archivo:obra.id+'/'+w.id+'/documento-'+i+'.pdf',hash:crypto.createHash('sha256').update('d'+i).digest('hex'),
   tamano:120000+i%5000,mime:'application/pdf',anulado:false,created_at:'2026-10-01T10:00:00Z',updated_at:'2026-10-01T10:00:00Z',creado_por:'qa@example.test',
   datos:cat==='RECIBO_NOMINA'||cat==='CFDI_NOMINA'?{neto:w.sd*6,percepciones:w.sd*7,deducciones:w.sd,uuid:uuid('cfdi',i),periodo_inicio:sumaDias(INICIO,(sem-1)*7),periodo_fin:sumaDias(INICIO,(sem-1)*7+6)}:null});
 }
 const pagos=Math.round(n*3.5),cheques=Math.round(n*3.5),desc=Math.round(n*1.5);
 for(let i=0;i<pagos;i++){const w=ws[i%n],sem=1+(i%semanas);datos.pagos.push({id:uuid(obra.id+'p',i),obra_id:obra.id,trabajador_id:w.id,semana:'S'+sem,anio:2026,folio_lote:'L'+Math.floor(i/400),importe:w.sd*6,estado:i%15?'EXITOSO':'RECHAZADO',banco:w.banco,cuenta:w.cuenta,clabe:w.clabe,fecha_pago:sumaDias(INICIO,(sem-1)*7+5),referencia:'REF'+i,archivo_origen:'layout-'+Math.floor(i/400)+'.txt',curp:w.curp,nombre:w.nombres,created_at:'2026-10-01T10:00:00Z',updated_at:'2026-10-01T10:00:00Z'});}
 for(let i=0;i<cheques;i++){const w=ws[(i*3)%n],sem=1+(i%semanas);datos.cheques.push({id:uuid(obra.id+'q',i),obra_id:obra.id,trabajador_id:w.id,curp:w.curp,nombre:w.nombres,semana:'S'+sem,folio:String(100000+i),importe:w.sd*6,estatus:i%4?'ENTREGADO':'EXPEDIDO',banco:'BANORTE',fecha:sumaDias(INICIO,(sem-1)*7+5),concepto:i%7?'NOMINA':'FINIQUITO',tipo:'NOMINA',eliminado:false,created_at:'2026-10-01T10:00:00Z',updated_at:'2026-10-01T10:00:00Z'});}
 for(let i=0;i<desc;i++){const w=ws[(i*5)%n];datos.descuentos.push({id:uuid(obra.id+'x',i),obra_id:obra.id,trabajador_id:w.id,tipo:['INFONAVIT','FONACOT','PRESTAMO','FALTA'][i%4],semana:'S'+(1+i%semanas),monto:100+(i%10)*20,activo:true,credito_numero:i%4<2?'CR'+pad(i,8):null,descripcion:'DESCUENTO FICTICIO',created_at:'2026-10-01T10:00:00Z',updated_at:'2026-10-01T10:00:00Z'});}
 const k=Math.max(1,Math.round(n/1000*400));
 for(let i=0;i<k;i++){const w=ws[i%n];datos.vacaciones.push({id:uuid(obra.id+'v',i),obra_id:obra.id,trabajador_id:w.id,tipo:'VACACIONES',desde:sumaDias(INICIO,i%200),hasta:sumaDias(INICIO,i%200+2),dias:3,anio:2026,created_at:'2026-10-01T10:00:00Z'});}
 for(let i=0;i<Math.max(1,Math.round(k/3));i++)datos.actas.push({id:uuid(obra.id+'a',i),obra_id:obra.id,trabajador_id:ws[i%n].id,fecha:sumaDias(INICIO,i),motivo:'MOTIVO FICTICIO',descripcion:'DESCRIPCION DE PRUEBA',created_at:'2026-10-01T10:00:00Z'});
 for(let i=0;i<Math.max(1,Math.round(k*.75));i++)datos.nom035.push({id:uuid(obra.id+'n',i),obra_id:obra.id,trabajador_id:ws[i%n].id,guia:'II',fecha:'2026-09-01',respuestas:Array.from({length:46},(_,j)=>j%5),puntaje:40+i%60,created_at:'2026-10-01T10:00:00Z'});
 for(let i=0;i<Math.max(1,Math.round(k/2));i++)datos.prima_pagos.push({id:uuid(obra.id+'pp',i),obra_id:obra.id,trabajador_id:ws[i%n].id,anio:2026,monto:500,activo:true,fecha:'2026-09-01'});
 for(let i=0;i<Math.min(30,Math.max(2,Math.round(n/30)));i++)datos.cuadrillas.push({id:uuid(obra.id+'c',i),obra_id:obra.id,contratista:CONTRATISTAS[i%6],nombre:'CUADRILLA '+(i+1),activa:true,lider:null});
 for(let i=0;i<Math.round(n*.3);i++)datos.diferenciales.push({id:uuid(obra.id+'df',i),obra_id:obra.id,trabajador_id:ws[i%n].id,semana:String(1+i%semanas),monto:200,activo:true});
 for(let i=0;i<Math.max(1,Math.round(n/20));i++)datos.bloques_cheques.push({id:uuid(obra.id+'b',i),obra_id:obra.id,semana:String(1+i%semanas),folio_inicio:100000+i*50,folio_fin:100049+i*50});
 for(const w of ws)datos.sueldos_internos.push({id:uuid('si',w.id),obra_id:obra.id,trabajador_id:w.id,sueldo_real:w.sd*1.2,actualizado:'2026-10-01'});
 const activos=ws.filter(w=>w.estatus!=='PENDIENTE');
 for(let s=1;s<=semanas;s++){
  const grupo=activos.slice(0,Math.max(1,Math.round(n*.4)));
  datos.control_cierres_nomina.push({id:uuid(obra.id+'cc',s),obra_id:obra.id,semana:s,anio:2026,periodo:'SEMANAL',estado:s<semanas?'CERRADO':'BORRADOR',created_at:sumaDias(INICIO,s*7)+'T12:00:00Z',updated_at:sumaDias(INICIO,s*7)+'T12:00:00Z',total_neto:0,snapshot_sha256:crypto.createHash('sha256').update('c'+s).digest('hex'),snapshot:snapshotCierre(obra,s,grupo,r)});
  datos.control_conciliacion_noi.push({id:uuid(obra.id+'cn',s),obra_id:obra.id,semana:s,anio:2026,estado:'CONCILIADO',diferencias:[],created_at:'2026-10-01T10:00:00Z'});
 }
 for(let i=0;i<Math.max(1,Math.round(n/25));i++)datos.control_altas_bajas_cortas.push({id:uuid(obra.id+'ab',i),obra_id:obra.id,trabajador_id:ws[i%n].id,anio:2026,semana:1+i%semanas,estado_servicio:i%2?'SIN_SERVICIO_CONFIRMADO':'POR_CONFIRMAR'});
 for(let i=0;i<Math.max(1,Math.round(n/100));i++)datos.control_finiquitos_transferencia.push({id:uuid(obra.id+'ft',i),obra_id:obra.id,trabajador_id:ws[i%n].id,estado:'AUTORIZADA',monto:2500});
 for(let i=0;i<n*4;i++){const w=ws[i%n];datos.historial.push({id:i+1+datos.historial.length,obra_id:obra.id,trabajador_id:w.id,accion:['ALTA','MODIFICACION','BAJA','REACTIVACION'][i%4],fecha:sumaDias(INICIO,i%240)+'T10:00:00Z',usuario:'qa@example.test',datos_antes:{fecha_alta:w.fecha_alta,estatus:'ACTIVO'},datos_despues:{fecha_alta:w.fecha_alta,fecha_baja:w.fecha_baja,estatus:w.estatus}});}
 return ws;
}

function crearDatos({grande=1000,pequeno=50,otros=6,otrosN=150,escalaDocs=1}={}){
 const r=prng(20261205);
 const datos={obras:[],trabajadores:[],documentos:[],pagos:[],cheques:[],descuentos:[],vacaciones:[],actas:[],nom035:[],prima_pagos:[],cuadrillas:[],diferenciales:[],bloques_cheques:[],sueldos_internos:[],
  control_cierres_nomina:[],control_conciliacion_noi:[],control_altas_bajas_cortas:[],control_finiquitos_transferencia:[],historial:[],
  app_usuarios:[{user_id:'00000000-0000-4000-a000-000000000001',full_access:true,activo:true,rol:'ADMIN',puede_escribir:true,solo_contratos:false}],
  config:[{clave:'admin_papelera',valor:{email:'qa@example.test'}},{clave:'app_version',valor:{v:require('../frontend/modulos.json').version}},{clave:'tabulador',valor:{'AYUDANTE GENERAL':362}}],
  contratistas:CONTRATISTAS.map((c,i)=>({id:uuid('ct',i),nombre:c,activo:true,repse:'REPSE-'+i,vigencia:'2027-01-01'}))};
 const mk=(id,nombre,emp,orden)=>({id,nombre,empresa_codigo:emp,tipo:'OBRA',registro_patronal:'Y'+pad(orden,9)+'1',registro_siroc:'SIROC-'+orden,prima_rt:7.58875,fecha_inicio:INICIO,orden,activa:true,ubicacion:'UBICACION FICTICIA',sirocs:null});
 const G=mk(uuid('obra','G'),'CENTRO GRANDE','PLATINUM',1),P=mk(uuid('obra','P'),'CENTRO PEQUENO','PLATINUM',2);
 datos.obras.push(G,P);
 centro(datos,G,grande,escalaDocs,r);centro(datos,P,pequeno,escalaDocs,r);
 for(let i=0;i<otros;i++){const o=mk(uuid('obra','O'+i),'CENTRO '+(i+3),i%2?'JIRE':'PLATINUM',i+3);datos.obras.push(o);centro(datos,o,otrosN,escalaDocs,r);}
 // índices por obra para RPC
 return {datos,G,P};
}

// ---------------- Evaluación de consultas estilo PostgREST ----------------
function valorCol(row,col){
 const m=String(col).match(/^([a-z_0-9]+)(?:->>?([a-z_0-9]+))?$/i);if(!m)return undefined;
 let v=row[m[1]];if(m[2])v=v&&typeof v==='object'?v[m[2]]:undefined;return v;
}
function cmp(a,b){if(a==null&&b==null)return 0;if(a==null)return 1;if(b==null)return -1;if(typeof a==='number'&&typeof b==='number')return a-b;return String(a)<String(b)?-1:String(a)>String(b)?1:0;}
function parseOr(s){
 const out=[];let depth=0,cur='';for(const ch of s){if(ch==='(')depth++;if(ch===')')depth--;if(ch===','&&depth===0){out.push(cur);cur='';}else cur+=ch;}if(cur)out.push(cur);
 return out.map(t=>{const m=t.match(/^and\((.*)\)$/);if(m)return {and:parseOr(m[1])};const [col,op,...rest]=t.split('.');return {col,op,val:rest.join('.')};});
}
function evalCond(row,c){
 if(c.and)return c.and.every(x=>evalCond(row,x));
 const v=valorCol(row,c.col),val=c.val;
 switch(c.op){case 'eq':return String(v)===val;case 'neq':return String(v)!==val;case 'is':return val==='null'?v==null:String(v)===val;case 'in':return val.replace(/^\(|\)$/g,'').split(',').includes(String(v));
  case 'gte':return cmp(v,val)>=0;case 'lte':return cmp(v,val)<=0;case 'gt':return cmp(v,val)>0;case 'lt':return cmp(v,val)<0;case 'ilike':return new RegExp('^'+val.replace(/[%*]/g,'.*')+'$','i').test(String(v??''));default:return true;}
}
function filtrar(rows,ops,avisos){
 let out=rows;
 for(const [m,a] of ops){
  const [k,v]=a;
  const f={eq:r=>{const x=valorCol(r,k);return typeof v==='boolean'?(x??false)===v:x===v||String(x)===String(v);},neq:r=>String(valorCol(r,k))!==String(v),
   in:r=>(v||[]).map(String).includes(String(valorCol(r,k))),is:r=>v===null?valorCol(r,k)==null:(valorCol(r,k)??null)===v,
   gte:r=>cmp(valorCol(r,k),v)>=0,lte:r=>cmp(valorCol(r,k),v)<=0,gt:r=>cmp(valorCol(r,k),v)>0,lt:r=>cmp(valorCol(r,k),v)<0,
   ilike:r=>new RegExp('^'+String(v).replace(/[%*]/g,'.*')+'$','i').test(String(valorCol(r,k)??'')),like:r=>new RegExp('^'+String(v).replace(/[%*]/g,'.*')+'$').test(String(valorCol(r,k)??'')),
   or:r=>parseOr(k).some(c=>evalCond(r,c)),
   not:r=>{const [col,op,val]=a;if(op==='is')return val===null||val==='null'?valorCol(r,col)!=null:valorCol(r,col)!==val;if(op==='eq')return String(valorCol(r,col))!==String(val);if(op==='in')return !String(val).replace(/^\(|\)$/g,'').split(',').includes(String(valorCol(r,col)));return true;},
   match:r=>Object.entries(k||{}).every(([c,x])=>String(valorCol(r,c))===String(x)),
   filter:r=>evalCond(r,{col:a[0],op:a[1],val:String(a[2])}),contains:()=>true,overlaps:()=>true,textSearch:()=>true}[m];
  if(f)out=out.filter(f);else avisos.add(m);
 }
 return out;
}
function proyectar(rows,select){
 if(!select||select.trim()==='*')return rows;
 const partes=[];let depth=0,cur='';for(const ch of select.replace(/\s+/g,'')){if(ch==='(')depth++;if(ch===')')depth--;if(ch===','&&depth===0){partes.push(cur);cur='';}else cur+=ch;}if(cur)partes.push(cur);
 const cols=partes.map(p=>{if(p==='*')return {todo:true};const emb=p.match(/^([a-z_0-9!:]+)\(/i);if(emb)return {alias:emb[1].split(':')[0].split('!')[0],emb:true};const m=p.match(/^(?:([a-z_0-9]+):)?([a-z_0-9_>-]+?)(?:::[a-z]+)?$/i);if(!m)return null;const src=m[2],alias=m[1]||src.split(/->>?/).pop();return {alias,src};}).filter(Boolean);
 return rows.map(r=>{const o={};for(const c of cols){if(c.todo)Object.assign(o,r);else if(c.emb)o[c.alias]=null;else o[c.alias]=valorCol(r,c.src)??null;}return o;});
}

function crearServidor({datos,latencia={base:80,porCien:2},rpcExtra={},sinFotografia=false}){
 const registro=[];let activos=0,maxActivos=0,t0=Date.now(),escrituras=[],descargas=0;
 const porObra=new Map();
 const idx=(t,o)=>{const k=t+':'+o;if(!porObra.has(k))porObra.set(k,datos[t].filter(r=>r.obra_id===o));return porObra.get(k);};
 const rpcs={
  control_puede_eliminar_cheques:()=>true,
  control_valores_fiscales:()=>({administrador:false,historial:[],valores:valoresFiscales()}),
  control_conteo_centros_rapido:({p_obras})=>Object.fromEntries((p_obras||[]).map(o=>[o,idx('trabajadores',o).filter(w=>!w.eliminado&&w.estatus!=='BAJA').length])),
  control_padron_centro_rapido:({p_obra})=>{
   const campos='id obra_id no_trab nombres primer_apellido segundo_apellido estatus contratista puesto id_cuadrilla periodo_pago semana_ingreso fecha_alta fecha_baja fecha_reingreso movimiento_imss fecha_mov_imss curp rfc nss telefono correo updated_at'.split(' ');
   const ws=idx('trabajadores',p_obra).filter(w=>!w.eliminado);const ids=new Set(ws.map(w=>w.id));
   return {obra_id:p_obra,trabajadores:ws.map(w=>({...Object.fromEntries(campos.map(k=>[k,w[k]??null])),cuenta:String(w.cuenta).toUpperCase()==='CREAR'?'CREAR':null})),
    acuses:datos.documentos.filter(d=>ids.has(d.trabajador_id)&&d.categoria==='ACUSE_IMSS'&&!d.anulado).map(d=>({id:d.id,obra_id:d.obra_id,trabajador_id:d.trabajador_id,categoria:d.categoria,subtipo:d.subtipo,fecha_doc:d.fecha_doc,anulado:false})),
    casos:idx('control_altas_bajas_cortas',p_obra).map(x=>({...x}))};
  },
  control_periodos_nomina:({p_accion,p_datos})=>{const o=datos.obras.find(x=>x.id===p_datos?.obra_id);
   return {obra_id:p_datos?.obra_id,empresa_codigo:o?.empresa_codigo,periodos:Array.from({length:40},(_,i)=>{const desde=sumaDias(INICIO,i*7);return {periodo_id:uuid('per',(o?.id||'')+i),obra_id:o?.id,semana:i+1,anio:2026,periodicidad:'SEMANAL',clase:'ORDINARIO',numero_noi:i+1,desde,hasta:sumaDias(desde,6),fecha_pago:sumaDias(desde,4),claves_compatibles:[]};})};},
  control_expediente_documental:({p_datos})=>{const {obra_id,trabajador_id,limite=100,cursor}=p_datos||{};
   const todos=datos.documentos.filter(d=>d.trabajador_id===trabajador_id&&!d.anulado);const comp=todos.filter(d=>['RECIBO_NOMINA','CFDI_NOMINA'].includes(d.categoria));
   const desde=cursor?comp.findIndex(d=>d.id===cursor.id)+1:0,pag=comp.slice(desde,desde+limite);
   return {obra_id,trabajador_id,documentos:pag.map(({datos:_,...d})=>d),acuses:todos.filter(d=>d.categoria==='ACUSE_IMSS').map(({datos:_,...d})=>d),cierres:[],semanas_recibo:[],semanas_xml:[],pendientes_archivo:[],revision:[],
    conteos:{recibos:comp.filter(d=>d.categoria==='RECIBO_NOMINA').length,xml:comp.filter(d=>d.categoria==='CFDI_NOMINA').length},siguiente:desde+limite<comp.length?{f:pag.at(-1)?.fecha_doc,id:pag.at(-1)?.id}:null,acuses_completos:true};},
  respaldo_movimientos_laborales:()=>datos.trabajadores.map(w=>({trabajador_id:w.id,ingreso:w.fecha_alta,movimientos:[...(w.fecha_baja?[{tipo:'BAJA',fecha:w.fecha_baja,motivo:w.motivo_baja}]:[]),...(w.fecha_reingreso?[{tipo:'REINGRESO',fecha:w.fecha_reingreso}]:[])]})),
  control_entradas_nomina_rapidas:({p_obra,p_semana})=>({obra_id:p_obra,fuente:p_semana!=null?'huella-'+p_semana:null,trabajadores:idx('trabajadores',p_obra).filter(w=>!w.eliminado),descuentos:idx('descuentos',p_obra),diferenciales:idx('diferenciales',p_obra),casos:idx('control_altas_bajas_cortas',p_obra),transferencias:idx('control_finiquitos_transferencia',p_obra)}),
  control_flujo_operar:({p_accion})=>p_accion==='VERSIONES_EXPORTACION'?{cierres:[]}:null,
  conciliacion_documental_semana:({p_obra,p_semana})=>{const m=new Map();for(const d of idx('documentos',p_obra)){if(d.anulado||!['RECIBO_NOMINA','CFDI_NOMINA'].includes(d.categoria)||String(d.semana).replace(/\D/g,'')!==String(p_semana))continue;let x=m.get(d.trabajador_id);if(!x){x={trabajador_id:d.trabajador_id,recibos_pdf:0,cfdi_xml:0,cfdi_total:0,ultimo_documento:d.created_at};m.set(d.trabajador_id,x);}if(d.categoria==='RECIBO_NOMINA')x.recibos_pdf++;else x.cfdi_xml++;}return [...m.values()];},
  // Contrato del agente de base de datos: un jsonb por fila, todas las columnas excepto snapshot, más resumen.
  control_cierres_resumen:({p_obra,p_cierre})=>idx('control_cierres_nomina',p_obra).filter(c=>!p_cierre||c.id===p_cierre).map(({snapshot,...c})=>({...c,
   // con_items = coalesce(jsonb_typeof(snapshot->'items')='array', false), como la migración M6b.
   resumen:{desde:snapshot?.desde??null,hasta:snapshot?.hasta??null,semana:c.semana,periodo:c.periodo,con_items:Array.isArray(snapshot?.items),
    trabajadores:[...new Set((snapshot?.items||[]).map(i=>i.trabajador_id).filter(Boolean))],numeros:[...new Set((snapshot?.items||[]).map(i=>i.numero).filter(n=>n!=null))]}})),
  control_aguinaldo:({p_accion})=>p_accion==='PROYECCION'?{lineas:[]}:null,
  // Registro de descargas: la plataforma no entrega el archivo hasta que el servidor confirma con un id.
  registrar_descarga:()=>uuid('descarga',String(++descargas)),
  ...rpcExtra
 };
 async function manejar(spec){
  const inicio=Date.now()-t0;activos++;maxActivos=Math.max(maxActivos,activos);
  const avisos=new Set();let data=null,error=null,count=null,filas=0;
  try{
   if(spec.rpc){
    const h=rpcs[spec.rpc];
    if(!h){error={message:'RPC no simulada: '+spec.rpc,code:'PGRST202'};}
    else{data=h(spec.params||{});if(Array.isArray(data))filas=data.length;else if(data&&typeof data==='object')filas=Object.values(data).reduce((a,v)=>a+(Array.isArray(v)?v.length:0),0);}
   }else{
    const ops=spec.ops||[],escritura=ops.find(([m])=>['insert','update','upsert','delete'].includes(m));
    if(escritura){escrituras.push({tabla:spec.table,op:escritura[0]});const p=escritura[1]?.[0];const idf=ops.find(([m,a])=>m==='eq'&&a[0]==='id');const prev=idf&&datos[spec.table]?datos[spec.table].find(r=>r.id===idf[1][1]):null;
     data=Array.isArray(p)?p.map((x,i)=>({id:uuid('nuevo',escrituras.length+'-'+i),...x})):p?[{...(prev||{}),id:prev?.id||uuid('nuevo',escrituras.length),...p,updated_at:new Date().toISOString()}]:[];filas=data.length;}
    else{
     const base=datos[spec.table];if(!base)avisos.add('tabla-no-simulada');
     let rows=base||[];const fobra=ops.find(([m,a])=>m==='eq'&&a[0]==='obra_id');if(fobra&&base)rows=idx(spec.table,fobra[1][1]);
     rows=filtrar(rows,ops.filter(([m])=>!['select','order','range','limit','single','maybeSingle','csv','returns','abortSignal','throwOnError'].includes(m)),avisos);
     const sel=ops.find(([m])=>m==='select');const opt=sel?.[1]?.[1]||{};
     if(opt.count)count=rows.length;
     const ords=ops.filter(([m])=>m==='order');
     if(ords.length){rows=rows.slice().sort((a,b)=>{for(const [,[c,o]] of ords){const x=cmp(valorCol(a,c),valorCol(b,c))*((o?.ascending===false)?-1:1);if(x)return x;}return 0;});}
     const rg=ops.find(([m])=>m==='range'),lm=ops.find(([m])=>m==='limit');
     let desde=0,hasta=rows.length-1;if(rg){desde=rg[1][0];hasta=rg[1][1];}if(lm)hasta=Math.min(hasta,desde+lm[1][0]-1);
     hasta=Math.min(hasta,desde+999);rows=rows.slice(desde,hasta+1);
     if(opt.head)rows=[];
     data=proyectar(rows,sel?.[1]?.[0]||'*');filas=data.length;
     if(sinFotografia&&spec.table==='control_cierres_nomina')data=data.map(({snapshot,...r})=>r);
     if(ops.some(([m])=>m==='single'||m==='maybeSingle')){const s=ops.some(([m])=>m==='single');if(data.length>1&&s)error={message:'multiple rows',code:'PGRST116'};data=data[0]??null;if(!data&&s)error={message:'0 rows',code:'PGRST116'};}
     if(opt.head)data=null;
    }
   }
  }catch(e){error={message:'simulador: '+e.message};}
  const body=JSON.stringify({data,error,count});
  const espera=latencia.base+Math.ceil(filas/100)*latencia.porCien;
  await new Promise(r=>setTimeout(r,espera));
  activos--;
  const sel=(spec.ops||[]).find(([m])=>m==='select');
  registro.push({t:spec.table||('rpc:'+spec.rpc),select:sel?String(sel[1][0]||'*').slice(0,80):(spec.rpc?'':'*'),
   filtros:(spec.ops||[]).filter(([m])=>!['select','order','range','limit'].includes(m)).map(([m,a])=>m+':'+(Array.isArray(a)?String(a[0]).slice(0,40):'')+(m==='in'?'['+(a[1]||[]).length+']':'')).join(','),
   orden:(spec.ops||[]).filter(([m])=>m==='order').map(([,a])=>a[0]).join(','),rango:((spec.ops||[]).find(([m])=>m==='range')||[,[]])[1].join('-'),
   filas,bytes:Buffer.byteLength(body),inicio,fin:Date.now()-t0,espera,avisos:[...avisos].join(','),err:error?.message||'',params:spec.rpc?JSON.stringify(spec.params||{}).slice(0,120):''});
  return body;
 }
 return {manejar,registro,escrituras,enVuelo:()=>activos,invalidar(){porObra.clear();},stats:()=>({maxActivos}),reiniciarReloj(){t0=Date.now();},reloj:()=>Date.now()-t0,limpiar(){registro.length=0;escrituras.length=0;maxActivos=0;}};
}

// Cliente que se inyecta en la página en lugar de supabase-js (CDN). Todo método encadenado se registra y se envía en `then`.
const CLIENTE=String.raw`(function(){
 const URL_MOCK='https://mock.supabase.co/__q';
 window.__SIM={canales:[],activos:[],suscripciones:0,solicitudes:0};
 const enviar=spec=>{window.__SIM.solicitudes++;return fetch(URL_MOCK,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(spec)}).then(r=>r.json()).catch(e=>({data:null,error:{message:e.message}}));};
 function consulta(base){
  const ops=[];let p=null;
  const prox=new Proxy({},{get(_,k){
   if(typeof k==='symbol')return undefined;
   if(k==='then')return (a,b)=>(p||(p=enviar({...base,ops}))).then(a,b);
   if(k==='catch')return f=>(p||(p=enviar({...base,ops}))).catch(f);
   if(k==='finally')return f=>(p||(p=enviar({...base,ops}))).finally(f);
   return (...args)=>{ops.push([k,args.map(x=>x instanceof AbortSignal?null:x)]);return prox;};
  }});
  return prox;
 }
 const usuario={id:'00000000-0000-4000-a000-000000000001',email:'qa@example.test',role:'authenticated'};
 const cliente={
  from:t=>consulta({table:t}),
  rpc:(n,params)=>consulta({rpc:n,params}),
  schema:()=>cliente,
  auth:{getSession:async()=>({data:{session:{user:usuario,access_token:'x'}},error:null}),getUser:async()=>({data:{user:usuario},error:null}),
   signInWithPassword:async()=>({data:{user:usuario,session:{user:usuario}},error:null}),signOut:async()=>({error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),refreshSession:async()=>({data:{session:{user:usuario}},error:null})},
  storage:{from:()=>({download:async()=>({data:null,error:{message:'storage no simulado'}}),upload:async()=>({data:null,error:{message:'storage no simulado'}}),createSignedUrl:async()=>({data:null,error:{message:'storage no simulado'}}),list:async()=>({data:[],error:null}),remove:async()=>({data:[],error:null})})},
  functions:{invoke:async()=>({data:null,error:{message:'funciones no simuladas'}})},
  // Igual que realtime-js 2.x: el mismo nombre devuelve el canal existente (hasta que se retira) y no se pueden
  // agregar postgres_changes ni presence a un canal que ya se está uniendo o está unido.
  channel:(nombre,params)=>{
   const existente=window.__SIM.activos.find(c=>c.nombre===nombre);if(existente)return existente;
   const c={nombre,params,estado:'cerrado',tablas:[],presencia:false,
    on(tipo,cfg){if((tipo==='postgres_changes'||tipo==='presence')&&(c.estado==='uniendo'||c.estado==='unido'))throw Error('cannot add '+tipo+' callbacks for realtime:'+nombre+' after subscribe().');
     if(tipo==='postgres_changes')c.tablas.push((cfg&&cfg.table||'')+(cfg&&cfg.filter?'?'+cfg.filter:'')+(cfg&&cfg.event&&cfg.event!=='*'?'#'+cfg.event:''));if(tipo==='presence')c.presencia=true;return c;},
    subscribe(cb){window.__SIM.suscripciones++;c.estado='uniendo';setTimeout(()=>{if(c.estado!=='uniendo')return;c.estado='unido';cb&&cb('SUBSCRIBED');},window.__SIM.esperaUnion??50);return c;},
    presenceState:()=>({}),track:async()=>'ok',untrack:async()=>'ok',send:async()=>'ok',unsubscribe:async()=>{c.estado='cerrado';return 'ok';}};
   window.__SIM.canales.push(c);window.__SIM.activos.push(c);return c;},
  removeChannel:async c=>{await new Promise(r=>setTimeout(r,10));if(c)c.estado='cerrado';window.__SIM.activos=window.__SIM.activos.filter(x=>x!==c);return 'ok';},
  removeAllChannels:async()=>{window.__SIM.activos=[];return [];}
 };
 window.supabase={createClient:()=>cliente};
})();`;

module.exports={crearDatos,crearServidor,CLIENTE,uuid};

// ---------------- Página de la aplicación sin empaquetar ----------------
// Mismo orden y concatenación que scripts/construir_frontend.cjs, en memoria (no escribe assets ni index.html).
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const REPO=path.resolve(__dirname,'..'),{LOCAL,sinSello,clave}=require('./soporte_librerias.cjs');
function paginaApp(){
 const manifest=JSON.parse(fs.readFileSync(path.join(REPO,'frontend/modulos.json'),'utf8'));
 const app=manifest.modules.map(p=>fs.readFileSync(path.join(REPO,p),'utf8')).join('');
 const plantilla=fs.readFileSync(path.join(REPO,'frontend/index.template.html'),'utf8');
 if(!plantilla.includes('<!-- PLATINUM_APP -->'))throw Error('Plantilla sin punto de entrada');
 return {html:sinSello(plantilla.replace('<!-- PLATINUM_APP -->','<script src="__app.js"></script>')),app};
}
function servidorEstatico({empaquetado=false}={}){
 const {html,app}=empaquetado?{html:null,app:null}:paginaApp();
 const tipos={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.json':'application/json','.webp':'image/webp','.ico':'image/x-icon'};
 return new Promise(res=>{const s=http.createServer((q,r)=>{
  const u=decodeURIComponent(new URL(q.url,'http://l').pathname);
  if(!empaquetado&&(u==='/'||u==='/index.html')){r.writeHead(200,{'content-type':tipos['.html']});r.end(html);return;}
  if(!empaquetado&&u==='/__app.js'){r.writeHead(200,{'content-type':tipos['.js']});r.end(app);return;}
  if(empaquetado&&(u==='/'||u==='/index.html')){r.writeHead(200,{'content-type':tipos['.html']});r.end(sinSello(fs.readFileSync(path.join(REPO,'index.html'),'utf8')));return;}
  const f=path.join(REPO,path.normalize(u==='/'?'/index.html':u));
  if(!f.startsWith(REPO+path.sep)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return;}
  r.writeHead(200,{'content-type':tipos[path.extname(f)]||'application/octet-stream','access-control-allow-origin':'*'});fs.createReadStream(f).pipe(r);
 });s.listen(0,'127.0.0.1',()=>res({s,base:'http://127.0.0.1:'+s.address().port}));});
}
function librerias(){
 const nm=path.join(REPO,'scripts/node_modules');
 return {'supabase-js':CLIENTE,'xlsx-js-style':fs.readFileSync(nm+'/xlsx-js-style/dist/xlsx.bundle.js','utf8'),'jszip':fs.readFileSync(nm+'/jszip/dist/jszip.min.js','utf8'),'pdf-lib':fs.readFileSync(nm+'/pdf-lib/dist/pdf-lib.min.js','utf8'),'pdf.js':'/* pdf.js no simulado */'};
}
const INIT_PAGINA=String.raw`(()=>{
 try{localStorage.setItem('platinum_cfg',JSON.stringify({url:'https://mock.supabase.co',key:'k'.repeat(64)}));localStorage.setItem('platinum_empresa_activa','PLATINUM');}catch(e){}
 // Un solo observador de tareas largas aunque otro script de inicio ya haya creado uno.
 if(!window.__LT){window.__LT=[];try{new PerformanceObserver(l=>{for(const e of l.getEntries())window.__LT.push({s:e.startTime,d:e.duration});}).observe({type:'longtask',buffered:true});}catch(e){}}
})();`;
// Conecta una página de Playwright al servidor estático y al Supabase simulado. Nada sale de 127.0.0.1.
async function conectarPagina(page,{base,server}){
 const LIB=librerias();
 await page.addInitScript(INIT_PAGINA);
 await page.route('**/*',async route=>{
  const u=route.request().url();
  if(u.startsWith(base+'/')&&!LOCAL.test(u))return route.continue();
  if(u.startsWith('https://mock.supabase.co/__q')){const body=await server.manejar(JSON.parse(route.request().postData()||'{}'));return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body});}
  for(const [k,v] of Object.entries(LIB))if(clave(u).includes(k))return route.fulfill({status:200,contentType:'text/javascript',headers:{'access-control-allow-origin':'*'},body:v});
  return route.abort();
 });
}
async function esperarQuieto(server,quieto=250,max=120000){const lim=Date.now()+max;let desde=Date.now();while(Date.now()<lim){if(server.enVuelo()>0)desde=Date.now();else if(Date.now()-desde>=quieto)return true;await new Promise(r=>setTimeout(r,20));}return false;}
function resumenSolicitudes(reqs){return {solicitudes:reqs.length,filas:reqs.reduce((a,x)=>a+x.filas,0),bytes:reqs.reduce((a,x)=>a+x.bytes,0),paginas:reqs.filter(x=>x.rango).length};}
function playwright(){return require(require.resolve('playwright',{paths:[path.join(REPO,'scripts'),'/opt/node-tools/node_modules',process.cwd()]}));}
module.exports.paginaApp=paginaApp;module.exports.servidorEstatico=servidorEstatico;module.exports.conectarPagina=conectarPagina;
module.exports.esperarQuieto=esperarQuieto;module.exports.resumenSolicitudes=resumenSolicitudes;module.exports.playwright=playwright;module.exports.REPO=REPO;

// Referencia previa (a1c6cfa, 2026-12-04.7) de los consumidores de CIERRES con fotografía y de las alertas: sirve para
// comprobar que la versión sin fotografía produce exactamente los mismos resultados. No se carga en la aplicación.
module.exports.REFERENCIA_ANTERIOR={"recibosDe":"function recibosDe(tid,sem){\n  if(!tid)return [];\n  const ns=(sem===undefined||sem===null||sem==='')?null:normSem(sem);\n  return (DOCSX||[]).filter(d=>esRecibo(d)&&d.trabajador_id===tid\n    &&(ns===null||normSem(d.semana)===ns));\n}","hoyMexico":"function hoyMexico(){try{return new Date().toLocaleDateString('en-CA',{timeZone:'America/Mexico_City'});}catch(e){return today();}}","faltantesReciboDe":"function faltantesReciboDe(w,recSet,cierresTrabajador){\n  if(!w)return [];\n  /* cierresTrabajador (opcional): cierres que incluyen a la persona según la consulta canónica de la ficha, ya con\n     `concluido` y `con_recibo` calculados en el servidor. Sin él, se toman de CIERRES (carga completa del centro). */\n  const canonicos=Array.isArray(cierresTrabajador);\n  const delCentro=canonicos?[]:(CIERRES||[]).filter(c=>c.estado!=='CANCELADO'&&c.snapshot&&Array.isArray(c.snapshot.items)&&(!c.obra_id||!w.obra_id||c.obra_id===w.obra_id));\n  const cs=canonicos?cierresTrabajador.filter(c=>c&&c.estado!=='CANCELADO')\n    :delCentro.filter(c=>c.snapshot.items.some(x=>x.trabajador_id===w.id||Number(x.numero)===Number(w.no_trab)));\n  /* Fecha del centro (Ciudad de México), igual que el servidor; today() es UTC. */\n  let hoy=null;const hoyCentro=()=>hoy??=(typeof hoyMexico==='function'?hoyMexico():today());\n  if(cs.length){\n    /* Sólo periodos concluidos: la semana en curso (o una futura) todavía no tiene recibo exigible. */\n    const concluido=c=>typeof c.concluido==='boolean'?c.concluido\n      :/^\\d{4}-\\d{2}-\\d{2}$/.test(String(c.snapshot?.hasta||''))&&String(c.snapshot.hasta)<hoyCentro();\n    /* Misma regla que el servidor: por fechas cuando el recibo y el cierre las tienen; si no, por número de semana. */\n    const propios=canonicos?null:recibosPeriodoIndice().get(w.id+'|'+(w.obra_id||''));\n    const tiene=c=>{\n      if(typeof c.con_recibo==='boolean')return c.con_recibo;\n      const de=String(c.snapshot?.desde||''),ha=String(c.snapshot?.hasta||''),fechas=/^\\d{4}-\\d{2}-\\d{2}$/.test(de)&&/^\\d{4}-\\d{2}-\\d{2}$/.test(ha);\n      if(propios?.length)return propios.some(r=>r.pi&&fechas?r.pi<=ha&&r.pf>=de:r.s===Number(c.semana));\n      return recSet?recSet.has(w.id+'|'+String(Number(c.semana))):recibosDe(w.id,Number(c.semana)).length>0;\n    };\n    return [...new Set(cs.filter(c=>concluido(c)&&!tiene(c)).map(c=>Number(c.semana)).filter(Boolean))].sort((a,b)=>a-b);\n  }\n  /* Centro con cierres en los que la persona no aparece: ningún periodo le es exigible (misma regla que la ficha). */\n  if(delCentro.length)return [];\n  if(!w.fecha_alta)return [];\n  /* En JIRE sólo se exigen periodos documentados, nunca semanas fabricadas. */\n  if(typeof window!=='undefined'&&window.PLATINUM_PERIODOS?.estricto(OBRA)){\n    return window.PLATINUM_PERIODOS.lista(OBRA.id).filter(p=>p.clase==='ORDINARIO'&&p.periodicidad===(w.periodo_pago||'SEMANAL')&&p.hasta<hoyCentro()&&p.hasta>=w.fecha_alta&&(!w.fecha_baja||p.desde<=w.fecha_baja)&&activoEn(w,p.desde))\n      .map(p=>p.semana).filter(W=>!(recSet?recSet.has(w.id+'|'+String(W)):recibosDe(w.id,W).length));\n  }\n  /* Compatibilidad con obras que todavía no tienen cierres guardados. */\n  if(String(w.periodo_pago||'SEMANAL')==='QUINCENAL')return [];\n  const hoyW=isoWeekDe(OBRA,new Date());\n  const base=new Date(semanaBaseObra(OBRA)+'T12:00');\n  const monISO=W=>{const d=new Date(base);d.setDate(base.getDate()+(W-1)*7);return d.toISOString().slice(0,10);};\n  const sW=Math.max(1,isoWeekDe(OBRA,new Date(w.fecha_alta+'T12:00')));\n  /* BAJAS: se procesan en LUNES. Si la baja cae en el lunes de la semana X, esa\n     semana YA NO se le exige —no trabajó ni un día— ni ninguna posterior. Si la\n     baja cayó entre martes y domingo, sí trabajó parte de X y ese recibo sí falta.\n     La comparación se hace contra el lunes REAL de la fecha de baja, no contra el\n     calendario de la obra: así aguanta que una obra tenga mal la fecha de inicio. */\n  let eW=hoyW-1;\n  if(w.estatus==='BAJA'&&w.fecha_baja){\n    const wB=isoWeekDe(OBRA,new Date(w.fecha_baja+'T12:00'));\n    eW=Math.min(eW,(w.fecha_baja===lunesDe(w.fecha_baja))?wB-1:wB);\n  }\n  const falt=[];\n  for(let W=sW;W<=eW;W++){\n    if(!activoEn(w,monISO(W)))continue;\n    const tiene=recSet?recSet.has(w.id+'|'+String(W)):recibosDe(w.id,W).length>0;\n    if(!tiene)falt.push(W);\n  }\n  return falt;\n}","ctrlCierreDeSemana":"function ctrlCierreDeSemana(sem){\n  const n=parseInt(normSem(sem))||0;\n  return (CIERRES||[]).filter(c=>c.semana===n&&c.estado!=='CANCELADO').sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)))[0]||null;\n}","ctrlEsperadosPagoSemana":"function ctrlEsperadosPagoSemana(sem){\n  const n=parseInt(normSem(sem))||0,c=ctrlCierreDeSemana(n);\n  if(c&&c.snapshot&&Array.isArray(c.snapshot.items)&&c.snapshot.items.length){\n    return c.snapshot.items.map(x=>{\n      const w=WORKERS.find(z=>z.id===x.trabajador_id)||WORKERS.find(z=>Number(z.no_trab)===Number(x.numero));if(!w)return null;\n      const cn=(CTRLNOI||[]).find(z=>z.cierre_id===c.id&&z.trabajador_id===w.id&&z.tipo_calculo===(x.tipo||'NOMINA'));\n      const finTrans=(x.tipo==='FINIQUITO')?finTransDe(w,n):null;\n      // El global de nómina cubre el neto registrado. La previsión es un\n      // concepto separado, igual que en la conciliación NOI del cierre.\n      const monto=(cn&&cn.monto_noi!=null)?Number(cn.monto_noi):redondearCentavos(Number(x.monto)-(x.tipo==='FINIQUITO'?0:Number(x.prevision_social||0)));\n      return {w,tipo:x.tipo||'NOMINA',metodo:finTrans?'TRANSFERENCIA':((cn&&cn.metodo_pago)||x.metodo_pago||metodoPagoPredeterminado(w,x.tipo)),monto,cierre:c,finTrans};\n    }).filter(Boolean);\n  }\n  const [d1,d2]=_semRango(n),sinServicio=asSinServicioSemana(d1);\n  const normales=WORKERS.filter(w=>String(w.periodo_pago||'SEMANAL')!=='QUINCENAL'\n    &&asVigenteSemana(w,d1,d2)&&!sinServicio.has(w.id)\n    &&(w.estatus==='ACTIVO'||(w.estatus==='BAJA'&&w.fecha_baja>d2)))\n    .map(w=>({w,tipo:'NOMINA',metodo:metodoPagoPredeterminado(w,'NOMINA'),monto:nominaEsperada(w,sem),cierre:null}));\n  const fin=WORKERS.filter(w=>w.estatus==='BAJA'&&w.fecha_baja&&w.fecha_baja>=d1&&w.fecha_baja<=d2&&Number(w.monto_finiquito)>0&&!sinServicio.has(w.id))\n    .map(w=>{const finTrans=finTransDe(w,n);return {w,tipo:'FINIQUITO',metodo:finTrans?'TRANSFERENCIA':'CHEQUE',monto:Number(w.monto_finiquito),cierre:null,finTrans};});\n  return normales.concat(fin);\n}","computeAlertas":"function computeAlertas(){\n  const acuses=indiceAcusesIMSS(DOCSX);\n  const hoy=today();\n  const en14=new Date(Date.now()+14*86400000).toISOString().slice(0,10);\n  const en30=new Date(Date.now()+30*86400000).toISOString().slice(0,10);\n  const act=WORKERS.filter(w=>w.estatus==='ACTIVO');\n  // pendientes de IMPORTAR: recibos de nómina (PDF) y pago global por semana\n  const recSet=recSetGlobal();\n  /* Los que YA SON BAJA van en su propia línea: sus recibos históricos siguen\n     haciendo falta para el expediente, pero no son trabajo de esta semana y no\n     tienen por qué inflar la alerta de los activos. */\n  const recFalt=[], recFaltBaja=[];\n  WORKERS.forEach(w=>{const f=faltantesReciboDe(w,recSet);if(!f.length)return;\n    const fila={nombre:fullName(w)+' → faltan S'+f.join(', S')};\n    (w.estatus==='BAJA'?recFaltBaja:recFalt).push(fila);});\n  const hoyW=isoWeekDe(OBRA,new Date());\n  const pagWk=new Set((PAGOS||[]).map(p=>normSem(p.semana)));\n  const actWk=new Set();\n  (DOCSX||[]).filter(esRecibo).forEach(d=>actWk.add(normSem(d.semana)));\n  (CHEQUES||[]).filter(c=>!c.eliminado).forEach(c=>actWk.add(normSem(c.semana)));\n  const pagoFalt=[...actWk].map(s=>parseInt(s)).filter(n=>n>0&&n<hoyW&&n>=hoyW-8&&!pagWk.has(String(n))).sort((a,b)=>a-b).map(n=>({nombre:'Semana S'+n}));\n  /* v36.2 · ALERTA URGENTE: semanas que YA tienen pago global pero donde algún\n     trabajador activo se quedó SIN pago y SIN cheque (o su transferencia rebotó\n     y nadie la repuso). Es la que más duele: alguien no cobró. */\n  const sinPagar=[];\n  try{\n    [...pagWk].map(s=>parseInt(s)).filter(n=>n>0&&n<=hoyW).sort((a,b)=>b-a).slice(0,8).forEach(n=>{\n      const S='S'+n;\n      // solo si esa semana de verdad trae un pago GLOBAL (dispersión)\n      const dela=(PAGOS||[]).filter(p=>normSem(p.semana)===String(n));\n      const folios={};dela.forEach(p=>{const f=p.folio_lote||'';if(f)folios[f]=(folios[f]||0)+1;});\n      const tieneGlobal=dela.some(p=>p.origen==='GLOBAL')||Object.values(folios).some(c=>c>1);\n      if(!tieneGlobal)return;\n      conciliaSemanaDatos(S).forEach(f=>{\n        if(!['OK','CHEQUE EXPEDIDO','CHEQUE ENTREGADO'].includes(f.estado))\n          sinPagar.push({nombre:`${S} · ${fullName(f.w)} — ${f.motivo}`,_sem:S,trabajador_id:f.w.id});\n      });\n    });\n  }catch(e){/* nunca debe tumbar las alertas */}\n  return [\n    {k:'SINPAGO',icon:'🚨',txt:'URGENTE · Incidencias trabajador-semana pendientes de pago',items:sinPagar},\n    {k:'PEND',icon:'⏳',txt:'Trabajadores PENDIENTES por activar',items:WORKERS.filter(w=>w.estatus==='PENDIENTE'&&(datosFaltantes(w).length>0||!w.fecha_alta||w.fecha_alta<=hoy))},\n    {k:'PROG',icon:'📅',txt:'Altas programadas para una próxima semana (nada que hacer, se activan solas)',items:WORKERS.filter(w=>w.estatus==='PENDIENTE'&&datosFaltantes(w).length===0&&w.fecha_alta&&w.fecha_alta>hoy)},\n    {k:'REPSEF',icon:'🏗️',txt:'Contratistas sin registro REPSE capturado',items:CONTRATISTAS.filter(c=>!c.repse_no_aplica&&!c.repse_vigencia)},\n    {k:'REPSEV',icon:'📆',txt:'Registros REPSE por vencer en 30 días',items:CONTRATISTAS.filter(c=>!c.repse_no_aplica&&c.repse_vigencia&&c.repse_vigencia>=hoy&&c.repse_vigencia<=en30)},\n    {k:'REPSEX',icon:'🚫',txt:'Registros REPSE VENCIDOS',items:CONTRATISTAS.filter(c=>!c.repse_no_aplica&&c.repse_vigencia&&c.repse_vigencia<hoy)},\n    {k:'IMSSP',icon:'🏥',txt:'Altas/reingresos actuales pendientes de presentar ante el IMSS',items:WORKERS.filter(w=>altaImssPendiente(w,acuses))},\n    {k:'IMSS',icon:'📎',txt:'Acuses de alta IMSS por importar (alta ya presentada)',items:WORKERS.filter(w=>acuseAltaPendiente(w,acuses))},\n    {k:'IMSSC',icon:'🔎',txt:'Acuses IMSS archivados por cotejar: falta fecha del movimiento',items:WORKERS.filter(w=>estadoAcuseIMSS(w,'ALTA',acuses).porCotejar||(w.estatus==='BAJA'&&estadoAcuseIMSS(w,'BAJA',acuses).porCotejar))},\n    {k:'RECIB',icon:'📥',txt:'Recibos de nómina por importar (PDF)',items:recFalt},\n    {k:'RECIBB',icon:'📁',txt:'Recibos pendientes de trabajadores YA DADOS DE BAJA (expediente)',items:recFaltBaja},\n    {k:'PAGOG',icon:'💸',txt:'Semanas sin pago global importado (revisa)',items:pagoFalt},\n    {k:'DOCS',icon:'📋',txt:'Activos con documentación incompleta',items:act.filter(w=>docsOk(w)<DOCS.length)},\n    {k:'CREAR',icon:'🪪',txt:'Tarjetas por solicitar (cuenta CREAR)',items:act.filter(w=>String(w.cuenta).toUpperCase()==='CREAR')},\n    {k:'CAT',icon:'🧰',txt:'Puesto sin equivalencia central (conservar original hasta verificar)',items:WORKERS.filter(w=>w.estatus!=='BAJA'&&w.puesto&&!puestoResolver(w).resuelto)},\n    {k:'FINIQ',icon:'🧾',txt:'Cheques de finiquito PENDIENTES de expedir',items:CHEQUES.filter(c=>c.estatus==='PENDIENTE'&&c.tipo_pago==='FINIQUITO')},\n    {k:'REV',icon:'⚠️',txt:'Registros con marca REVISAR',items:WORKERS.filter(w=>(w.observaciones||'').includes('REVISAR'))},\n    {k:'CONTR',icon:'📄',txt:'Contratos determinados que vencen en 14 días',items:act.filter(w=>w.fecha_fin_contrato&&w.fecha_fin_contrato>=hoy&&w.fecha_fin_contrato<=en14)},\n    {k:'CONTRV',icon:'🚨',txt:'Contratos determinados VENCIDOS',items:act.filter(w=>w.fecha_fin_contrato&&w.fecha_fin_contrato<hoy)},\n    {k:'SM',icon:'⚖️',txt:'Activos con SD por DEBAJO del mínimo CONASAMI ($'+FISC().sm+')',items:act.filter(w=>(Number(w.sd)||0)>0&&(Number(w.sd)||0)<FISC().sm)},\n    {k:'NUMDUP',icon:'🔢',txt:'Números de trabajador DUPLICADOS en esta obra',items:(function(){const m={};WORKERS.forEach(w=>{if(w.no_trab!=null)(m[w.no_trab]=m[w.no_trab]||[]).push(w);});return Object.values(m).filter(g=>g.length>1).flat();})()},\n    /* 2026-09-01: se quitó la alerta \"cuotas INFONAVIT por recalcular\". Solo\n       avisaba; el recálculo lo aplica ahora el cron bimestral del Script 63.\n       En su lugar queda una alerta que SÍ significa algo: que el bimestre en\n       curso todavía NO se recalculó. Si el cron corrió, esto no aparece. */\n    {k:'INFOAUTO',icon:'🏠',txt:'El recálculo bimestral del INFONAVIT no se ha aplicado en este bimestre',\n     items:(function(){\n      if(!(DESC||[]).some(d=>String(d.tipo||'').toUpperCase()==='INFONAVIT'&&d.activo&&d.recurrente))return [];\n      // OJO: RECALCINF es un `let` de nivel superior, NO vive en window\n      const r=RECALCINF;\n      if(r===undefined)return [];                    // todavía no se consulta\n      if(r&&r.es_bimestre_actual&&r.resultado==='OK')return [];\n      return [{nombre:!r\n        ? 'Falta correr el Script 63 en Supabase.'\n        : r.nunca\n          ? 'El Script 63 ya está instalado, pero el recálculo no se ha aplicado ni una vez. Córrelo en el editor SQL de Supabase con:  select recalcular_creditos_infonavit();'\n          : r.resultado==='ERROR'\n            ? `El último intento FALLÓ (${fmtD(r.created_at)}): ${String(r.mensaje||'').slice(0,90)}`\n            : `El último fue del bimestre ${r.bimestre||'—'}; el de ${bimestreActual()} está pendiente`}];\n    })()}\n  ].filter(a=>a.items.length);\n}","concFuentesSemana":"async function concFuentesSemana(ns){\n  const n=parseInt(normSem(ns))||0;if(!n)throw new Error('Semana inválida');\n  const [{data:ch,error:ech},{data:pg,error:epg},{data:cc,error:ecc},{data:cn,error:ecn},docRpc]=await Promise.all([\n    fetchAllRows(()=>sb.from('cheques').select('*').eq('obra_id',OBRA.id)),\n    fetchAllRows(()=>sb.from('pagos').select('*').eq('obra_id',OBRA.id)),\n    fetchAllRows(()=>sb.from('control_cierres_nomina').select('*').eq('obra_id',OBRA.id).eq('semana',n).neq('estado','CANCELADO')),\n    fetchAllRows(()=>sb.from('control_conciliacion_noi').select('*').eq('obra_id',OBRA.id)),\n    sb.rpc('conciliacion_documental_semana',{p_obra:OBRA.id,p_semana:n})\n  ]);\n  if(ech||epg||ecc||ecn)throw new Error((ech||epg||ecc||ecn).message);\n  CHEQUES=(ch||[]).filter(c=>!c.eliminado);PAGOS=pg||[];\n  CIERRES=(CIERRES||[]).filter(c=>!(c.obra_id===OBRA.id&&Number(c.semana)===n)).concat(cc||[]);\n  CTRLNOI=cn||[];\n  if(!docRpc.error)return docRpc.data||[];\n  /* Compatibilidad durante el despliegue: si aún falta la migración 80,\n     consulta los documentos paginados y filtrados por la obra. */\n  const {data:docs,error:ed}=await fetchAllRows(()=>sb.from('documentos')\n    .select('trabajador_id,categoria,semana,nombre_archivo,created_at')\n    .eq('obra_id',OBRA.id).eq('anulado',false).in('categoria',RECIBO_CATS));\n  if(ed)throw new Error(ed.message);\n  const m=new Map();\n  (docs||[]).filter(d=>normSem(d.semana)===String(n)).forEach(d=>{\n    let x=m.get(d.trabajador_id);if(!x){x={trabajador_id:d.trabajador_id,recibos_pdf:0,cfdi_xml:0,cfdi_total:0,ultimo_documento:d.created_at};m.set(d.trabajador_id,x);}\n    if(String(d.categoria).toUpperCase()==='RECIBO_NOMINA')x.recibos_pdf++;\n    if(String(d.categoria).toUpperCase()==='CFDI_NOMINA'){\n      x.cfdi_xml++;const z=String(d.nombre_archivo||'').match(/\\$\\s*([\\d,]+(?:\\.\\d+)?)/);x.cfdi_total+=z?Number(z[1].replace(/,/g,'')):0;\n    }\n  });\n  return [...m.values()];\n}"};
