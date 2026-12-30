
/* ================== CONFIGURACIÓN ================== */
const CONFIG_URL = "";
const CONFIG_KEY = "";
/* =================================================== */

const DOCS = ["SOLICITUD DE EMPLEO","INE","CONSTANCIA DE SITUACION (RFC)","NSS (documento)","ACTA DE NACIMIENTO","CURP (documento)","COMPROBANTE DE DOMICILIO"];
const BANCOS = {"012":"BBVA","127":"AZTECA","002":"BANAMEX","014":"SANTANDER","072":"BANORTE","021":"HSBC","137":"BANCOPPEL","030":"BAJIO","036":"INBURSA","058":"BANREGIO","044":"SCOTIABANK","646":"STP","722":"MERCADO PAGO","638":"NU MEXICO","661":"KLAR","166":"BANCO DEL BIENESTAR"};
const RX = {curp:/^[A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d$/, rfc:/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{2,3}$/, nss:/^\d{11}$/, clabe:/^\d{18}$/, cp:/^\d{5}$/, tel:/^\d{10}$/, mail:/^[^\s@]+@[^\s@]+\.[^\s@]+$/};
const EMPRESAS=Object.freeze({
  PLATINUM:{codigo:'PLATINUM',corto:'PLATINUM',nombre:'Comercializadora PLATINUM Hidalguense',marca:'P'},
  JIRE:{codigo:'JIRE',corto:'Grupo JIRE',nombre:'Grupo Comercial JIRE S.A. de C.V.',marca:'J'}
});

let sb=null, USER=null, OBRAS=[], OBRA=null, EMPRESA_ACTIVA='PLATINUM', WORKERS=[], CHEQUES=[], DESC=[], DOCSX=[], VAC=[], ACTAS=[], NOM=[], PAGOS=[], PRIMAS=[], CUADS=[], CIERRES=[], CTRLNOI=[], ALTAS_CORTAS=[], FINTRANS=[], VIEW='trab';
let PUEDE_EDITAR_TRABAJADORES=false; // solo presentación; la autorización real sigue en RLS
let PUEDE_CREAR_CHEQUES=false;
let PUEDE_ELIMINAR_CHEQUES=false; // permiso puntual; no convierte al usuario en administrador
let SOLO_CONTRATOS=false;
/* Script 59: diferenciales de proyección, bloques de cheques y control interno
   salarial. SUELDOSINT solo trae filas si el usuario es VIP — lo decide la RLS
   de la base, no la app. */
let DIFS=[], BLOQUES=[], SUELDOSINT=[], ES_VIP=false;
/* Supabase corta cada consulta a 1000 filas. Con cientos de trabajadores y miles
   de recibos/cheques eso deja fuera muchos registros (por eso "solo salían los
   últimos recibos"). fetchAllRows pagina con .range() hasta traerlos TODOS.

   BUG CORREGIDO (2026-09-02) — LAS PÁGINAS SE COMÍAN FILAS.
   Esto paginaba SIN "order by", y ahí está la trampa: PostgreSQL NO garantiza
   que dos consultas con LIMIT/OFFSET devuelvan las filas en el mismo orden si
   no se lo pides. Basta que entre la página 1 y la 2 alguien inserte, o que el
   planeador cambie de recorrido, para que una fila que ya salió en la 1 vuelva
   a salir en la 2 — y entonces OTRA nunca aparece.
   Por eso un acuse quedaba guardado en la base (al volver a subirlo avisaba
   "duplicado", porque esa consulta va dirigida por hash) pero la ficha del
   trabajador decía "sin acuses importados": la fila nunca llegaba a DOCSX.
   Con `order by id` el orden es estable y ninguna página se salta nada. */
/* 2026-12-05 (rendimiento): orden total con desempate por `id` cuando la columna de orden puede repetirse
   (fecha, created_at…); `opciones.desempate=false` lo omite en tablas cuya llave no es `id` (p. ej.
   sueldos_internos por trabajador_id). Ante 57014 la MISMA página se reduce a la mitad; tras 4 páginas
   correctas vuelve a crecer hasta el tamaño pedido, y si el tamaño recuperado vuelve a agotar el tiempo ya no
   crece más en esta lectura (a lo sumo una solicitud fallida extra, nunca un ciclo). */
const FETCH_SIN_DESEMPATE=new Set();
async function fetchAllRows(makeQuery,orden,medirPagina,opciones={}){
  const col=orden||'id',original=Math.max(1,Math.min(1000,Number(opciones.pagina)||1000));
  let CH=original,from=0,all=[],sinOrden=false,seguidas=0,techo=original,crecio=false;
  let desempate=opciones.desempate===false||opciones.desempate===null||col==='id'?null:(opciones.desempate||'id');
  for(;;){
    let q=makeQuery();
    const ruta=typeof q?.url?.pathname==='string'?q.url.pathname:'';
    if(desempate&&FETCH_SIN_DESEMPATE.has(ruta+'|'+col+'|'+desempate))desempate=null;
    if(!sinOrden){q=q.order(col,{ascending:true});if(desempate)q=q.order(desempate,{ascending:true});}
    const inicio=medirPagina?performance.now():0;
    const {data,error}=await q.range(from,from+CH-1);
    medirPagina?.(data,performance.now()-inicio);
    if(error){
      // Reducir la misma página; no avanzar ni aceptar datos parciales como completos.
      if((error.code==='57014'||/statement timeout|canceling statement due to/i.test(error.message||''))&&CH>1){
        CH=Math.max(1,Math.floor(CH/2));seguidas=0;if(crecio)techo=CH;
        continue;
      }
      // Sin columna de desempate: se conserva el orden principal (misma página, sin datos aceptados).
      if(!sinOrden&&desempate&&/column|does not exist|42703/i.test(error.message||'')&&new RegExp('(?:^|[\\s."])'+desempate.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?:["\\s]|$)').test(String(error.message||''))){
        FETCH_SIN_DESEMPATE.add(ruta+'|'+col+'|'+desempate);desempate=null;from=0;all=[];continue;
      }
      // si la tabla no tuviera esa columna, se reintenta sin ordenar en vez de
      // quedarse sin datos (pero entonces sí puede saltarse filas: se avisa)
      if(!sinOrden&&/column|does not exist|42703/i.test(error.message||'')){
        console.warn('fetchAllRows: no se pudo ordenar por "'+col+'"; la paginación puede saltarse filas.');
        sinOrden=true; from=0; all=[]; continue;
      }
      return {data:all,error};
    }
    const filas=data||[];
    for(const fila of filas)all.push(fila);
    if(!data||data.length<CH)break;
    from+=CH;
    if(CH<techo&&++seguidas>=4){CH=Math.min(techo,CH*2);seguidas=0;crecio=true;}
  }
  return {data:all,error:null};
}
let CONTRATISTAS=[]; // v21: control REPSE por contratista — bitácora 100% interna, sin conexión a STPS/SAT/IMSS
let _DASHCHARTS=[]; // v24: instancias de Chart.js del dashboard ejecutivo, para destruir al refiltrar/cerrar
/* Administrador = cuenta activa con rol ADMIN y acceso total en app_usuarios (misma regla que app_es_admin() en la
   base). Se resuelve al abrir sesión; sin respuesta del perfil nadie es administrador. Sólo sirve para MOSTRAR u
   ocultar: la protección real vive en la base. */
let ES_ADMIN=false;
function esAdmin(){return !!USER&&ES_ADMIN;}
/* VIP = acceso total (app_usuarios.full_access en la base). Se resuelve al abrir
   sesión; el administrador siempre lo es. Solo sirve para MOSTRAR u ocultar: lo
   que de verdad protege los datos es la RLS. */
function esVip(){return ES_VIP||esAdmin();}
let PERMISOS_RECHAZADOS=false; // la base contestó que no: no es la conexión
async function cargaPermisos(){
  SOLO_CONTRATOS=USER?.role==='contratos_lectura';
  ES_VIP=false;ES_ADMIN=false;PERMISOS_RECHAZADOS=false;
  PUEDE_EDITAR_TRABAJADORES=false;
  PUEDE_ELIMINAR_CHEQUES=false;PUEDE_CREAR_CHEQUES=false;
  // 2026-12-05: el permiso de eliminar cheques se consulta a la vez que el perfil (antes, después); su respuesta sólo
  // se aplica si el perfil no es de sólo contratos. El perfil contratos_lectura de la sesión no lo consulta.
  const eliminar=SOLO_CONTRATOS?null:Promise.resolve().then(()=>sb.rpc('control_puede_eliminar_cheques')).catch(()=>({data:null,error:{message:'sin respuesta'}}));
  let leido=false;PUEDE_BORRAR=false;
  try{
    // La cuenta de sólo contratos únicamente puede leer estas columnas: con una más, la base rechaza toda la consulta y no entra.
    const {data,error}=await sb.from('app_usuarios').select('full_access,activo,rol,puede_escribir,solo_contratos'+(SOLO_CONTRATOS?'':',puede_eliminar')).eq('user_id',USER.id).limit(1);
    leido=!error&&Array.isArray(data);if(!leido)console.warn('Permisos de la cuenta: '+(error?.message||'sin respuesta'));
    PERMISOS_RECHAZADOS=error?.code==='42501';
    const u=(data||[])[0];
    PUEDE_BORRAR=!!(u&&u.activo!==false&&u.puede_eliminar&&!u.solo_contratos&&!SOLO_CONTRATOS);
    SOLO_CONTRATOS=SOLO_CONTRATOS||!!(u&&u.activo!==false&&u.solo_contratos);
    ES_VIP=!!(u&&u.full_access&&u.activo!==false&&!SOLO_CONTRATOS);
    ES_ADMIN=ES_VIP&&u.rol==='ADMIN';
    PUEDE_EDITAR_TRABAJADORES=!!(u&&u.activo!==false&&u.puede_escribir&&!SOLO_CONTRATOS);
    PUEDE_CREAR_CHEQUES=PUEDE_EDITAR_TRABAJADORES&&u.rol==='CONTADOR';
  }catch(e){ ES_VIP=false;ES_ADMIN=false;PUEDE_EDITAR_TRABAJADORES=false; }
  if(SOLO_CONTRATOS||!eliminar)return leido;
  try{
    const {data,error}=await eliminar;
    PUEDE_ELIMINAR_CHEQUES=!error&&data===true;
  }catch(e){PUEDE_ELIMINAR_CHEQUES=false;}
  return leido; // false: no hubo respuesta (no es lo mismo que no tener permiso)
}
function puedeEliminarCheque(){return !!USER&&(esAdmin()||PUEDE_ELIMINAR_CHEQUES);}
/* Crear y prerregistrar cheques: la base sólo lo acepta de administración o contabilidad. Sirve para no ofrecerlo a quien no puede. */
function puedeCrearCheque(){return !!USER&&(esAdmin()||PUEDE_CREAR_CHEQUES);}
/* «Eliminar registros» en Usuarios y permisos: la base sólo borra renglones a quien lo tiene (o con acceso total). */
let PUEDE_BORRAR=false;
function puedeBorrarRegistros(){return !!USER&&(esVip()||PUEDE_BORRAR);}
function puedeEditarTrabajador(){
  return !!USER&&(esAdmin()||PUEDE_EDITAR_TRABAJADORES);
}
/* SIROC: un centro puede tener varios registros de obra SIROC (IMSS) dentro de la misma nómina NOI (mismo registro
   patronal y periodo; NOI los maneja como departamentos). obras.sirocs = [{clave,nombre,registro,departamento_noi}];
   trabajadores.siroc = clave. No cambian cálculos: sólo agrupan y filtran. */
function sirocsObra(o){const obra=typeof o==='string'?(typeof OBRAS!=='undefined'&&Array.isArray(OBRAS)?OBRAS:[]).find(x=>x.id===o):o;return Array.isArray(obra?.sirocs)?obra.sirocs.filter(s=>s&&s.clave):[];}
function sirocDe(w){return sirocsObra(w?.obra_id).find(s=>s.clave===w?.siroc)||null;}
function sirocEtiqueta(w){const s=sirocDe(w);return s?s.nombre+(s.registro?' · SIROC '+s.registro:''):'';}
/* Previsión social (diferencial) sólo en la proyección para dispersión en los centros configurados
   (config proyeccion_prevision.solo_dispersion): no aparece en la presentación al contratista ni en «Por contratista». */
function previsionSoloDispersion(obraId){const c=(typeof CFGEMP==='object'&&CFGEMP)?CFGEMP.proyeccion_prevision:null;return Array.isArray(c?.solo_dispersion)&&c.solo_dispersion.includes(obraId);}
/* Diferencial vigente de un trabajador en una semana (Bloque 1). */
function difDe(tid,sem){
  const ns=normSem(sem); if(!tid||!ns)return 0;
  const d=(DIFS||[]).find(x=>x.activo!==false&&x.trabajador_id===tid&&String(x.semana)===ns);
  return d?(Number(d.monto)||0):0;
}
/* Sueldos internos de un trabajador (Bloque 2). Vacío si no es VIP. */
function sueldoInternoDe(tid){return (SUELDOSINT||[]).find(x=>x.trabajador_id===tid)||null;}
/* pdf.js puede cargarse con `defer` (después de este paquete): el worker se fija ahora si ya está y, si no, al
   terminar de leer el documento o al cargar la página; pdfjsListo() lo asegura antes de cada uso. */
function pdfjsListo(){
  const lib=typeof window!=='undefined'?window.pdfjsLib:null;
  if(lib?.GlobalWorkerOptions&&!lib.GlobalWorkerOptions.workerSrc)lib.GlobalWorkerOptions.workerSrc='assets/vendor/pdfjs-3.11.174/pdf.worker.min.js';
  return lib||null;
}
pdfjsListo();
if(typeof window!=='undefined'&&typeof window.addEventListener==='function'&&!window.pdfjsLib){
  window.addEventListener('DOMContentLoaded',pdfjsListo,{once:true});window.addEventListener('load',pdfjsListo,{once:true});
}
let SORT={k:'no_trab',asc:true}, CSORT={k:'semana',asc:false};
let lastLocalWrite=0, rtTimer=null;

/* ---------- utilidades ---------- */
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* Texto como argumento de un onclick="f(…)": respeta comillas y apóstrofos. Va sin comillas alrededor:
   onclick="abrir(${argJs(folio)})". */
const argJs=v=>esc(JSON.stringify(String(v??'')));
const fullName=w=>[w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' ').trim();
const money=v=>v==null||v===''?'':Number(v).toLocaleString('es-MX',{minimumFractionDigits:2,maximumFractionDigits:2});
/* FECHA DE LA CIUDAD DE MÉXICO ('AAAA-MM-DD'): única regla de «hoy» y de «qué día fue» en toda la aplicación, sin importar
   la zona horaria del equipo. No uses toISOString().slice(0,10) sobre la hora actual: da la fecha de Greenwich y desde las
   18:00 ya es la de mañana. Acepta un Date o una marca de tiempo con zona (created_at); una fecha escrita se devuelve igual. */
const fechaMexico=(v=new Date())=>typeof v==='string'&&!/^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:?\d\d)$/.test(v)?v.slice(0,10):(fechaMexico.fmt||(fechaMexico.fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}))).format(new Date(v));
const today=()=>fechaMexico();
const fmtD=v=>{if(!v)return'';const s=String(v),[y,m,d]=(s.length>10?fechaMexico(s):s).split('-');return `${d}/${m}/${y}`;};
/* Empresa legal del centro: usa la columna normalizada de Supabase. El respaldo
   por nombre permite abrir el frontend antes de ejecutar la migración 68. */
function empresaDeObra(o){
  const c=String(o&&o.empresa_codigo||'').toUpperCase();
  if(EMPRESAS[c])return c;
  const n=String(o&&o.nombre||'').trim().toUpperCase();
  return (n==='OBRA BANCOMER'||n.includes('JIRE'))?'JIRE':'PLATINUM';
}
function empresaDeTrabajador(w){return empresaDeObra(OBRAS.find(o=>o.id===(w&&w.obra_id))||OBRA);}
function obrasEmpresa(codigo=EMPRESA_ACTIVA){return OBRAS.filter(o=>o.activa!==false&&empresaDeObra(o)===codigo);}
/* Lectura completa por razón social. No reutiliza el padrón parcial del centro.
   Un error o cambio de empresa invalida toda la lectura, nunca autoriza con una lista incompleta. */
async function leerPorEmpresa(tabla,columnas='*',filtro=q=>q){
  const empresa=EMPRESA_ACTIVA,ids=OBRAS.filter(o=>empresaDeObra(o)===empresa).map(o=>o.id);
  if(!ids.length)return {data:[],error:null};
  const r=await fetchAllRows(()=>filtro(sb.from(tabla).select(columnas).in('obra_id',ids)));
  if(empresa!==EMPRESA_ACTIVA)return {data:null,error:{message:'Cambió la empresa durante la consulta. Abre nuevamente esta herramienta.'}};
  return r.error?{data:null,error:r.error}:r;
}
/* v34: fechas en formato DD/MM/AAAA (día primero) para captura y ficha */
const isoADMY=v=>{if(!v)return'';const[y,m,d]=String(v).slice(0,10).split('-');return (y&&m&&d)?`${d}/${m}/${y}`:'';};
const dmyAiso=v=>{const s=String(v||'').trim();const m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);if(!m)return null;
  const d=+m[1],mo=+m[2],y=+m[3];if(mo<1||mo>12||d<1||d>31)return null;
  const iso=`${y}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
  const chk=new Date(iso+'T12:00');if(chk.getUTCFullYear()!==y||chk.getUTCMonth()+1!==mo||chk.getUTCDate()!==d)return null;
  return iso;};
/* autoformato mientras se teclea: inserta las diagonales solo */
function fechaDMYinput(el){let v=el.value.replace(/[^\d]/g,'').slice(0,8);
  if(v.length>4)v=v.slice(0,2)+'/'+v.slice(2,4)+'/'+v.slice(4);
  else if(v.length>2)v=v.slice(0,2)+'/'+v.slice(2);
  el.value=v;
  const iso=dmyAiso(v);const h=$('h-'+el.id.replace(/^f-/,''));
  if(h)h.innerHTML=v.length>=10?(iso?`<span style="color:var(--green)">✔ ${isoADMY(iso)}</span>`:'<span class="bad">Fecha inválida (usa DD/MM/AAAA)</span>'):'Formato: día / mes / año';}
const bankFromClabe=c=>{c=String(c||'').trim();return RX.clabe.test(c)?(BANCOS[c.slice(0,3)]||''):'';};
const edad=(f,n=new Date())=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(f||''))return '';
  const b=new Date(f+'T12:00:00Z');
  if(!Number.isFinite(b.getTime())||b.toISOString().slice(0,10)!==f)return '';
  const e=n.getFullYear()-b.getUTCFullYear()-Number((n.getMonth()+1)*100+n.getDate()<(b.getUTCMonth()+1)*100+b.getUTCDate());
  return e<0?'':e;
};
/* Documentos cumplidos: entregados o que no aplican. Misma regla en la ficha, las alertas, el tablero y el reporte. */
const docsOk=w=>{const d=w.docs||{};return DOCS.filter(k=>d[k]==='ENTREGADO'||d[k]==='NO APLICA').length;};
/* v35: fecha base para ANTIGÜEDAD = reingreso si existe, si no el alta. Al
   reingresar tras una baja, la antigüedad reinicia (misma regla de siempre),
   pero conservamos el alta original y la baja anterior para verlas en la lista. */
const iniAntig=w=>(w&&w.fecha_reingreso)?w.fecha_reingreso:(w?w.fecha_alta:null);
// Registro patronal y prima RT EFECTIVOS: usa los del PROPIO trabajador si los
// trae (override), si no los de la obra. Para casos como los 2 de oficina JIRE
// con registro patronal y prima distintos. NO cambia el neto del trabajador
// (la prima RT es cuota 100% patronal); solo corrige exports IMSS/IDSE y costo.
const rpDe=w=>String((w&&w.registro_patronal&&String(w.registro_patronal).trim())||(OBRA&&OBRA.registro_patronal)||'');
const primaDe=(w,obraPrima)=>{const p=w&&w.prima_rt;return (p!==null&&p!==undefined&&p!=='')?Number(p):(obraPrima!=null&&obraPrima!==''?Number(obraPrima):(OBRA&&OBRA.prima_rt!=null?Number(OBRA.prima_rt):0));};
const tieneRPpropio=w=>!!(w&&((w.registro_patronal&&String(w.registro_patronal).trim())||(w.prima_rt!==null&&w.prima_rt!==undefined&&w.prima_rt!=='')));
const MES=['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE'];
/* Avisos. Los errores se quedan hasta cerrarlos con × (o hasta el siguiente intento); los demás duran según su texto. */
/* accion (opcional): {texto,hacer}; muestra un botón dentro del aviso, p. ej. «Deshacer», y lo deja visible 12 segundos. */
function toast(msg,cls='',accion=null){
  if(cls==='err')msg=textoError(msg);
  const caja=$('toasts'),error=cls==='err',t=document.createElement('div');
  if(cls==='ok'){CAPTURA.guardado();quitarErrores();}
  else if(error)for(const x of [...caja?.querySelectorAll?.('.toast.err')||[]].filter((x,i,l)=>x.dataset?.texto===String(msg)||i<l.length-2))x.remove();
  t.className='toast '+cls;t.textContent=msg;
  if(error&&t.setAttribute){
    t.setAttribute('role','alert');if(t.dataset)t.dataset.texto=String(msg);
    if(t.replaceChildren){const texto=document.createElement('span');texto.textContent=msg;t.replaceChildren(texto);}
    const x=document.createElement('button');x.type='button';x.className='toast-x';x.textContent='×';x.setAttribute?.('aria-label','Cerrar aviso');x.onclick=()=>t.remove();
    t.appendChild?.(x);
  }
  if(accion?.hacer&&t.appendChild){const b=document.createElement('button');b.type='button';b.className='toast-accion';b.textContent=accion.texto||'Deshacer';b.onclick=()=>{t.remove();accion.hacer();};t.appendChild(b);}
  caja.appendChild(t);
  if(!error)setTimeout(()=>t.remove(),accion?.hacer?12000:Math.min(12000,Math.max(4200,String(msg).length*70)));
}
/* Los mensajes propios pasan igual. Lo que llega del servidor o del navegador en inglés, o habla de archivos de instalación,
   se dice en claro y conserva lo que ya decía la pantalla; el texto original queda en la consola para soporte. */
const ERRORES_CLAROS=[
  [/<!doctype html|<html[\s>]/i,'el servidor no está disponible en este momento. Vuelve a intentar en unos minutos.'],
  [/failed to fetch|networkerror|load failed|network request failed|fetch failed/i,'no hay conexión con el servidor. Revisa el internet y vuelve a intentar.'],
  [/no password given|incorrect password|password-protected|input document to .* is encrypted/i,'el archivo tiene contraseña. Guárdalo sin contraseña y vuelve a cargarlo.'],
  [/pdf file is empty|end of data reached/i,'el archivo está vacío. Descárgalo otra vez y vuelve a cargarlo.'],
  [/failed to parse (invalid )?pdf|invalid pdf structure|missing pdf|no pdf header|invalid root reference/i,'el PDF está dañado o incompleto. Revisa que el archivo sea un PDF, descárgalo otra vez y vuelve a cargarlo.'],
  [/unsupported zip|corrupted zip|end of central directory|is not a spreadsheet|unsupported file/i,'el archivo está dañado o no es un Excel. Ábrelo y guárdalo otra vez como Excel antes de cargarlo.'],
  [/statement timeout|request timeout|gateway time-?out|lock timeout|aborted/i,'el servidor tardó demasiado en contestar. Vuelve a intentar en un momento.'],
  [/bad gateway|service unavailable|connection pool|retrying the connection|too many connections|deadlock detected|could not serialize/i,'el servidor está ocupado. Vuelve a intentar en un momento.'],
  [/edge function/i,'el servicio de lectura en línea no contestó. Revisa el internet y vuelve a intentar.'],
  [/maximum allowed size|payload too large|entity too large/i,'el archivo es demasiado grande para el servidor.'],
  [/(object|bucket) not found/i,'ese archivo ya no está en el servidor.'],
  [/jwt expired|invalid jwt|invalid refresh token/i,'tu sesión terminó. Vuelve a iniciar sesión.'],
  [/permission denied/i,'tu usuario no tiene permiso para esto.'],
  [/duplicate key value/i,'ese registro ya existe. Actualiza la pantalla antes de volver a guardarlo.'],
  [/violates foreign key/i,'hay otra información ligada a este registro, o ya no existe. Actualiza la pantalla.'],
  [/violates (check|not-null) constraint|invalid input (syntax|value)|numeric field overflow|out of range|value too long/i,'hay un dato vacío o fuera de rango que el servidor no acepta. Revisa lo capturado.'],
  [/schema cache|does not exist|could not find the|(falta|corre)[^.:]*(script \d+|\.sql)/i,'esta función todavía no está activada en el servidor. Avisa a quien administra el sistema.'],
  [/(multiple|no) (\(or no\) )?rows|single json object/i,'ese registro ya no existe o cambió. Actualiza la pantalla.'],
  [/cannot (read|set) propert|is not (a function|defined|iterable)|unexpected (token|end of)/i,'el programa no pudo terminar esta operación. Vuelve a intentar; si se repite, avisa a quien administra el sistema.']
];
function textoError(e){
  const m=String(e?.message??e??'');
  if(/row-level security/i.test(m)){console.warn(m);return 'No se guardó: tu usuario no tiene permiso para hacer este cambio.';}
  for(const [patron,texto] of ERRORES_CLAROS){
    const x=patron.exec(m);if(!x)continue;
    console.warn(m);
    const antes=(m.slice(0,x.index).match(/^[\s\S]*[.:](?=\s)/)?.[0]||'').replace(/\b\w*(error|exception)\s*:\s*/gi,'').trim();
    return antes?antes+' '+(antes.endsWith('.')?texto[0].toUpperCase()+texto.slice(1):texto):texto[0].toUpperCase()+texto.slice(1);
  }
  return m;
}
/* Fecha tal como se lee: 2026-12-16 → 16/12/2026; con hora, también la hora. El texto que no es fecha queda igual. */
function fechaClara(v){const s=String(v??'');return /^\d{4}-\d\d-\d\dT/.test(s)?fechaHoraMexico(s):s.replace(/\b(\d{4})-(\d\d)-(\d\d)\b/g,'$3/$2/$1');}
/* Periodo en corto: «NOI 24» donde el centro lo tiene documentado; en los demás, «S39». */
function periodoBreve(n,obra){
  try{const p=window.PLATINUM_PERIODOS?.resolver?.(obra||OBRA?.id,{semana:Number(n)});if(p?.numero_noi)return 'NOI '+p.numero_noi;}catch(e){}
  return esClaveQuincenal(Number(n))?'Quincena '+n%100:'S'+n;
}
/* «Quincena NOI 23 · 1 al 15 de diciembre» donde el centro tiene calendario documentado; en los demás, «Semana 39 · 21 al 27 de diciembre». */
function rotuloPeriodo(n,w){
  try{
    // A quien cobra por quincena el 24 es la quincena 24 (16 al 31 de diciembre), no la semana 24 de la obra.
    const R=typeof window!=='undefined'?window.PLATINUM_PERIODOS?.resolver:null,p=(w?.periodo_pago==='QUINCENAL'&&R?.(OBRA?.id,{semana:Number(n),periodicidad:'QUINCENAL'}))||R?.(OBRA?.id,{semana:Number(n)})||null,suyo=w?.id&&typeof periodoPropioDe==='function'?periodoPropioDe(w,'S'+n):null,[d1,d2]=suyo?[suyo.desde,suyo.hasta]:p?[p.desde,p.hasta]:semRange(Number(n));
    const a=new Date(d1+'T12:00'),b=new Date(d2+'T12:00'),mes=x=>MES[x.getMonth()].toLowerCase();
    return `${p?.numero_noi?`${p.periodicidad==='QUINCENAL'?'Quincena':'Semana'} NOI ${p.numero_noi}`:`Semana ${n}`} · ${a.getDate()}${a.getMonth()===b.getMonth()?'':' de '+mes(a)} al ${b.getDate()} de ${mes(b)}`;
  }catch(e){return 'S'+n;}
}
/* Situación de un pago, recibo o cierre en palabras. Una clave nueva se muestra sin guiones bajos. */
const ESTADOS_CLAROS={VSM_UMI:'Veces UMA / VSM',FALTA_COMPROBANTE:'Falta comprobante bancario',PAGO_PARCIAL:'Pago parcial: revisar saldo',BANCO_REGISTRADO:'Transferencia registrada',CHEQUE_REGISTRADO:'Cheque registrado',PAGO_MIXTO_REGISTRADO:'Transferencia y cheque registrados',SIN_IMPORTE:'Importe cero: no exige pago',SIN_SERVICIO:'Sin servicio, en revisión',REVISAR_SIN_SERVICIO:'Revisar caso sin servicio',IMPORTE_POR_VERIFICAR:'Importe por verificar',REGISTRADO_SIN_BASE:'Pago registrado, falta con qué compararlo',REVISAR_FUENTES:'Fuentes en conflicto',SIN_ASIGNAR:'Pago sin trabajador vinculado',DIFERENCIA_REGISTRADA:'Importe distinto del esperado',TRANSFERENCIA_REPORTADA:'Transferencia reportada, falta comprobante',FALTA_RESPALDO_FISCAL:'Falta el recibo timbrado',SIN_XML_O_PDF_TIMBRADO:'Sin XML o PDF timbrado',CONTRADICCION_FISCAL:'Contradicción fiscal',DIFERENCIA_TIMBRADO:'Diferencia con lo timbrado',PREVISION_SOCIAL:'Previsión social',EN_REVISION:'En revisión',SIN_PAGO:'Sin pago',CONCILIADO_BANCO:'Conciliado con banco',DECLARADO_POR_ADMIN:'Declarado por administración',AUTORIZACION_PENDIENTE:'Pendiente de conciliador autorizado',VINCULACION_PENDIENTE:'Vinculación pendiente',CONFIRMACION_PENDIENTE:'Confirmación de cheque pendiente'};
function textoEstado(v){
  const k=String(v??'');if(ESTADOS_CLAROS[k])return ESTADOS_CLAROS[k];
  return /^[A-ZÁÉÍÓÚÑ0-9]+(_[A-ZÁÉÍÓÚÑ0-9]+)+$/.test(k)?k[0]+k.slice(1).toLowerCase().replaceAll('_',' '):k;
}
/* Explicación de una resolución bancaria. El servidor a veces sólo repite la clave («AUTORIZACION PENDIENTE»): eso no explica nada y no se escribe. */
function explicacionBanco(r){
  const x=String(r?.resultado?.explicacion??r?.explicacion??'').trim(),llano=v=>String(v??'').replace(/_/g,' ').toUpperCase();
  return llano(x)===llano(r?.estado)?'':x;
}
/* El mismo caso en los avisos del periodo, donde la clave llega con espacios. Una frase escrita no cambia. */
function avisoClaro(v){const k=String(v??'');return /^[A-ZÁÉÍÓÚÑ]+( [A-ZÁÉÍÓÚÑ]+)+$/.test(k)?textoEstado(k.replace(/ /g,'_')):k;}
function quitarErrores(){for(const x of [...$('toasts')?.querySelectorAll?.('.toast.err')||[]])x.remove();}
/* SEMANA 1 de la empresa = lunes 30 de marzo de 2026 (inicio de obra).
   Si algún día cambia el conteo, solo edita esta fecha. */
const SEMANA1='2026-03-30';
/* Número de semana operativa. La numeración del centro sigue corriendo al cambiar de año (…, 53, 54, 55…): no se reinicia.
   semanaMaxima() es sólo un tope de captura para atrapar errores de dedo (diez años por centro), no un límite del año ISO.
   Las quincenas documentadas desde 2027 usan una clave propia de cuatro cifras (año y quincena: 2701 = 1–15 ene 2027)
   para no confundirse con las semanas corridas. Misma regla que el servidor (semana_valida). */
function semanaMaxima(){return 520;}
function esClaveQuincenal(n){return n>=2701&&n<=9924&&n%100>=1&&n%100<=24;}
function semanaValida(v){const n=typeof v==='number'?v:/^\s*\d+\s*$/.test(String(v??''))?Number(v):NaN;return Number.isInteger(n)&&(n>=1&&n<=semanaMaxima()||esClaveQuincenal(n));}
const LOGO_JIRE="data:image/png;base64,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";
/* v15: cada obra cuenta sus semanas desde SU fecha de inicio (lunes de su SEMANA 1).
   Se llena sola con el primer trabajador registrado; editable con el lápiz ✎ de la obra.
   semana_base (si existe) es el lunes de la semana 1 de la numeración NOI del centro y prevalece sobre fecha_inicio,
   que conserva su uso de inicio de captura (p. ej. VILLAS DE LAS TORRES: semana 1 = 29/12/2025). */
function semanaBaseObra(o){const v=o&&(o.semana_base||o.fecha_inicio);return v?String(v).slice(0,10):SEMANA1;}
/* Ejercicio (año) de la semana n del centro: el de su jueves, igual que el servidor (ejercicio_semana). La semana 53 de un
   centro que empezó el 29/12/2025 (28 dic 2026 – 3 ene 2027) sigue siendo de 2026 y la 54 ya es de 2027; el número no cambia. */
function ejercicioSemana(obra,n){
  const doc=typeof window!=='undefined'?window.PLATINUM_PERIODOS?.lista(obra?.id).filter(p=>p.clase==='ORDINARIO'&&p.periodicidad==='SEMANAL'&&(p.claves_compatibles||[p.semana]).map(Number).includes(Number(n))):[];
  if(doc?.length===1)return Number(doc[0].anio);
  const d=new Date(semanaBaseObra(obra)+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+(Number(n)-1)*7+3);return d.getUTCFullYear();
}
function semBase(){if(typeof window!=='undefined'&&window.PLATINUM_PERIODOS?.estricto(OBRA))throw Error('El calendario NOI de JIRE no se define por el inicio de obra');return semanaBaseObra(typeof OBRA!=='undefined'?OBRA:null);}
function isoWeek(d=new Date()){
  // Una sola resolución por fecha (antes se resolvía hasta tres veces con el mismo resultado).
  const P=typeof window!=='undefined'?window.PLATINUM_PERIODOS:null;
  if(P){const r=P.resolver(OBRA?.id,{fecha:P.fechaLocal(d)});if(r)return r.semana;if(P.estricto(OBRA))return 0;}
  const a=new Date(semBase()+'T12:00');
  const x=new Date(fechaMexico(d)+'T12:00');
  x.setDate(x.getDate()-((x.getDay()+6)%7)); // lunes de esa semana
  return Math.round((x-a)/604800000)+1;
}
/* Semana de la OBRA abierta (cada obra tiene su propia fecha de inicio). Para
   Bienestar coincide con isoWeek(); para Jardines u otras da su semana real.
   Se usa como default en listas de asistencia y proyección de nómina. */
function semObra(){try{const w=isoWeekDe(OBRA,new Date());return w>0?w:isoWeek();}catch(e){return isoWeek();}}
/* Lunes y domingo de la semana en curso (fecha de México), o los días exactos de la nómina de hoy si el centro abierto la
   partió en «Parámetros de nómina». */
function weekBounds(){
  const p=typeof window!=='undefined'&&typeof OBRA!=='undefined'&&OBRA?window.PLATINUM_PERIODOS?.resolver?.(OBRA.id,{fecha:today(),periodicidad:'SEMANAL'}):null;
  if(p?.parametros)return[p.desde,p.hasta];
  const d=new Date(today()+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);const lunes=d.toISOString().slice(0,10);d.setUTCDate(d.getUTCDate()+6);return[lunes,d.toISOString().slice(0,10)];
}
function periodoCorto(n){
  const [d1,d2]=semRange(n);
  const a=new Date(d1+'T12:00'),b=new Date(d2+'T12:00');
  const p=x=>String(x).padStart(2,'0'), M=x=>MES[x.getMonth()].slice(0,3);
  return a.getMonth()===b.getMonth()?`${p(a.getDate())} – ${p(b.getDate())} ${M(b)}`:`${p(a.getDate())} ${M(a)} – ${p(b.getDate())} ${M(b)}`;
}
function rangoTexto(d1,d2){if(!d1||!d2)return'';const a=new Date(d1+'T12:00'),b=new Date(d2+'T12:00');return `DEL ${a.getDate()} DE ${MES[a.getMonth()]} AL ${b.getDate()} DE ${MES[b.getMonth()]} DEL ${b.getFullYear()}`;}
/* v34: al cerrar, restaura el scroll del fondo exactamente donde estaba
   (en celular, position:fixed mueve el scroll a 0; lo devolvemos para que
   NO se vea "movido" todo al salir de una ficha). */
/* Toda ventana se anuncia como diálogo, con su título, y cada etiqueta suelta queda ligada al campo que le sigue. */
function prepararVentana(capa){
  const m=capa?.querySelector?.('.modal');
  if(!m?.setAttribute)return;
  m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');
  const h=m.querySelector('.m-head h2');
  if(h){if(!h.id)h.id='ventana-titulo-'+(++prepararVentana.n);m.setAttribute('aria-labelledby',h.id);}
  ligarEtiquetas(m);
}
prepararVentana.n=0;
function ligarEtiquetas(raiz){
  for(const l of raiz?.querySelectorAll?.('label:not([for])')||[]){
    if(l.querySelector('input,select,textarea'))continue;
    const sig=l.nextElementSibling,c=sig?.matches?.('input,select,textarea')?sig:null;
    if(!c||c.type==='hidden'||c.labels?.length||c.getAttribute('aria-label'))continue;
    if(!c.id)c.id='campo-'+(++prepararVentana.n);
    l.setAttribute('for',c.id);
  }
}
/* Tab no sale de la ventana abierta. */
function encerrarTab(e){
  const capas=$('modals')?.querySelectorAll?.('.overlay'),capa=capas?.[capas.length-1];
  if(!capa||e.defaultPrevented)return;
  const activo=document.activeElement;
  if(activo&&activo!==document.body&&!$('modals').contains(activo))return;
  const lista=[...capa.querySelectorAll('a[href],button,input,select,textarea,summary,[tabindex]')].filter(x=>!x.disabled&&x.tabIndex>=0&&x.type!=='hidden'&&x.getClientRects().length);
  if(!lista.length)return;
  const primero=lista[0],ultimo=lista[lista.length-1],dentro=capa.contains(activo);
  if(!dentro||(e.shiftKey?activo===primero:activo===ultimo)){e.preventDefault();(e.shiftKey?ultimo:primero).focus();}
}
if(typeof document!=='undefined')document.addEventListener?.('keydown',e=>{if(e.key==='Tab')encerrarTab(e);});
/* LA FICHA NO SE PIERDE. Cuando una herramienta sustituye a la ficha del trabajador (contrato, descuento, vacaciones,
   acta, Modificar…), al cerrarla o terminar se vuelve a abrir la misma persona en la misma sección. No vuelve si la
   herramienta llevó a otra pantalla, otro centro u otra ventana. Se guarda en closeModal.ficha. _reabrir en una capa permite volver también a ella. */
function recordarFicha(html){
  const f=window.PLATINUM_FICHA?.estado?.();
  if(/id="ficha-personal"/.test(html)){closeModal.ficha=null;return;}
  const capas=[...$('modals').querySelectorAll?.('.overlay')||[]],ultima=capas[capas.length-1];
  if(!f&&!capas.some(c=>c._reabrir)){if(!capas.length&&!closeModal.ficha?.espera)closeModal.ficha=null;return;}
  closeModal.ficha={...f,obra:OBRA?.id,vista:VIEW,base:capas[0]!==f?.capa&&capas[0]._reabrir||null,cima:capas.length>1&&ultima!==f?.capa&&ultima._reabrir||null};
}
function volverAFicha(){
  const r=closeModal.ficha;if(!r||r.espera)return;
  r.espera=true;
  setTimeout(()=>{
    r.espera=false;
    if(closeModal.ficha!==r||$('modals').querySelector('.overlay'))return;
    closeModal.ficha=null;
    if(OBRA?.id!==r.obra||NAV_STEP!=='trabajadores'||VIEW!==r.vista||NAV_BUSY||NAV_MENU_ACCION||r.id&&!WORKERS.some(w=>w.id===r.id))return;
    r.base?.();
    if(r.id)openDetail(r.id,undefined,{seccion:r.seccion,ids:r.ids,...(r.base?{}:{origen:r.origen})});
    r.cima?.();
  },0);
}
function closeModal(force=false){
  if(!force&&window.PLATINUM_AGUINALDO_UI?.antesCerrar?.()===false)return;
  if(!force&&window.PLATINUM_BAJA?.antesCerrar?.()===false)return;
  if(!force&&window.PLATINUM_FORMATOS_RH?.antesCerrar?.()===false)return;
  if(!force&&window.PLATINUM_ARCHIVO_LIBRE?.antesCerrar?.()===false)return;
  if(!force&&window.PLATINUM_CONTRATOS_FIRMADOS?.antesCerrar?.()===false)return;
  if(!force&&$('ar-recibos')?.dataset.busy==='1')return;
  const formulario=$('worker-form-body');
  if(formulario&&!force){
    if(formulario.dataset.busy==='1')return;
    if(formulario.dataset.dirty==='1'&&!confirm('Hay cambios sin guardar. ¿Cerrar y descartarlos?'))return;
  }
  const volver=typeof window!=='undefined'?window.PLATINUM_FICHA?.antesCerrar?.():null;
  $('modals').innerHTML='';
  document.body.classList.remove('modal-abierto');
  if(window._scrollY!=null){const y=window._scrollY;window._scrollY=null;document.body.style.top='';window.scrollTo(0,y);}
  if(window._pendingRT){const manual=window._pendingRTManual;window._pendingRT=false;window._pendingRTManual=false;if(window._PLATINUM_RT){if(manual)window._PLATINUM_RT.request(true);else window._PLATINUM_RT.resume();}else softRefresh(false);}
  volver?.();
  const foco=closeModal.foco;closeModal.foco=null;
  if(closeModal.ficha){volverAFicha();return;}
  if(foco?.isConnected&&(!document.activeElement||document.activeElement===document.body)&&!$('modals').querySelector?.('.overlay'))foco.focus?.({preventScroll:true});
}
/* CAPTURA SIN GUARDAR. Detecta de forma general si algo escrito en una ventana cambió desde que se abrió: recuerda el
   valor de cada campo la primera vez que se toca y lo compara al cerrar. Sólo la usan los cierres del usuario (fondo,
   Escape, ×, Cancelar, recargar la página); el código que guarda sigue cerrando con closeModal() sin preguntar.
   - Un campo con data-sin-guardar (o dentro de uno) no cuenta, ni los buscadores ni un cambio aislado de semana o periodo.
   - Casillas y listas sólo cuentan si la ventana tiene un botón que guarde; así un reporte no pregunta por sus filtros.
   - data-captura="texto" en una ventana avisa de trabajo que no está en un campo (p. ej. una corrida calculada).
   - El alta, la baja y los formatos ya preguntan por su cuenta dentro de closeModal(). */
const CAPTURA=(()=>{
  const inicial=new WeakMap(),borrador=new WeakSet(),CAMPO='input,select,textarea',PROPIA='#worker-form-body,#bf-flujo,#frh-raiz';
  const GUARDA=/guardar|registrar|confirmar|crear|agregar|añadir|dar de (alta|baja)|expedir|emitir|capturar|presentar|autorizar|asignar|enviar|transferir|vincular|marcar/i;
  const AVISO='Hay información capturada sin guardar. ¿Cerrar y descartarla?';
  let edicion=0,pulsado=0,presionado=null,salir=false;
  const marca=c=>c.type==='checkbox'||c.type==='radio';
  const valor=c=>marca(c)?String(c.checked):c.type==='file'?String(c.files?.length||0):String(c.value??'');
  const original=c=>marca(c)?String(!!c.defaultChecked):c.type==='file'?'0':c.tagName==='SELECT'?String(([...c.options].find(o=>o.defaultSelected)||c.options[0])?.value??''):String(c.defaultValue??'');
  function recuerda(c,leer=valor){
    if(!c?.matches?.(CAMPO)||!c.closest('#modals'))return;
    const grupo=c.type==='radio'&&c.name?[...c.closest('.overlay')?.querySelectorAll('input[type="radio"]')||[]].filter(x=>x.name===c.name):[c];
    for(const x of grupo)if(!inicial.has(x))inicial.set(x,leer(x));
  }
  const contexto=c=>c.type==='search'||/^p[yc]-(d[12]|destino|obra)$|-per$/.test(c.id)||/busc|filtr/i.test([c.id,c.name,c.placeholder,c.getAttribute('aria-label')].join(' '))
    ||c.tagName!=='TEXTAREA'&&/sem(ana)?|period|quinc|mes$|ejerc|anio|orden|pag(ina)?$/i.test(c.id+' '+(c.name||''))&&(c.tagName==='SELECT'||/^(number|date|month|week)$/.test(c.type));
  const cambiado=c=>c.type!=='hidden'&&inicial.has(c)&&valor(c)!==inicial.get(c)&&!c.closest('[data-sin-guardar]')&&!contexto(c);
  /* Texto de la pregunta, o '' si no hay nada que perder. todo=true incluye las ventanas que preguntan por su cuenta. */
  function aviso(raiz,todo=false){
    if(!raiz?.querySelectorAll)return '';
    const propio=[...raiz.querySelectorAll('[data-captura]')].map(x=>x.dataset.captura).find(Boolean);
    if(propio)return propio;
    const capas=raiz.classList?.contains('overlay')?[raiz]:[...raiz.querySelectorAll('.overlay')];
    for(const capa of capas){
      const campos=[...capa.querySelectorAll(CAMPO)].filter(c=>cambiado(c)&&(todo||!c.closest(PROPIA)));
      if(!campos.length)continue;
      if(campos.some(c=>c.tagName==='TEXTAREA')||[...capa.querySelectorAll('button')].some(b=>GUARDA.test(b.textContent)))return AVISO;
    }
    return '';
  }
  function olvida(raiz=$('modals'),menosBorradores=false){
    for(const c of raiz?.querySelectorAll?.(CAMPO)||[])if(inicial.has(c)&&!(menosBorradores&&borrador.has(c)))inicial.set(c,valor(c));
    for(const x of raiz?.querySelectorAll?.('[data-captura]')||[])x.dataset.captura='';
  }
  /* Repone un borrador en una ventana que se volvió a pintar: sigue contando como cambio sin guardar, aunque se guarde otro renglón. */
  function restaurar(c,v){if(!c)return;inicial.set(c,valor(c));borrador.add(c);if(marca(c))c.checked=!!v;else c.value=v;}
  /* Tras un aviso de éxito: si se guardó después de la última edición, lo que está en pantalla ya no es un cambio pendiente. */
  function guardado(){if(edicion&&(pulsado>=edicion||lastLocalWrite>=edicion))olvida($('modals'),true);}
  const hay=()=>!!aviso($('modals'),true)||!!window.PLATINUM_CONCILIADOR?.estaCapturando?.();
  if(typeof document!=='undefined'&&document.addEventListener){
    const control=e=>e.target?.closest?.(CAMPO)||e.target?.closest?.('label')?.control;
    document.addEventListener('pointerdown',e=>{presionado=e.target;recuerda(control(e));},true);
    document.addEventListener('focusin',e=>{recuerda(e.target);if(e.target?.matches?.(CAMPO)&&e.target.closest('#modals')&&!e.target.labels?.length)ligarEtiquetas(e.target.parentElement);},true);
    for(const t of ['input','change'])document.addEventListener(t,e=>{if(!e.target?.closest?.('#modals'))return;recuerda(e.target,original);edicion=Date.now();},true);
    // ×, Cancelar, Cerrar y cualquier botón que cierre la ventana: preguntan antes de ejecutar su acción.
    document.addEventListener('click',async e=>{
      const b=e.target?.closest?.('#modals button,#modals a,#modals [onclick]');
      if(!b||b.classList.contains('overlay'))return;
      const accion=b.getAttribute('onclick')||'',texto=(b.textContent||'').trim();
      if(GUARDA.test(texto)){pulsado=Date.now();quitarErrores();}
      const cierra=/closeModal2?\(/.test(accion)||b.matches('.m-head .x')||/^(×|✕|✖|cerrar|cancelar)$/i.test(texto);
      if(!cierra&&!/^(←\s*)?volver$/i.test(texto))return; // «Volver» sólo se detiene mientras se guarda
      const raiz=/closeModal\(/.test(accion)?$('modals'):b.closest('.overlay'),guardando=capaGuardando(raiz);
      if(guardando){
        e.preventDefault();e.stopImmediatePropagation();
        if(Date.now()-Number(guardando.dataset.guardando)<30000){toast('Se está guardando. Espera la respuesta antes de cerrar.');return;}
        if(!confirm('El guardado lleva más de 30 segundos sin respuesta. Si cierras, revisa después si quedó guardado. ¿Cerrar?'))return;
        delete guardando.dataset.guardando;olvida(raiz);b.click();return;
      }
      const pregunta=cierra&&aviso(raiz);
      if(!pregunta)return;
      e.preventDefault();e.stopImmediatePropagation();
      if(!confirm(pregunta))return;
      olvida(raiz);b.click();
    },true);
  }
  if(typeof window!=='undefined')window.addEventListener?.('beforeunload',e=>{if(!salir&&hay()){e.preventDefault();e.returnValue='';}});
  return Object.freeze({aviso,olvida,restaurar,guardado,hay,enFondo:capa=>!presionado||presionado===capa,permitirSalida:()=>{salir=true;}});
})();
/* Cierre pedido por el usuario (fondo o Escape): sólo pregunta si hay algo capturado sin guardar. */
async function cerrarVentana(anidada=false){
  const capas=$('modals').querySelectorAll('.overlay');
  if(!capas.length)return;
  const raiz=anidada&&capas.length>1?capas[capas.length-1]:$('modals');
  if(capaGuardando(raiz)){toast('Se está guardando. Espera la respuesta antes de cerrar.');return;}
  const pregunta=CAPTURA.aviso(raiz);
  if(pregunta&&!confirm(pregunta))return;
  if(pregunta)CAPTURA.olvida(raiz);
  if(anidada)closeModal2();else closeModal();
}
/* El fondo sólo cierra si la pulsación empezó en el fondo: seleccionar texto y soltar fuera no cierra la ventana. */
function cerrarFondo(capa,anidada=false){if(CAPTURA.enFondo(capa))cerrarVentana(anidada);}
function modal(html,w=''){
  // captura el scroll SOLO al abrir el primer modal (no en modales encadenados,
  // donde el fondo ya está fijo y scrollY valdría 0)
  if(!document.body.classList.contains('modal-abierto')){
    window._scrollY=window.scrollY||window.pageYOffset||0;
    document.body.style.top=`-${window._scrollY}px`;
    document.body.classList.add('modal-abierto');
    closeModal.foco=document.activeElement===document.body?null:document.activeElement||null;
  }
  recordarFicha(html);
  $('modals').innerHTML=`<div class="overlay" onclick="if(event.target===this)cerrarFondo(this)"><div class="modal ${w}">${html}</div></div>`;
  prepararVentana($('modals').lastElementChild);
}
/* modal ANIDADO: se apila SOBRE el modal actual sin destruirlo (para asistentes
   que necesitan leer/escribir campos del formulario de atrás, p. ej. la dirección). */
function modal2(html,w=''){
  const d=document.createElement('div');
  d.className='overlay';
  d.style.zIndex='120';
  d.innerHTML=`<div class="modal ${w}">${html}</div>`;
  d.addEventListener('click',e=>{if(e.target===d)cerrarFondo(d,true);});
  $('modals').appendChild(d);
  prepararVentana(d);
}
function closeModal2(){
  const ov=$('modals').querySelectorAll('.overlay');
  if(ov.length>1){
    if(window.PLATINUM_AGUINALDO_UI?.antesCerrar?.(ov[ov.length-1])===false)return;
    if(window.PLATINUM_BAJA?.antesCerrar?.(ov[ov.length-1])===false)return;
    if(window.PLATINUM_FORMATOS_RH?.antesCerrar?.(ov[ov.length-1])===false)return;
    const ultimo=ov[ov.length-1],volver=window.PLATINUM_FICHA?.antesCerrar(ultimo);
    ultimo.remove();volver?.();
  }
  else closeModal();
}
function markWrite(){lastLocalWrite=Date.now();}

