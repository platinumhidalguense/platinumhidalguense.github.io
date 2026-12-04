// Buscador del padrón por términos en cualquier orden (04/12/2026). Módulos reales 04/64/69/70, datos ficticios, sin red.
const assert=require('node:assert/strict');
const {crear}=require('./soporte_padron_alta.cjs');
const base={obra_id:'A',estatus:'ACTIVO',periodo_pago:'SEMANAL',turno:'DIURNO',docs:{},eliminado:false,updated_at:'2026-11-10T12:00:00Z',fecha_alta:'2026-10-01'};
const gente=[
 {...base,id:'t1',no_trab:12,primer_apellido:'QUINTERO',segundo_apellido:'OLVERA',nombres:'JOSUÉ YAEL',curp:'QUOJ900215HHGNLS09',rfc:'QUOJ900215AB1',nss:'11909012343',puesto:'AYUDANTE GENERAL',contratista:'CONTRATISTA NORTE',telefono:'7710000004',correo:'josue.quintero@example.test',semana_ingreso:'NOMINA 23',siroc:'S1'},
 {...base,id:'t2',no_trab:13,primer_apellido:'OLVERA',segundo_apellido:'QUINTERO',nombres:'MARÍA JOSÉ',curp:'OEQM920101MHGLNR05',rfc:'OEQM920101CD2',nss:'11929200001',puesto:'OFICIAL ALBAÑIL',contratista:'CONTRATISTA SUR',telefono:'7710000005',correo:'maria.olvera@example.test',semana_ingreso:'NOMINA 24',siroc:'S2'},
 {...base,id:'t3',no_trab:112,primer_apellido:'PEÑA',segundo_apellido:'NÚÑEZ',nombres:'JOSUE',curp:'PENJ880303HHGXXS01',rfc:'PENJ880303EF3',nss:'11888800002',puesto:'AYUDANTE GENERAL',contratista:'CONTRATISTA NORTE',telefono:'7720000006',correo:'josue.pena@example.test',semana_ingreso:'NOMINA 23',estatus:'BAJA',periodo_pago:'QUINCENAL'},
 {...base,id:'t4',no_trab:20,primer_apellido:'LÓPEZ',segundo_apellido:'',nombres:'YAEL',curp:'',rfc:'',nss:'',puesto:'',contratista:'',telefono:'',correo:'',semana_ingreso:''}
];
let n=0;const ok=(cond,msg)=>{assert(cond,msg);n++;};
(async()=>{
 const h=crear({trabajadores:gente,obras:[{id:'A',nombre:'CENTRO A',empresa_codigo:'PLATINUM',sirocs:[{clave:'S1',nombre:'CONSTRUCCIÓN',registro:'C0000001'},{clave:'S2',nombre:'URBANIZACIÓN',registro:'C0000002'}]}]});
 const {c,$,peticiones}=h;
 const busca=q=>{$('q').value=q;return c.baseFiltered().map(w=>w.id).sort();};
 // Orden libre, todos los términos obligatorios.
 for(const q of ['josue quintero','yael olvera','olvera josue','quintero olvera josue yael','QUINTERO OLVERA JOSUÉ YAEL'])ok(busca(q).includes('t1'),'Encuentra con: '+q);
 ok(JSON.stringify(busca('quintero olvera josue yael'))==='["t1"]','Nombre completo: sólo la persona');
 ok(JSON.stringify(busca('olvera quintero'))==='["t1","t2"]','Mismos apellidos en distinto orden: ambas personas');
 ok(JSON.stringify(busca('josue lopez'))==='[]','Un término sin coincidencia excluye');
 ok(JSON.stringify(busca('yael lopez'))==='["t4"]','Otra persona con el mismo nombre');
 // Acentos, mayúsculas, puntuación, espacios y ñ.
 ok(JSON.stringify(busca('maria jose'))==='["t2"]'&&JSON.stringify(busca('MARÍA   JOSÉ'))==='["t2"]','Acentos y espacios repetidos');
 ok(JSON.stringify(busca('pena nunez'))==='["t3"]'&&JSON.stringify(busca('Peña, Núñez.'))==='["t3"]','Ñ y puntuación');
 ok(JSON.stringify(busca('  JoSuÉ   pEñA  '))==='["t3"]','Mayúsculas mezcladas');
 // Términos parciales y datos indexados.
 ok(JSON.stringify(busca('quin jos'))==='["t1","t2"]'&&JSON.stringify(busca('quin yae'))==='["t1"]','Parciales');
 ok(JSON.stringify(busca('QUOJ900215'))==='["t1"]'&&JSON.stringify(busca('quoj9002 yael'))==='["t1"]','CURP (parcial y combinada)');
 ok(JSON.stringify(busca('OEQM920101CD2'))==='["t2"]','RFC');
 ok(JSON.stringify(busca('11888800002'))==='["t3"]'&&JSON.stringify(busca('9012343'))==='["t1"]','NSS completo y parcial');
 ok(busca('#12').includes('t1')&&busca('#12').includes('t3')&&busca('12 quintero').join()==='t1','Número (con #) y combinado');
 ok(JSON.stringify(busca('oficial albanil'))==='["t2"]','Puesto sin acento');
 ok(JSON.stringify(busca('contratista sur'))==='["t2"]','Contratista');
 ok(JSON.stringify(busca('772-000-0006'))==='["t3"]'&&JSON.stringify(busca('(771) 000 0005'))==='["t2"]','Teléfono con formato');
 ok(JSON.stringify(busca('maria.olvera@example'))==='["t2"]','Correo');
 ok(JSON.stringify(busca('josue.quintero@example.test'))==='["t1"]'&&JSON.stringify(busca('quintero.josue@example'))==='[]','Correo completo: los términos de una palabra con puntuación van en el mismo dato');
 ok(JSON.stringify(busca('quintero, josue'))==='["t1"]'&&JSON.stringify(busca('quintero;olvera'))==='["t1","t2"]','Coma y punto y coma separan términos');
 ok(JSON.stringify(busca('nomina 24'))==='["t2"]','Semana de ingreso');
 ok(JSON.stringify(busca('urbanizacion'))==='["t2"]'&&JSON.stringify(busca('C0000001 josue'))==='["t1"]','SIROC por nombre y registro');
 ok(busca('').length===4&&busca(' .,; ').length===4,'Sin términos: sin filtrar');
 // Filtros existentes combinados con la búsqueda.
 $('q').value='josue';
 const filtrar=(id,v)=>{const el=$(id);el.innerHTML+=`<option value="${v}">${v}</option>`;el.value=v;};
 filtrar('flt-contratista','CONTRATISTA NORTE');ok(c.baseFiltered().map(w=>w.id).sort().join()==='t1,t3','Filtro de contratista + búsqueda');
 $('flt-contratista').value='';filtrar('f-periodo','QUINCENAL');ok(c.baseFiltered().map(w=>w.id).join()==='t3','Filtro de periodo + búsqueda');
 $('f-periodo').value='';filtrar('f-semana','NOMINA 24');$('q').value='olvera';ok(c.baseFiltered().map(w=>w.id).join()==='t2','Filtro de semana + búsqueda');
 $('f-semana').value='';
 // Vista: estatus, conteo, orden, vacío y sin consultas remotas por tecla.
 const antes=peticiones.length;
 for(const q of ['j','jo','jos','josu','josue','josue q','josue qu','josue quintero'])busca(q),c.renderTable();
 ok(peticiones.length===antes,'Sin consultas remotas al escribir');
 $('q').value='josue';filtrar('f-estatus','BAJA');c.renderTable();
 ok([...$('tbody').querySelectorAll('[data-padron-trabajador]')].map(r=>r.dataset.padronTrabajador).join()==='t3','Filtro de estatus en la tabla');
 $('f-estatus').value='';c.SORT={k:'nombre',asc:true};c.renderTable();
 ok([...$('tbody').querySelectorAll('[data-padron-trabajador]')].map(r=>r.dataset.padronTrabajador).join()==='t3,t1','Orden por nombre conservado');
 ok(/"josue"/.test($('stats').textContent)&&/2 visibles/.test($('worker-count').textContent),'Resumen del filtro y conteo');
 ok($('tbody').querySelector('[data-padron-id="t1"]'),'Selección: el nombre sigue siendo un botón de la ficha');
 $('q').value='josue zzz';c.renderTable();ok(/Sin coincidencias/.test($('tbody').textContent),'Estado vacío');
 // Padrón grande: 6,000 personas, paginación y tiempo por tecla.
 const nombres=['GARCÍA','HERNÁNDEZ','LÓPEZ','MARTÍNEZ','GONZÁLEZ','PÉREZ','RODRÍGUEZ','SÁNCHEZ','RAMÍREZ','CRUZ','FLORES','GÓMEZ'],pila=['JOSÉ LUIS','MARÍA','JUAN CARLOS','ANA SOFÍA','MIGUEL ÁNGEL','YAEL'];
 const grande=Array.from({length:6000},(_,i)=>({...base,id:'g'+i,no_trab:1000+i,primer_apellido:nombres[i%12],segundo_apellido:nombres[(i*7+3)%12],nombres:pila[i%6],curp:'XXXX'+String(100000+i).slice(-6)+'HHGXXX0'+(i%10),rfc:'',nss:String(10000000000+i),puesto:'AYUDANTE GENERAL',contratista:'C'+(i%9),telefono:'',correo:'',semana_ingreso:'NOMINA '+(i%40)}));
 c.WORKERS=grande;
 const t0=performance.now();let r;for(const q of ['j','jo','jos','jose','jose l','jose lu','jose lui','jose luis','jose luis garcia','garcia jose luis martinez'])r=busca(q);const ms=(performance.now()-t0)/10;
 const esperados=grande.filter(w=>w.nombres==='JOSÉ LUIS'&&[w.primer_apellido,w.segundo_apellido].includes('GARCÍA')&&[w.primer_apellido,w.segundo_apellido].includes('MARTÍNEZ')).length;
 ok(r.length===esperados&&esperados>0,'Resultado correcto en padrón grande ('+esperados+')');
 ok(ms<60,'Tiempo medio por tecla < 60 ms en 6,000 personas: '+ms.toFixed(1)+' ms');
 $('q').value='jose';c.renderTable();ok($('tbody').querySelectorAll('[data-padron-trabajador]').length===80&&!$('worker-pagina').hidden,'Paginación de 80 filas');
 ok(peticiones.length===antes,'Padrón grande sin consultas remotas');
 console.log(`PASS buscador del padrón: ${n} comprobaciones (orden libre, todos los términos, acentos, ñ, mayúsculas, espacios, puntuación, parciales, CURP/RFC/NSS/número/puesto/contratista/teléfono/correo/semana/SIROC, filtros, estatus, orden, vacío, paginación, 6,000 personas en ${ms.toFixed(1)} ms por tecla, sin red).`);
})().catch(e=>{console.error(e);process.exitCode=1;});
