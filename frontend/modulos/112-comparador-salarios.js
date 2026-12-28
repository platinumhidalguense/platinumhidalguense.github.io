/* ================= COMPARADOR DE SALARIOS (28/12/2026) =================
   Compara, puesto por puesto, lo que se paga hoy con los salarios mínimos profesionales de CONASAMI y con el salario mínimo
   general: cuántos empleados hay, cuánto sube la tabla y cuánto habría que subirle a cada quien, pagando lo que marca la tabla
   o $10, $20 o $30 más. Sólo consulta y simula: aquí no se escribe ningún salario ni SDI. Lo único que se puede guardar es
   qué oficio de la tabla le corresponde a cada puesto (config «conasami_puestos», cuentas con acceso total).
   Los montos son el dato de referencia de esta pantalla. Los cálculos de nómina siguen tomando el salario mínimo de Valores
   fiscales; si allí falta o no coincide, se avisa. */
(function(root){
 'use strict';
 const ANTES=2026,NUEVO=2027,CLAVE='conasami_puestos',EXTRAS=[0,10,20,30];
 const FUENTE='CONASAMI, Tablas de Salarios Mínimos 2026 y 2027 (DOF 09/12/2025 y 21/12/2026), zona del salario mínimo general';
 /* No., oficio, monto diario 2026 y 2027. El renglón 0 es el salario mínimo general: aplica a los puestos sin oficio en la tabla. */
 const TABLA=[
  [0,'Salario mínimo general',315.04,348.12],
  [1,'Albañilería, oficial de',363.44,401.60],
  [2,'Boticas, farmacias y droguerías, dependiente(a) de mostrador en',321.26,354.99],
  [3,'Buldózer y/o traxcavo, operador(a) de',380.74,420.72],
  [4,'Cajero(a) de máquina registradora',326.84,361.16],
  [5,'Cantinero(a) preparador(a) de bebidas',333.52,368.54],
  [6,'Carpintero(a) de obra negra',363.44,401.60],
  [7,'Carpintero(a) en la fabricación y reparación de muebles, oficial',357.45,394.98],
  [8,'Cocinero(a), mayor(a) en restaurantes, fondas y demás establecimientos de preparación y venta de alimentos',368.05,406.70],
  [9,'Colchones, oficial en fabricación y reparación de',336.83,372.20],
  [10,'Colocador(a) de mosaicos y azulejos, oficial',356.19,393.59],
  [11,'Construcción de edificios y casas habitación, yesero(a) en',339.20,374.82],
  [12,'Cortador(a) en talleres y fábricas de manufactura de calzado, oficial',330.31,364.99],
  [13,'Costurero(a) en confección de ropa en talleres o fábricas',326.38,360.65],
  [14,'Costurero(a) en confección de ropa en trabajo a domicilio',334.94,370.11],
  [15,'Chofer acomodador(a) de automóviles en estacionamientos',341.42,377.27],
  [16,'Chofer de camión de carga en general',370.90,409.84],
  [17,'Chofer de camioneta de carga en general',360.39,398.23],
  [18,'Chofer operador(a) de vehículos con grúa',346.67,383.07],
  [19,'Draga, operador(a) de',384.25,424.60],
  [20,'Ebanista en fabricación y reparación de muebles, oficial',362.61,400.68],
  [21,'Electricista instalador(a) y reparador(a) de instalaciones eléctricas, oficial',356.19,393.59],
  [22,'Electricista en la reparación de automóviles y camiones, oficial',359.63,397.39],
  [23,'Electricista reparador(a) de motores y/o generadores en talleres de servicio, oficial',346.67,383.07],
  [24,'Empleado(a) de góndola, anaquel o sección en tienda de autoservicio',320.32,353.95],
  [25,'Encargado(a) de bodega y/o almacén',331.76,366.59],
  [26,'Ferreterías y tlapalerías, dependiente(a) de mostrador en',338.38,373.91],
  [27,'Fogonero(a) de calderas de vapor',349.22,385.89],
  [28,'Gasolinero(a), oficial',326.38,360.65],
  [29,'Herrería, oficial de',351.59,388.51],
  [30,'Hojalatero(a) en la reparación de automóviles y camiones, oficial',357.45,394.98],
  [31,'Jornalero(a) agrícola y/o trabajador(a) del campo',356.16,393.56],
  [32,'Lubricador(a) de automóviles, camiones y otros vehículos de motor',328.83,363.36],
  [33,'Manejador(a) en granja avícola',316.85,350.12],
  [34,'Maquinaria agrícola, operador(a) de',365.24,403.59],
  [35,'Máquinas para madera en general, oficial operador(a) de',349.22,385.89],
  [36,'Mecánico(a) en reparación de automóviles y camiones, oficial',375.35,414.76],
  [37,'Montador(a) en talleres y fábricas de calzado, oficial',330.31,364.99],
  [38,'Peluquero(a) y cultor(a) de belleza',341.42,377.27],
  [39,'Pintor(a) de automóviles y camiones, oficial',351.59,388.51],
  [40,'Pintor(a) de casas, edificios y construcciones en general, oficial',349.22,385.89],
  [41,'Planchador(a) a máquina en tintorerías, lavanderías y establecimientos similares',326.84,361.16],
  [42,'Plomero(a) en instalaciones sanitarias, oficial',349.84,386.57],
  [43,'Radiotécnico(a) reparador(a) de aparatos eléctricos y electrónicos, oficial',362.61,400.68],
  [44,'Recamarero(a) en hoteles, moteles y otros establecimientos de hospedaje',320.32,353.95],
  [45,'Refaccionarias de automóviles y camiones, dependiente(a) de mostrador en',331.76,366.59],
  [46,'Reparador(a) de aparatos eléctricos para el hogar, oficial',345.36,381.62],
  [47,'Reportero(a) en prensa diaria impresa',705.46,779.53],
  [48,'Reportero(a) gráfico(a) en prensa diaria impresa',705.46,779.53],
  [49,'Repostero(a) o pastelero(a)',363.44,401.60],
  [50,'Sastrería en trabajo a domicilio, oficial de',365.24,403.59],
  [51,'Secretario(a) auxiliar',374.60,413.93],
  [52,'Soldador(a) con soplete o con arco eléctrico',359.63,397.39],
  [53,'Tablajero(a) y/o carnicero(a) en mostrador',341.42,377.27],
  [54,'Tapicero(a) de vestiduras de automóviles, oficial',346.67,383.07],
  [55,'Tapicero(a) en reparación de muebles, oficial',346.67,383.07],
  [56,'Trabajador(a) del hogar',342.47,378.43],
  [57,'Trabajo social, técnico(a) en',405.82,448.43],
  [58,'Vaquero(a) ordeñador(a) a máquina',320.32,353.95],
  [59,'Velador(a)',326.38,360.65],
  [60,'Vendedor(a) de piso de aparatos de uso doméstico',334.94,370.11],
  [61,'Zapatero(a) en talleres de reparación de calzado, oficial',330.31,364.99]
 ].map(([no,nombre,antes,nuevo])=>Object.freeze({no,nombre,antes,nuevo})),POR_NO=new Map(TABLA.map(o=>[o.no,o])),GENERAL=TABLA[0];
 /* Oficio de cada puesto nuestro: [No. de la tabla, nota]. En DUDOSOS la tabla no trae el puesto con ese nombre: se propone el que
    mejor describe el trabajo según las definiciones del DOF (resolutivo séptimo) y se cuenta aparte hasta que alguien lo confirme. */
 const DIRECTOS={
  'OFICIAL ALBAÑIL':[1],'OFICIAL CARPINTERO':[6,'Obra negra. Si hace muebles, el oficio es el No. 7.'],'OFICIAL YESERO':[11],'OFICIAL ELECTRICISTA':[21],
  'OFICIAL PLOMERO':[42],'PLOMERO':[42],'OFICIAL PINTOR':[40],'OFICIAL COLOCADOR DE PISO':[10],'SOLDADOR':[52],'ALMACENISTA':[25],'VELADOR':[59],
  'CHOFER DE OBRA':[17,'Camioneta. Si maneja camión de carga, el oficio es el No. 16.']
 };
 const MAQUINA='La tabla trae buldózer y traxcavo (No. 3), que también excavan, nivelan y cargan. La draga es el No. 19 y la grúa el No. 18. Confirma cuál equivale a su máquina.',CAMION='Confirma si maneja camión de carga.';
 const DUDOSOS={
  'OFICIAL FIERRERO':[1,'La tabla no trae «fierrero». La definición oficial de Albañilería (No. 1) incluye armar, cortar y doblar varilla. Si fabrica puertas, ventanas o barandales, es Herrería (No. 29).'],
  'OFICIAL MOLDERO':[6,'La tabla no trae «moldero». Carpintero de obra negra (No. 6) es quien construye las cimbras.'],
  'INSTALADOR DE PUERTAS DE MADERA':[7,'La tabla no trae este puesto. Carpintero de muebles (No. 7) incluye instalar piezas y herrajes. Si no hace ese trabajo, elige el salario mínimo general.'],
  'INSTALADOR DE PUERTAS Y VENTANAS':[29,'La tabla no trae este puesto. Herrería (No. 29) incluye fabricar, reparar y colocar puertas y ventanas. Si no hace ese trabajo, elige el salario mínimo general.'],
  'APLICADOR DE IMPERMEABILIZANTE':[40,'La tabla no trae este puesto. Pintor de construcciones (No. 40) incluye preparar superficies y aplicar sellador o productos similares. Si no hace ese trabajo, elige el salario mínimo general.'],
  'OPERADOR DE EXCAVADORA':[3,MAQUINA],'OPERADOR DE RETROEXCAVADORA':[3,MAQUINA],'OPERADOR DE RETRO':[3,MAQUINA],'OPERADOR DE MAQUINARIA':[3,MAQUINA],'OPERADOR MAQUINARIA':[3,MAQUINA],
  'OPERADOR DE MOTOCONFORMADORA':[3,MAQUINA],'OPERADOR DE VIBROCOMPACTADOR':[3,MAQUINA],'OPERADOR DE VIBROCOMPACTADORA':[3,MAQUINA],'OPERADOR DE MANIPULADOR':[3,MAQUINA],
  'OPERADOR DE TRACTOR':[34,'Tractor agrícola. Si es buldózer, el oficio es el No. 3.'],'OPERADOR DE PIPA DE AGUA':[16,CAMION],'OPERADOR DE TRANSPORTE':[16,CAMION],
  'VIGILANTE':[59,'La tabla trae «velador». Si no vela de noche, elige el salario mínimo general.'],'AUXILIAR ADMINISTRATIVO':[51,'La tabla trae «secretario auxiliar». Si no hace ese trabajo, elige el salario mínimo general.']
 };
 const SIN_OFICIO=['CABO DE OFICIOS','AYUDANTE ALBAÑIL','AYUDANTE FIERRERO','AYUDANTE YESERO','AYUDANTE GENERAL','RESIDENTE','RESIDENTE DE OBRA',
  'PERSONAL DE LIMPIEZA','ADMINISTRATIVO','CONTADOR','ABOGADA','ARQUITECTO','SUBGERENTE','VENTAS','AUXILIAR DE OBRA','DIRECTOR ADMINISTRATIVO','GERENTE DE RECURSOS HUMANOS'];
 const normal=t=>root.PLATINUM_PUESTOS.normal(t),claves=o=>new Map(Object.entries(o).map(([k,v])=>[normal(k),v]));
 let MAPA=null;const mapa=()=>MAPA||(MAPA={directos:claves(DIRECTOS),dudosos:claves(DUDOSOS),general:new Set(SIN_OFICIO.map(normal))});
 const centavos=n=>Math.round((Number(n)+Number.EPSILON)*100)/100,pct=(de,a)=>de>0?(a/de-1)*100:null;
 const suma=(xs,f)=>xs.reduce((s,x)=>s+f(x),0);

 /* ---------- Cálculo ---------- */
 function oficioDe(clave,guardados={}){
  const m=mapa(),propio=m.directos.get(clave)||m.dudosos.get(clave),fijo=Object.hasOwn(guardados,clave)?POR_NO.get(Number(guardados[clave])):null;
  if(fijo)return {oficio:fijo,dudoso:false,nota:''};
  if(propio)return {oficio:POR_NO.get(propio[0]),dudoso:m.dudosos.has(clave),nota:propio[1]||''};
  return {oficio:GENERAL,dudoso:!m.general.has(clave),nota:m.general.has(clave)?'':'Puesto sin oficio asignado: mientras tanto se compara con el salario mínimo general.'};
 }
 /* Nuevo salario = tabla + extra, sin bajar a nadie: quien ya gana más se queda igual. «segura» es quien sube aunque el oficio
    dudoso resulte ser el mínimo general; el resto de un puesto dudoso depende de esa confirmación. */
 function calcular(p,{oficio,dudoso},extra){
  const sd=Number(p.sd)>0?centavos(p.sd):null,piso=dudoso?GENERAL:oficio,meta=centavos(oficio.nuevo+extra);
  if(sd===null)return {...p,sd,extra,nuevo:meta,aumento:null,pct:null,sube:false,debe:false,porConfirmar:false,debajoHoy:false};
  const nuevo=Math.max(sd,meta),aumento=centavos(nuevo-sd);
  return {...p,sd,extra,nuevo,aumento,pct:aumento?pct(sd,nuevo):0,sube:aumento>0,debe:sd<piso.nuevo,porConfirmar:dudoso&&sd>=piso.nuevo&&sd<oficio.nuevo,debajoHoy:sd<piso.antes};
 }
 const rango=xs=>xs.length?[Math.min(...xs),Math.max(...xs)]:null;
 function resumen(ps){
  const suben=ps.filter(p=>p.sube),antes=suma(suben,p=>p.sd),mas=centavos(suma(suben,p=>p.aumento));
  return {n:ps.length,suben:suben.length,deben:ps.filter(p=>p.debe).length,porConfirmar:ps.filter(p=>p.porConfirmar).length,debajoHoy:ps.filter(p=>p.debajoHoy).length,sinSalario:ps.filter(p=>p.sd===null).length,
   dia:mas,semana:centavos(mas*7),pct:antes?pct(antes,antes+mas):0};
 }
 /* personas: [{id,puesto,sd,…}] · extra(id): pesos arriba de la tabla · sinGente: puestos que se comparan con su tabulador. */
 function comparar(personas,{extra=()=>0,guardados={},tabulador={},sinGente=[]}={}){
  const grupos=new Map(),tab=new Map(Object.entries(tabulador||{}).map(([k,v])=>[normal(k),Number(v)||null]));
  const grupo=(puesto,vacio)=>{const texto=String(puesto||'').trim()||vacio,k=normal(texto);if(!grupos.has(k))grupos.set(k,{clave:k,puesto:texto.toUpperCase(),lista:[]});return grupos.get(k);};
  for(const p of personas)grupo(p.puesto,'SIN PUESTO').lista.push(p);
  for(const p of sinGente)if(String(p||'').trim())grupo(p,'');
  const filas=[...grupos.values()].map(g=>{
   const o=oficioDe(g.clave,guardados),ps=g.lista.map(p=>calcular(p,o,extra(p.id))).sort((a,b)=>(a.sd||0)-(b.sd||0)||String(a.nombre||'').localeCompare(String(b.nombre||''),'es'));
   const tb=tab.get(g.clave)||null,base=ps.length?ps:[calcular({id:'p:'+g.clave,sd:tb},o,extra('p:'+g.clave))];
   return {clave:g.clave,puesto:g.puesto,...o,...resumen(ps),personas:ps,tabulador:tb,pagamos:rango(ps.filter(p=>p.sd!==null).map(p=>p.sd)),
    extras:[...new Set(base.map(p=>p.extra))].sort((a,b)=>a-b),nuevos:rango(base.map(p=>p.nuevo)),aumentos:rango(base.filter(p=>p.sube).map(p=>p.pct))};
  }).sort((a,b)=>b.n-a.n||a.puesto.localeCompare(b.puesto,'es'));
  return {filas,total:resumen(filas.flatMap(f=>f.personas))};
 }
 /* La tabla oficial completa, con los empleados y puestos nuestros que caen en cada oficio. */
 function porOficio(filas,marca=f=>f.dudoso?'por confirmar':''){
  return TABLA.map(o=>{const fs=filas.filter(f=>f.oficio.no===o.no&&f.n);return {...o,pct:pct(o.antes,o.nuevo),n:suma(fs,f=>f.n),puestos:fs.map(f=>f.puesto+(marca(f)?' ('+marca(f)+')':''))};});
 }

 /* ---------- Pantalla ---------- */
 const st={turno:0,usuario:null,personas:null,pendientes:[],filtro:'',vista:'puestos',vacios:false,extra:new Map(),abiertos:new Set(),oficio:new Map(),visto:new Map(),res:null,guardando:''};
 const el=id=>document.getElementById(id),pesos=v=>'$'+money(v),por=v=>v==null?'—':v.toFixed(1)+' %';
 const entre=(r,f)=>!r?'—':r[0]===r[1]||f(r[0])===f(r[1])?f(r[0]):f(r[0]).replace(/ %$/,'')+' – '+f(r[1]);
 const plural=(n,uno,varios)=>n.toLocaleString('es-MX')+' '+(n===1?uno:varios);
 const guardados=()=>{const p=CFGEMP[CLAVE]?.puestos;return p&&typeof p==='object'&&!Array.isArray(p)?p:{};};
 /* Una respuesta atrasada nunca sustituye a una revisión más nueva. */
 const ponerGuardados=v=>{if((Number(v?.v)||0)<(Number(CFGEMP[CLAVE]?.v)||0))return;if(v)CFGEMP[CLAVE]=v;else delete CFGEMP[CLAVE];};
 const nombreEmpresa=c=>EMPRESAS[c]?.corto||c,centro=id=>OBRAS.find(o=>o.id===id);
 const vigente=t=>t===st.turno&&el('cmp-root')?.dataset.turno===String(t);
 const extraDe=id=>st.extra.get(id)||0;
 const enFiltro=p=>!st.filtro||(st.filtro.startsWith('E:')?p.empresa===st.filtro.slice(2):p.obra_id===st.filtro);
 const visibles=()=>st.personas.filter(enFiltro);
 const nombreFiltro=()=>!st.filtro?'Todos los centros':st.filtro.startsWith('E:')?'Todo '+nombreEmpresa(st.filtro.slice(2)):centro(st.filtro)?.nombre||'';
 function centrosHtml(){
  const g=new Map();
  for(const o of OBRAS){if(o.activa===false&&!st.personas?.some(p=>p.obra_id===o.id))continue;const e=empresaDeObra(o);if(!g.has(e))g.set(e,[]);g.get(e).push(o);}
  const op=(v,t)=>`<option value="${esc(v)}"${v===st.filtro?' selected':''}>${esc(t)}</option>`;
  return op('','Todos los centros')+[...g].map(([e,os])=>`<optgroup label="${esc(nombreEmpresa(e))}">${op('E:'+e,'Todo '+nombreEmpresa(e))}${os.sort((a,b)=>String(a.nombre).localeCompare(String(b.nombre),'es')).map(o=>op(o.id,o.nombre)).join('')}</optgroup>`).join('');
 }
 function abrir(){
  if(st.usuario!==USER?.id)Object.assign(st,{usuario:USER?.id,filtro:'',vista:'puestos',vacios:false,extra:new Map(),abiertos:new Set(),oficio:new Map(),visto:new Map()});
  const chip=(grupo,v,t,on)=>`<label><input type="radio" name="${grupo}" value="${v}"${on?' checked':''}> ${t}</label>`;
  modal(`<div class="m-head"><h2>Comparador de salarios ${ANTES} → ${NUEVO}</h2><span class="idse-contexto">CONASAMI · zona del salario mínimo general · montos por día</span><button type="button" class="x" aria-label="Cerrar" onclick="closeModal()">×</button></div>
   <div class="m-body" id="cmp-root" data-sin-guardar>
    <div class="idse-filtros cmp-filtros">
     <div class="idse-filtro-semana"><label for="cmp-centro">Centro</label><select id="cmp-centro" disabled>${centrosHtml()}</select></div>
     <fieldset class="idse-filtro-tipo" id="cmp-ver" disabled><legend>Ver</legend>${chip('cmp-vista','puestos','Nuestros puestos',st.vista==='puestos')}${chip('cmp-vista','tabla','Tabla CONASAMI',st.vista==='tabla')}</fieldset>
     <fieldset class="idse-filtro-tipo" id="cmp-arriba" disabled><legend>Pagar arriba de la tabla, a todos</legend>${EXTRAS.map(x=>chip('cmp-extra',x,x?'+$'+x:'Lo que marca',false)).join('')}</fieldset>
     <div class="idse-generar"><button type="button" class="btn dark" id="cmp-excel" disabled>⬇ Excel</button></div>
    </div>
    <p class="idse-nota" id="cmp-ayuda">Para subir sólo a algunos, elige el monto en su puesto, o abre el puesto y elígelo por persona. Quien ya gana más se queda igual.</p>
    <p id="cmp-estado" class="idse-estado" role="status" aria-live="polite">Consultando empleados activos…</p>
    <div class="stats cmp-stats" id="cmp-stats"></div>
    <div id="cmp-avisos" class="idse-avisos"></div>
    <div class="tbl-card idse-tabla" id="cmp-tabla" tabindex="0" aria-label="Comparación de salarios"></div>
   </div>
   <div class="m-foot"><span class="fhint cmp-pie">Es una simulación: no cambia ningún salario. Fuente: ${FUENTE}.</span><button type="button" class="btn" onclick="closeModal()">Cerrar</button></div>`,'xl idse-modal');
  const raiz=el('cmp-root');
  raiz.onchange=cambio;raiz.onclick=clic;el('cmp-excel').onclick=()=>exportar();
  return cargar();
 }
 async function cargar(){
  const t=++st.turno;el('cmp-root').dataset.turno=String(t);st.personas=null;
  const leerOficios=async()=>sb.from('config').select('valor').eq('clave',CLAVE).maybeSingle();
  const [r,g]=await Promise.all([fetchAllRows(()=>sb.from('trabajadores').select('id,obra_id,no_trab,primer_apellido,segundo_apellido,nombres,puesto,sd,estatus').eq('eliminado',false).in('estatus',['ACTIVO','PENDIENTE']),'id'),leerOficios()]).catch(error=>[{error},{}]);
  if(!vigente(t))return;
  if(r.error||g.error){const e=el('cmp-estado');e.setAttribute('role','alert');e.innerHTML='No se pudo consultar: '+esc(textoError(r.error||g.error))+' <button type="button" class="btn" data-cmp="reintentar">Reintentar</button>';return;}
  ponerGuardados(g.data?.valor);
  const datos=r.data.map(w=>({id:w.id,obra_id:w.obra_id,no:w.no_trab,nombre:fullName(w),puesto:w.puesto,sd:w.sd,estatus:w.estatus,centro:centro(w.obra_id)?.nombre||'',empresa:empresaDeObra(centro(w.obra_id))}));
  st.personas=datos.filter(p=>p.estatus==='ACTIVO');st.pendientes=datos.filter(p=>p.estatus!=='ACTIVO');
  if(st.filtro&&!st.filtro.startsWith('E:')&&!centro(st.filtro))st.filtro='';
  el('cmp-centro').innerHTML=centrosHtml();
  for(const id of ['cmp-centro','cmp-excel','cmp-ver','cmp-arriba'])el(id).disabled=false;
  el('cmp-estado').classList.add('idse-oculto');
  pintar();
 }
 const oficios=()=>({...guardados(),...Object.fromEntries(st.oficio)});
 const comparacion=ps=>comparar(ps,{extra:extraDe,guardados:oficios(),tabulador:CFGEMP.tabulador,sinGente:st.vacios?puestosCatalogo():[]});
 const puestosCatalogo=()=>[...catalogoPuestos(),...Object.keys(CFGEMP.tabulador||{})];
 /* Oficio elegido en esta pantalla que todavía no se guarda: los demás no lo ven. */
 const sinGuardar=f=>{if(!st.oficio.has(f.clave))return false;const a=oficioDe(f.clave,guardados());return a.dudoso||a.oficio.no!==f.oficio.no;};
 /* Lo elegido que ya coincide con lo guardado deja de ser una elección propia. */
 const limpiar=()=>{for(const [k,no] of [...st.oficio])if(k!==st.guardando&&!sinGuardar({clave:k,oficio:POR_NO.get(no)||GENERAL})){st.oficio.delete(k);st.visto.delete(k);}};
 const marcaDe=f=>f.dudoso?'por confirmar':sinGuardar(f)?'sin guardar':'';
 const sinDato=f=>f.n?f.sinSalario===f.n:!f.tabulador;
 function pintar(){
  const foco=document.activeElement?.dataset?.cmpFoco,caja=el('cmp-tabla'),y=caja.scrollTop;
  limpiar();st.res=comparacion(visibles());
  const ids=[...visibles().map(p=>p.id),...st.res.filas.filter(f=>!f.n).map(f=>'p:'+f.clave)],usados=new Set(ids.map(extraDe));
  for(const r of document.querySelectorAll('input[name="cmp-extra"]'))r.checked=usados.size===1&&usados.has(Number(r.value));
  el('cmp-arriba').hidden=el('cmp-ayuda').hidden=st.vista!=='puestos';
  pintarTotales();pintarAvisos();
  caja.innerHTML=st.vista==='puestos'?tablaPuestos():tablaOficial();
  caja.scrollTop=y;
  const control=k=>caja.querySelector(`[data-cmp-foco="${CSS.escape(k)}"]`);
  if(foco)(control(foco)||control(foco.replace(/^g:/,'o:')))?.focus({preventScroll:true}); // al guardar, el botón desaparece: queda en su lista
 }
 /* Con la lista de oficio en uso se rehace todo menos las listas: así se puede teclear el número completo o dejarla abierta. */
 function refrescar(){
  if(document.activeElement?.dataset?.cmp!=='oficio')return pintar();
  limpiar();st.res=comparacion(visibles());
  for(const b of document.querySelectorAll('#cmp-tabla button[data-cmp="abrir"]')){
   const f=fila(b.dataset.clave),tr=b.closest('tr'),d=tr.nextElementSibling;
   if(d?.matches('.cmp-detalle')){
    const l=d.querySelector('[data-cmp="oficio"]'),v=String(f.oficio.no);if(l.value!==v)l.value=v;
    d.querySelector('.cmp-guardar').innerHTML=botonGuardar(f);d.querySelector('.cmp-resto').innerHTML=personasHtml(f);
   }
   tr.outerHTML=renglon(f);
  }
  document.querySelector('#cmp-tabla .cmp-notas').innerHTML=notas();
  pintarTotales();
 }
 function pintarTotales(){
  const t=st.res.total,dato=(n,l,c='')=>`<div class="stat ${c}"><div class="n">${n}</div><div class="l">${l}</div></div>`;
  el('cmp-stats').innerHTML=dato(t.n.toLocaleString('es-MX'),'Empleados activos')
   +dato(t.deben,'Deben subir en '+NUEVO,t.deben?'r':'')
   +(t.porConfirmar?dato(t.porConfirmar,'Más si se confirma su oficio','a'):'')
   +dato(por(t.pct),'Aumento promedio · '+t.suben+(t.suben===1?' sube':' suben'),'b')
   +dato(pesos(t.semana),'Más por semana, sólo salario')
   +(today()<NUEVO+'-01-01'&&t.debajoHoy?dato(t.debajoHoy,'Hoy bajo la tabla '+ANTES,'r'):'');
  el('cmp-estado').textContent=`${nombreFiltro()}: ${plural(t.n,'empleado activo','empleados activos')}; suben ${t.suben}, aumento promedio ${por(t.pct)}.`;
 }
 function pintarAvisos(){
  const av=[],sm=vigenciaFiscal('SM_GENERAL',NUEVO+'-01-01');
  const abrirVF=' <button type="button" class="btn" data-cmp="valores">Abrir Valores fiscales</button>';
  if(!sm)av.push(`Falta capturar el salario mínimo ${NUEVO} (${pesos(GENERAL.nuevo)}) en <strong>Valores fiscales</strong>. Sin él, desde el 1 de enero se detienen bajas, aguinaldo y horas extra.`+abrirVF);
  else if(centavos(sm.valor)!==GENERAL.nuevo)av.push(`El salario mínimo ${NUEVO} capturado en <strong>Valores fiscales</strong> es ${pesos(sm.valor)} y la tabla oficial marca ${pesos(GENERAL.nuevo)}. Revísalo.`+abrirVF);
  el('cmp-avisos').innerHTML=av.map(x=>'<p class="idse-aviso" role="note">'+x+'</p>').join('');
 }
 function notas(){
  const nota=[],dudosos=st.res.filas.filter(f=>f.dudoso&&f.n),pend=st.pendientes.filter(enFiltro);
  if(dudosos.length)nota.push(`<strong>Por confirmar:</strong> ${esc(dudosos.map(f=>f.puesto+' ('+f.n+')').join(', '))}. Abre el puesto y elige su oficio.`);
  const propios=st.res.filas.filter(sinGuardar);if(propios.length)nota.push(`<strong>Oficio sin guardar:</strong> ${esc(propios.map(f=>f.puesto).join(', '))}. Sólo tú lo ves así.`);
  if(st.res.total.sinSalario)nota.push(plural(st.res.total.sinSalario,'empleado no tiene salario diario capturado y no entra','empleados no tienen salario diario capturado y no entran')+' en el cálculo.');
  if(pend.length){const bajos=comparacion(pend).total,n=bajos.deben+bajos.porConfirmar;nota.push(`${pend.length===1?'No se cuenta':'No se cuentan'} ${plural(pend.length,'alta pendiente','altas pendientes')}${n?'; '+plural(n,'entraría','entrarían')+' con menos de lo que marca la tabla '+NUEVO:''}.`);}
  return nota.map(x=>'<p class="idse-nota">'+x+'</p>').join('');
 }
 const opcionesExtra=xs=>(xs.length>1?'<option value="" selected>Varios</option>':'')+EXTRAS.map(x=>`<option value="${x}"${xs.length===1&&xs[0]===x?' selected':''}>${x?'+$'+x:'Lo que marca'}</option>`).join('');
 const nombreOficio=o=>o.no?o.nombre+' (No. '+o.no+')':o.nombre;
 function tablaPuestos(){
  const cols=['Puesto','Empleados','Pagamos hoy','Tabla '+ANTES,'Tabla '+NUEVO,'Aumento de la tabla','Arriba de la tabla','Nuevo salario','Nuestro aumento','Suben'];
  const num=[1,2,3,4,5,7,8,9];
  return `<table class="idse cmp"><thead><tr>${cols.map((c,i)=>`<th scope="col"${num.includes(i)?' class="idse-num"':''}>${c}</th>`).join('')}</tr></thead><tbody>${st.res.filas.map(filaPuesto).join('')||`<tr><td colspan="${cols.length}"><div class="empty">No hay empleados activos en este centro.</div></td></tr>`}</tbody></table>
   <label class="cmp-vacios"><input type="checkbox" id="cmp-vacios" data-cmp-foco="vacios"${st.vacios?' checked':''}> Incluir los puestos del catálogo sin empleados, con su tabulador</label>`+'<div class="cmp-notas">'+notas()+'</div>';
 }
 const filaPuesto=f=>renglon(f)+(st.abiertos.has(f.clave)?detalle(f):'');
 function renglon(f){
  const abierto=st.abiertos.has(f.clave),k=esc(f.clave),o=f.oficio;
  const hoy=f.n?entre(f.pagamos,pesos):f.tabulador?pesos(f.tabulador)+' <small>tabulador</small>':'—';
  const sube=f.aumentos?entre(f.aumentos,por):sinDato(f)?'—':'Ya cumple',marca=marcaDe(f);
  return `<tr class="${marca?'cmp-dudoso':''}"><td class="cmp-celda"><button type="button" class="cmp-puesto" data-cmp="abrir" data-clave="${k}" data-cmp-foco="a:${k}" aria-expanded="${abierto}">${esc(f.puesto)}</button> <small>${esc(nombreOficio(o))}${marca?' · <b>'+marca+'</b>':''}</small></td>
   <td class="idse-num"><b>${f.n}</b></td><td class="idse-num">${hoy}</td><td class="idse-num">${pesos(o.antes)}</td><td class="idse-num">${pesos(o.nuevo)}</td><td class="idse-num">${por(pct(o.antes,o.nuevo))}</td>
   <td class="idse-control"><select data-cmp="puesto" data-clave="${k}" data-cmp-foco="x:${k}" aria-label="Arriba de la tabla para ${esc(f.puesto)}">${opcionesExtra(f.extras)}</select></td>
   <td class="idse-num"><b>${entre(f.nuevos,pesos)}</b></td><td class="idse-num${f.aumentos?' cmp-sube':''}">${sube}</td><td class="idse-num">${f.n?f.suben+' de '+f.n:'—'}</td></tr>`;
 }
 function detalle(f){
  const k=esc(f.clave),ref='cmp-of-'+f.clave.replace(/[^A-Z0-9]+/g,'-');
  return `<tr class="cmp-detalle"><td colspan="10"><div class="cmp-oficio"><label for="${ref}">Oficio de la tabla</label><select id="${ref}" data-cmp="oficio" data-clave="${k}" data-cmp-foco="o:${k}">${TABLA.map(x=>`<option value="${x.no}"${x.no===f.oficio.no?' selected':''}>${x.no?x.no+'. ':''}${esc(x.nombre)} · ${pesos(x.nuevo)}</option>`).join('')}</select><span class="cmp-guardar">${botonGuardar(f)}</span></div><div class="cmp-resto">${personasHtml(f)}</div></td></tr>`;
 }
 function botonGuardar(f){
  const k=esc(f.clave),propuesto=sinGuardar(f);if(!f.dudoso&&!propuesto)return '';
  if(typeof esVip!=='function'||!esVip())return '<span class="fhint">Cambia sólo lo que ves tú. Para guardarlo se necesita una cuenta con acceso total.</span>';
  return `<button type="button" class="btn dark" data-cmp="guardar" data-clave="${k}" data-cmp-foco="g:${k}"${st.guardando?' aria-disabled="true"':''}>${st.guardando===f.clave?'Guardando…':propuesto?'Guardar oficio':'Confirmar oficio'}</button>`;
 }
 function personasHtml(f){
  const o=f.oficio,bajo=f.tabulador&&f.tabulador<o.nuevo;
  const filas=f.personas.map(p=>`<tr><td>${esc(p.no??'—')}</td><td>${esc(p.nombre)}</td><td>${esc(p.centro)}</td><td class="idse-num${p.sd===null?' idse-falta':''}">${p.sd===null?'Sin salario':pesos(p.sd)}</td>
   <td class="idse-control"><select data-cmp="persona" data-id="${esc(p.id)}" data-cmp-foco="i:${esc(p.id)}" aria-label="Arriba de la tabla para ${esc(p.nombre)}">${opcionesExtra([p.extra])}</select></td>
   <td class="idse-num"><b>${pesos(p.nuevo)}</b></td><td class="idse-num">${p.aumento?'+'+pesos(p.aumento):'—'}</td><td class="idse-num${p.sube?' cmp-sube':''}">${p.sube?por(p.pct):p.sd===null?'—':'Ya cumple'}</td></tr>`).join('');
  return `${f.nota?`<p class="idse-nota">${esc(f.nota)}</p>`:''}${f.tabulador?`<p class="idse-nota">Tabulador para altas nuevas: <strong>${pesos(f.tabulador)}</strong>${bajo?`, menos que los ${pesos(o.nuevo)} de la tabla ${NUEVO}.`:', cumple con la tabla '+NUEVO+'.'}</p>`:''}
   ${filas?`<table class="idse"><thead><tr><th scope="col">No.</th><th scope="col">Empleado</th><th scope="col">Centro</th><th scope="col" class="idse-num">Pagamos hoy</th><th scope="col">Arriba de la tabla</th><th scope="col" class="idse-num">Nuevo salario</th><th scope="col" class="idse-num">Aumento</th><th scope="col" class="idse-num">%</th></tr></thead><tbody>${filas}</tbody></table>`:'<p class="idse-nota">Sin empleados activos en este puesto.</p>'}`;
 }
 function tablaOficial(){
  return `<table class="idse cmp"><thead><tr><th scope="col" class="idse-num">No.</th><th scope="col">Oficio de la tabla</th><th scope="col" class="idse-num">${ANTES}</th><th scope="col" class="idse-num">${NUEVO}</th><th scope="col" class="idse-num">Aumento</th><th scope="col" class="idse-num">Nuestros empleados</th><th scope="col">Nuestros puestos</th></tr></thead><tbody>${porOficio(st.res.filas,marcaDe).map(o=>`<tr class="${o.n?'cmp-usado':''}"><td class="idse-num">${o.no||'—'}</td><td class="cmp-celda">${esc(o.nombre)}</td><td class="idse-num">${pesos(o.antes)}</td><td class="idse-num"><b>${pesos(o.nuevo)}</b></td><td class="idse-num">${por(o.pct)}</td><td class="idse-num">${o.n?'<b>'+o.n+'</b>':'—'}</td><td class="cmp-celda">${esc(o.puestos.join(', '))}</td></tr>`).join('')}</tbody></table>`;
 }
 const fila=clave=>st.res.filas.find(f=>f.clave===clave);
 const poner=(ids,x)=>{for(const id of ids)if(x)st.extra.set(id,x);else st.extra.delete(id);};
 function cambio(e){
  const x=e.target,d=x.dataset;if(!st.personas)return;
  if(x.id==='cmp-centro'){st.filtro=x.value;el('cmp-tabla').scrollTop=0;}
  else if(x.name==='cmp-vista'){st.vista=x.value;el('cmp-tabla').scrollTop=0;}
  else if(x.id==='cmp-vacios')st.vacios=x.checked;
  else if(x.name==='cmp-extra')poner([...visibles().map(p=>p.id),...(st.vacios||!st.filtro?puestosCatalogo():[]).map(p=>'p:'+normal(p))],Number(x.value));
  else if(d.cmp==='puesto'){if(x.value==='')return;const f=fila(d.clave);poner(f.n?f.personas.map(p=>p.id):['p:'+f.clave],Number(x.value));}
  else if(d.cmp==='persona')poner([d.id],Number(x.value));
  else if(d.cmp==='oficio'){
   if(!st.oficio.has(d.clave))st.visto.set(d.clave,guardados()[d.clave]); // lo que había al elegir, para no pisar lo que otra persona guarde después
   st.oficio.set(d.clave,Number(x.value));return refrescar();
  }
  else return;
  pintar();
 }
 function clic(e){
  const b=e.target.closest?.('button[data-cmp]');if(!b)return;
  if(b.dataset.cmp==='reintentar')return abrir();
  if(b.dataset.cmp==='valores')return openValoresFiscales();
  if(b.dataset.cmp==='abrir'){const k=b.dataset.clave;if(!st.abiertos.delete(k))st.abiertos.add(k);return pintar();}
  if(b.dataset.cmp==='guardar')return guardarOficio(b);
 }
 /* Guarda el oficio de un puesto sobre lo más reciente: el número de revisión evita borrar lo que otra persona acaba de guardar. */
 async function guardarOficio(b){
  if(st.guardando)return;
  const clave=b.dataset.clave,no=fila(clave).oficio.no,visto=st.oficio.has(clave)?st.visto.get(clave):guardados()[clave];
  st.guardando=clave;pintar();
  try{
   const a=await sb.from('config').select('valor').eq('clave',CLAVE).maybeSingle();if(a.error)throw a.error;
   const antes=a.data?.valor,otro=antes?.puestos?.[clave];
   if(otro!==undefined&&Number(otro)!==no&&otro!==visto){
    ponerGuardados(antes);st.visto.set(clave,otro);
    throw Error('Otra persona ya le asignó «'+nombreOficio(POR_NO.get(Number(otro))||GENERAL)+'». Si aun así quieres cambiarlo, elige el oficio y vuelve a guardar.');
   }
   const rev=Number(antes?.v)||0,valor={v:rev+1,puestos:{...antes?.puestos,[clave]:no}};
   const r=a.data?await sb.from('config').update({valor}).eq('clave',CLAVE).eq('valor->>v',String(rev)).select('clave'):await sb.from('config').insert({clave:CLAVE,valor}).select('clave');
   if(r.error&&r.error.code!=='23505')throw r.error;
   if(r.error||!r.data?.length)throw Error('Otra persona guardó un oficio al mismo tiempo. Vuelve a guardar.');
   ponerGuardados(valor);if(st.oficio.get(clave)===no)st.oficio.delete(clave);else st.visto.set(clave,no);
   toast('Oficio guardado. No cambió ningún salario.','ok');
  }catch(x){toast(textoError(x),'err');}
  st.guardando='';if(el('cmp-tabla')&&st.personas)refrescar();
 }

 /* ---------- Excel ---------- */
 function libro(){
  const X=XLSX,wb=X.utils.book_new(),res=st.res,filtro=nombreFiltro(),P={...ST.cellC,numFmt:'0.0%'},TP={...ST.total,numFmt:'0.0%'},f1=v=>v==null?'':v/100;
  const hoja=(nombre,titulo,enc,filas,estilos,anchos,pie)=>{
   const rows=[[titulo],[`${filtro} · Montos por día · ${FUENTE} · Consultado ${fechaHoraMexico()}`],enc,...filas],styles=[ST.title,[ST.sub],ST.head,...filas.map(()=>estilos)];
   if(pie){rows.push(pie.valores);styles.push(pie.estilos);}
   const fin=enc.length-1,ws=buildSheet(rows,styles,anchos,[{s:{r:0,c:0},e:{r:0,c:fin}},{s:{r:1,c:0},e:{r:1,c:fin}}],[{hpt:26},{hpt:16},{hpt:30}]);
   ws['!autofilter']={ref:X.utils.encode_range({s:{r:2,c:0},e:{r:2+filas.length,c:fin}})};X.utils.book_append_sheet(wb,ws,nombre);
  };
  const arriba=xs=>xs.length===1?xs[0]:'VARIOS',M=ST.money,C=ST.cellC,L=ST.cell,t=res.total;
  hoja('Comparativo',`COMPARADOR DE SALARIOS ${ANTES} → ${NUEVO} (SIMULACIÓN)`,['PUESTO','OFICIO CONASAMI','EMPLEADOS','PAGAMOS HOY MÍN.','PAGAMOS HOY MÁX.','TABULADOR','TABLA '+ANTES,'TABLA '+NUEVO,'AUMENTO DE LA TABLA','ARRIBA DE LA TABLA','NUEVO SALARIO MÍN.','NUEVO SALARIO MÁX.','NUESTRO AUMENTO MÍN.','NUESTRO AUMENTO MÁX.','SUBEN','MÁS POR SEMANA','NOTA'],
   res.filas.map(f=>[f.puesto,nombreOficio(f.oficio),f.n,f.pagamos?.[0]??'',f.pagamos?.[1]??'',f.tabulador??'',f.oficio.antes,f.oficio.nuevo,f1(pct(f.oficio.antes,f.oficio.nuevo)),arriba(f.extras),f.nuevos[0],f.nuevos[1],...[0,1].map(i=>sinDato(f)?'':f1(f.aumentos?.[i]??0)),f.suben,f.semana,f.dudoso?'POR CONFIRMAR. '+f.nota:sinGuardar(f)?'OFICIO SIN GUARDAR':f.nota]),
   [L,L,C,M,M,M,M,M,P,C,M,M,P,P,C,M,L],[32,44,11,12,12,12,12,12,10,11,12,12,10,10,9,14,60],
   {valores:['TOTAL','',t.n,'','','','','','','','','','PROMEDIO',f1(t.pct),t.suben,t.semana,''],estilos:Array.from({length:17},(_,i)=>i===13?TP:i===15?ST.totalMoney:ST.total)});
  const ps=res.filas.flatMap(f=>f.personas.map(p=>({...p,f})));
  hoja('Empleados','AUMENTO POR EMPLEADO (SIMULACIÓN)',['EMPRESA','CENTRO','NO. TRAB.','NOMBRE COMPLETO','PUESTO','OFICIO CONASAMI','PAGAMOS HOY','TABLA '+NUEVO,'ARRIBA DE LA TABLA','NUEVO SALARIO','AUMENTO','AUMENTO %','¿SUBE?','NOTA'],
   ps.map(p=>[nombreEmpresa(p.empresa),p.centro,p.no??'',p.nombre,p.f.puesto,nombreOficio(p.f.oficio),p.sd??'',p.f.oficio.nuevo,p.extra,p.nuevo,p.aumento??'',f1(p.pct),p.sd===null?'SIN SALARIO':p.sube?'SÍ':'NO',p.f.dudoso?'OFICIO POR CONFIRMAR':sinGuardar(p.f)?'OFICIO SIN GUARDAR':'']),
   [L,L,C,L,L,L,M,M,C,M,M,P,C,L],[14,28,10,38,30,44,12,12,11,12,12,10,12,24]);
  hoja('Tabla CONASAMI',`SALARIOS MÍNIMOS ${ANTES} Y ${NUEVO}`,['NO.','OFICIO',String(ANTES),String(NUEVO),'AUMENTO','NUESTROS EMPLEADOS','NUESTROS PUESTOS'],
   porOficio(res.filas,marcaDe).map(o=>[o.no||'',o.nombre,o.antes,o.nuevo,f1(o.pct),o.n,o.puestos.join(', ')]),[C,L,M,M,P,C,L],[7,70,12,12,10,13,60]);
  const emp=st.filtro.startsWith('E:')?st.filtro.slice(2):st.filtro?empresaDeObra(centro(st.filtro)):'';
  if(emp)wb.__empresaPorHoja=Object.fromEntries(wb.SheetNames.map(k=>[k,emp])); // logo y razón social del centro elegido, no del abierto
  const ids=[...new Set(ps.map(p=>p.obra_id))]; // sin empleados, el registro lleva los centros elegidos y no el abierto
  wb.__auditObraIds=ids.length?ids:OBRAS.filter(o=>!st.filtro||(st.filtro.startsWith('E:')?empresaDeObra(o)===emp:o.id===st.filtro)).map(o=>o.id);
  return wb;
 }
 async function exportar(){
  const b=el('cmp-excel');if(!st.personas||b.disabled)return;const foco=document.activeElement===b;b.disabled=true;
  try{await dl(libro(),`COMPARADOR_SALARIOS_${NUEVO}_${normal(nombreFiltro()).replace(/[^A-Z0-9]+/g,'_').slice(0,30)}_${today()}.xlsx`);toast('Excel generado.','ok');}
  catch(x){toast(textoError(x),'err');}finally{if(b.isConnected){b.disabled=false;if(foco&&document.activeElement===document.body)b.focus();}}
 }
 root.PLATINUM_COMPARADOR=Object.freeze({abrir,comparar,porOficio,oficioDe,TABLA,libro});
})(window);
