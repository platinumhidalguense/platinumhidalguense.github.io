// Funciones por puesto: propuesta en el alta y edición en el Catálogo de puestos. Módulos reales, Supabase simulado.
// Los textos son DE PRUEBA: no son los que se usan en los contratos.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {crear}=require('./soporte_padron_alta.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;},ok=(v,m)=>{assert(v,m);n++;};
const catalogo=JSON.parse(fs.readFileSync('scripts/fixtures/puestos-noi.json','utf8'));
// Equivalencias que ya tiene el catálogo del servidor (29/12/2026) y no trae el archivo de prueba común.
for(const [variante,clave,especialidad=''] of [['ALBANIL',4],['FIERRERO',5],['CARPINTERO',6],['CABO',7],['PLOMERO',12],['LIMPIEZA',14],['ELECTRICISTA',15],['AYUDANTE',17],['AYUDANTE EN GENERAL',17],['PINTOR',20],
 ['OPERADOR DE MAQUINARIA',18,'MANIPULADOR TELESCOPICO'],['CHOFER DE OBRA',8,'PIPA DE AGUA'],['CHOFER DE OBRA',11,'TRANSPORTE']])catalogo.equivalencias.push({empresa:'*',variante,especialidad,clave});
const CARP='TEXTO DE PRUEBA CARPINTERO',YESO='TEXTO DE PRUEBA YESERO';
const ficha={id:'w1',obra_id:'A',no_trab:7,primer_apellido:'FICTICIO',segundo_apellido:'UNO',nombres:'PERSONA',estatus:'ACTIVO',puesto:'OFICIAL ALBAÑIL',funciones:'CAPTURADAS ANTES',
 turno:'DIURNO',fecha_alta:'2026-09-01',periodo_pago:'SEMANAL',sd:362,sdi:378.86,sal_semanal:2172,observaciones:'',docs:{},updated_at:'2026-11-01T10:00:00Z',eliminado:false};
const copia=x=>JSON.parse(JSON.stringify(x));
const montar=async(id=null,funciones='CAPTURADAS ANTES')=>{
 // El tabulador sólo trae OFICIAL CARPINTERO: los demás puestos no tienen sueldo sugerido.
 const h=crear({trabajadores:[{...ficha,funciones}],cfg:{tabulador:{'OFICIAL CARPINTERO':362},puestos_central:copia(catalogo),funciones_puestos:{v:3,puestos:{6:CARP,16:YESO}}}});
 h.c.catalogoPuestos=()=>catalogo.catalogo.filter(p=>p.activo).map(p=>p.descripcion);h.c.empresaDeTrabajador=()=>'PLATINUM';
 h.cargar('80-puestos-central.js');
 h.elegir=p=>{h.$('f-puesto').value=p;h.c.tabAssist();};h.f=()=>h.$('f-funciones').value;h.nota=()=>h.$('h-funciones').innerHTML;
 h.c.openForm(id);await h.paso();await h.paso();return h;
};
(async()=>{
 // 1. Alta: propone, sigue al puesto y no depende del tabulador.
 let h=await montar();
 eq(h.f(),'','al abrir un alta no se inventa nada');
 h.elegir('OFICIAL CARPINTERO');eq([h.f(),h.$('f-sd').value],[CARP,'362'],'puesto con tabulador: funciones y sueldo');
 h.elegir('OFICIAL YESERO');eq(h.f(),YESO,'puesto sin tabulador: también propone sus funciones');
 h.elegir('SOLDADOR');eq(h.f(),'','sin texto registrado se quita la sugerencia del puesto anterior');ok(/SOLDADOR no tiene funciones registradas/.test(h.nota()),'y lo avisa');
 h.elegir('OFICIAL YESERO');h.elegir('');eq([h.f(),h.nota()],['',''],'sin puesto no queda sugerencia ni aviso');
 // 2. Lo escrito a mano manda.
 h.elegir('OFICIAL CARPINTERO');h.escribir('f-funciones',CARP+' Y OTRAS');h.elegir('OFICIAL YESERO');
 eq(h.f(),CARP+' Y OTRAS','una sugerencia corregida a mano se conserva');ok(/Usar el texto del puesto/.test(h.nota()),'con el enlace para tomar el del puesto');
 h.elegir('SOLDADOR');eq(h.f(),CARP+' Y OTRAS','tampoco se borra con un puesto sin texto');
 h.elegir('OFICIAL YESERO');h.c.funcionesAssist(true);eq([h.f(),h.$('worker-form-body').dataset.dirty],[YESO,'1'],'el enlace sí lo reemplaza y marca el cambio');
 h.escribir('f-funciones','');h.elegir('OFICIAL CARPINTERO');eq(h.f(),CARP,'un campo vaciado vuelve a proponerse al elegir puesto');
 h.escribir('f-funciones','A MANO');h.c.tabAssist(false,true);eq(h.f(),'A MANO','corregir la fecha o el periodo no toca las funciones');
 h.elegir('OFICIAL YESERO');h.c.tabAssist(true);eq(h.f(),'A MANO','«Aplicar el tabulador» tampoco');
 // 3. Se guarda con el alta.
 h=await montar();h.elegir('OFICIAL CARPINTERO');eq(h.c.collectForm().funciones,CARP,'el alta lleva las funciones propuestas');
 // 4. Variantes del catálogo NOI.
 for(const v of ['CARPINTERO','oficial carpintero',' Carpintero '])eq(h.c.funcionesDePuesto(v),CARP,'variante «'+v+'»');
 eq(h.c.funcionesDePuesto('YESERO'),YESO,'YESERO usa el texto de OFICIAL YESERO');
 for(const v of ['AYUDANTE YESERO','OPERADOR DE RETROEXCAVADORA',''])eq(h.c.funcionesDePuesto(v),'','sin clave NOI no hay texto: «'+v+'»');
 // Cada equivalencia respaldada llega al texto de su clave, también las que dependen de la especialidad.
 h.c.CFGEMP.funciones_puestos={v:1,puestos:Object.fromEntries(catalogo.catalogo.map(p=>[p.clave,'PRUEBA '+p.clave]))};
 for(const e of catalogo.equivalencias)eq(h.c.funcionesDePuesto({puesto:e.variante,observaciones:e.especialidad?'ESPECIALIDAD: '+e.especialidad:''}),'PRUEBA '+e.clave,'equivalencia '+e.variante+' '+(e.especialidad||''));
 // 5. Ficha existente.
 h=await montar('w1');eq([h.f(),h.nota()],['CAPTURADAS ANTES',''],'abrir la ficha no cambia nada');
 h.elegir('OFICIAL YESERO');eq(h.f(),'CAPTURADAS ANTES','cambiar el puesto conserva las guardadas');ok(/Usar el texto del puesto/.test(h.nota()),'y ofrece las del puesto');
 h=await montar('w1','');eq(h.f(),'','ficha sin funciones: abrirla no las llena');h.elegir('OFICIAL YESERO');eq(h.f(),YESO,'al cambiar el puesto sí se proponen');
 // 6. Sin textos configurados todo sigue como antes.
 h=await montar();delete h.c.CFGEMP.funciones_puestos;h.elegir('OFICIAL CARPINTERO');eq([h.f(),h.$('f-sd').value],['','362'],'sin configuración sólo se propone el sueldo');
 // 7. El texto queda listo para la cláusula.
 eq(h.c.funcionesTexto(' uno;\r\n dos\\N3. tres\\r\\n fin. '),'UNO; DOS 3. TRES FIN','un renglón, en mayúsculas, sin saltos literales ni punto final');

 // 8. Edición en el catálogo.
 const editor=async({vip=true,fila={v:3,puestos:{6:CARP,16:YESO}}}={})=>{
  const h=await montar(),bd={fila:fila&&copia(fila),escrituras:[],antesDeEscribir:null,error:null};
  h.c.esVip=()=>vip;h.c.ctrlTabla=()=>'';h.c.confirm=()=>true;h.c.empresaDeObra=()=>'PLATINUM';
  h.c.sb.rpc=async a=>({data:h.rpc?.(a)||{...copia(catalogo),filas:[],puede_editar:false}});
  const base=h.c.sb.from;
  h.c.sb.from=t=>{
   if(t!=='config')return base(t);
   let op='leer',nuevo,rev=null;
   const q={select:()=>q,eq(k,v){if(k==='valor->>v')rev=v;return q;},update(d){op='update';nuevo=d;return q;},insert(d){op='insert';nuevo=d;return q;},
    async maybeSingle(){return bd.error?{error:{message:bd.error}}:{data:bd.fila?{valor:copia(bd.fila)}:null};},
    then(res,rej){return Promise.resolve().then(()=>{
     bd.antesDeEscribir?.();bd.antesDeEscribir=null;
     if(op==='insert'&&bd.fila)return {error:{code:'23505',message:'duplicate key'}};
     if(op==='update'&&String(bd.fila?.v)!==rev)return {data:[]};
     bd.escrituras.push(op);bd.fila=copia(nuevo.valor);return {data:[{clave:'funciones_puestos'}]};
    }).then(res,rej);}};
   return q;
  };
  await h.c.abrirCatalogoPuestos();await h.paso();await h.paso();
  h.bd=bd;h.poner=async(clave,t)=>{const s=h.$('pf-clave');s.value=String(clave);s.onchange();h.$('pf-texto').value=t;await h.$('pf-guardar').onclick();};return h;
 };
 h=await editor();ok(h.$('pf-guardar')&&h.$('pf-clave'),'cuenta con acceso total: puede editar');
 h.elegir('OFICIAL CARPINTERO');await h.c.abrirCatalogoPuestos();await h.paso();await h.paso();
 eq([...h.document.querySelectorAll('#pf-clave')].at(-1).value,'6','desde un alta se abre en el puesto que se captura');h.c.closeModal2();
 await h.poner(6,'Texto de prueba\nnuevo.');eq([h.bd.fila,h.bd.escrituras],[{v:4,puestos:{6:'TEXTO DE PRUEBA NUEVO',16:YESO}},['update']],'guarda sólo ese puesto y sube la revisión');
 eq(h.f(),'TEXTO DE PRUEBA NUEVO','el alta abierta con la sugerencia intacta toma el texto nuevo');
 await h.poner(6,'texto de prueba nuevo');eq(h.bd.escrituras.length,1,'guardar lo mismo no escribe');
 await h.poner(16,'');eq(h.bd.fila.puestos,{6:'TEXTO DE PRUEBA NUEVO'},'vaciarlo quita el texto');
 h.c.confirm=()=>false;h.$('pf-clave').value='6';h.$('pf-clave').onchange();h.$('pf-texto').value='SIN GUARDAR';h.$('pf-clave').value='16';h.$('pf-clave').onchange();
 eq([h.$('pf-clave').value,h.$('pf-texto').value],['6','SIN GUARDAR'],'cambiar de puesto no pierde un texto sin guardar');
 h=await editor({fila:null});await h.poner(17,'prueba');eq([h.bd.fila,h.bd.escrituras],[{v:1,puestos:{17:'PRUEBA'}},['insert']],'primera vez: crea la configuración');
 // Dos personas a la vez.
 h=await editor();h.bd.fila={v:4,puestos:{6:'DE OTRA PERSONA',16:YESO}};await h.poner(6,'MIO');
 eq([h.bd.fila.puestos[6],h.$('pf-texto').value],['DE OTRA PERSONA','MIO'],'no pisa el cambio de otra persona ni borra lo escrito');ok(/Texto vigente: DE OTRA PERSONA/.test(h.$('pf-estado').textContent),'enseña el texto vigente');
 await h.$('pf-guardar').onclick();eq(h.bd.fila.puestos[6],'MIO','tras verlo, puede reemplazarlo');
 h=await editor();h.bd.antesDeEscribir=()=>{h.bd.fila={v:4,puestos:{16:'SIMULTANEO'}};};await h.poner(6,'MIO');
 eq(h.bd.fila,{v:4,puestos:{16:'SIMULTANEO'}},'un guardado simultáneo no se pierde');ok(/Vuelve a guardar/.test(h.$('pf-estado').textContent)&&!h.$('pf-guardar').disabled,'y pide repetir');
 h=await editor();h.bd.error='Failed to fetch';await h.poner(6,'MIO');eq([h.bd.escrituras.length,h.$('pf-texto').value],[0,'MIO'],'sin conexión no se pierde lo escrito');
 h=await editor({vip:false});ok(!h.$('pf-guardar')&&h.$('pf-texto').hasAttribute('readonly')&&h.$('pf-texto').value!==undefined,'las demás cuentas sólo consultan');
 console.log('PASS '+n+' comprobaciones de funciones por puesto: propuesta en el alta, variantes NOI, captura a mano conservada y edición con control de cambios.');
})().catch(e=>{console.error(e);process.exit(1);});
