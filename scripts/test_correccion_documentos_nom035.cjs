// NOM-035: cada guía se califica con su propia tabla. Código real de 24 con datos ficticios.
const assert=require('node:assert/strict'),{contexto,base}=require('./soporte_documentos.cjs'),{parseHTML}=require('linkedom');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a??null)),b,m);n++;};
const II='GUIA II (FACTORES DE RIESGO)',III='GUIA III (ENTORNO ORGANIZACIONAL)',I='GUIA I (ACONTECIMIENTOS TRAUMATICOS)';
const db=base({}),avisos=[],{document}=parseHTML(`<body>${['nm-trab','nm-guia','nm-fecha','nm-punt','nm-notas','nm-at','nm-res'].map(i=>`<input id="${i}">`).join('')}<div id="nm-punt-box"></div><p id="nm-hint"></p><button id="nm-guardar"></button></body>`);
const gente=k=>Array.from({length:k},(_,i)=>({id:'w'+i,obra_id:'o',estatus:'ACTIVO',nombres:'PERSONA '+i}));
const c=contexto([['116-guardado-confirmado.js',['sinRespuesta','avisoDudoso','textoNoGuardado','nuevaOperacion','mismoValor','mismoDato','guardarNuevo','guardarCambio','ocupado']],['29-bajas-creditos-motor.js',['unaVez']],['24-actas-nom035.js',['NOM_OP','NOM_NIVELES','NOM_GUIAS','nomGuia','nomNivel','nomRangos','nomGuiaDelCentro','nomProxima','nomVigente','nomSituacion','nomAlerta','nmCalc','nomPersona','saveNom']]],{
 document,$:i=>document.getElementById(i),WORKERS:gente(60),NOM:[],OBRA:{id:'o'},USER:{email:'x@prueba.test'},today:()=>'2026-12-23',fmtD:v=>v,toast:m=>avisos.push(m),fullName:w=>w.nombres,markWrite(){},closeModal(){},loadObraData:async()=>{},sb:db,_uuid:()=>'op'+(++ops),textoError:e=>e.message,exigeEdicion:()=>true});let ops=0;
(async()=>{
 eq([49,50,74,75,98,99,139,140].map(p=>c.nomNivel(III,p)),['NULO','BAJO','BAJO','MEDIO','MEDIO','ALTO','ALTO','MUY ALTO'],'Guía III con sus rangos');
 eq([19,20,44,45,69,70,89,90].map(p=>c.nomNivel(II,p)),['NULO','BAJO','BAJO','MEDIO','MEDIO','ALTO','ALTO','MUY ALTO'],'Guía II con los suyos');
 eq([c.nomNivel(III,''),c.nomNivel(III,null),c.nomNivel(I,30)],['','',''],'sin puntaje no hay nivel, y la Guía I no lo lleva');
 eq([15,16,50,51].map(c.nomGuiaDelCentro),[null,II,II,III]);
 // La pantalla: 48 puntos en Guía III es NULO (con la tabla de la II salía MEDIO)
 const v=(i,x)=>{document.getElementById(i).value=x;};
 v('nm-guia',III);v('nm-punt','48');c.nmCalc();eq([document.getElementById('nm-res').value,document.getElementById('nm-at').value],['NULO','NO']);
 v('nm-trab','PERSONA 1');v('nm-fecha','2026-12-20');v('nm-punt','');await c.saveNom();eq(db.escrituras.length,0,'sin puntaje no se guarda como cero');
 v('nm-punt','300');await c.saveNom();eq(db.escrituras.length,0,'ni uno mayor al máximo de la guía');
 v('nm-punt','141');c.nmCalc();c.NOM_OP=c.nuevaOperacion();await c.saveNom();
 eq([db.escrituras[0].v.puntaje,db.escrituras[0].v.resultado,db.escrituras[0].v.requiere_atencion],[141,'MUY ALTO',true]);
 // La campana sólo avisa cuando ya se evaluó y toca repetir
 eq(c.nomAlerta().length,0);c.NOM=[{trabajador_id:'w1',guia:III,fecha:'2024-12-30',activo:true}];eq(c.nomAlerta().length,1,'por vencer en 60 días');
 c.NOM=[{trabajador_id:'w1',guia:III,fecha:'2026-06-01',activo:true}];eq(c.nomAlerta().length,0);
 // Una evaluación suelta no tapa las vencidas de los demás; una muestra vigente aguanta altas y bajas.
 const ev=(de,a,fecha)=>Array.from({length:a-de},(_,i)=>({trabajador_id:'w'+(de+i),guia:III,fecha,activo:true})),avisa=(k,nom)=>{c.WORKERS=gente(k);c.NOM=nom;return c.nomAlerta().length;};
 eq([avisa(30,[...ev(0,29,'2024-11-15'),...ev(29,30,'2026-06-01')]),avisa(60,[...ev(0,53,'2024-11-15'),...ev(53,54,'2026-06-01')])],[1,1],'un ingreso evaluado no cubre al centro');
 eq([avisa(30,ev(0,30,'2026-06-01')),avisa(60,[...ev(0,60,'2024-11-15'),...ev(0,53,'2026-06-01')])],[0,0],'todos o la muestra vigentes');
 c.WORKERS=[...gente(60).slice(1),{id:'nuevo',obra_id:'o',estatus:'ACTIVO',nombres:'INGRESO'}];eq(c.nomAlerta().length,0,'una baja y un ingreso después no la dan por vencida');
 console.log(`PASS documentos · NOM-035: ${n} comprobaciones.`);
})().catch(e=>{console.error(e);process.exit(1);});
