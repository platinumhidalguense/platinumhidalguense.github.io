// Documentos legales con los datos de SU empresa: código real de 31 con datos ficticios.
const assert=require('node:assert/strict'),{contexto,base}=require('./soporte_documentos.cjs');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a??null)),b,m);n++;},ok=(c,m)=>{assert(c,m);n++;};
const db=base({}),avisos=[];
const PLA={razon:'PLATINUM DEMO SA DE CV',rfc:'PDE010101AA1',domicilio:'CALLE PLATINUM 1',representante:'REPRESENTANTE PLATINUM DEMO',repCargo:'APODERADO'};
const c=contexto([['31-documentos-laborales.js',['PATRON_DATOS','datosPatron','avisoPatron','avisoPatronHTML','avisoPatronModal','CONTRATO_PATRON','datosEmpresaContrato','patronContrato','condicionesContrato','generarContrato','RAZON_CON_TIPO','cartaCfg','cartaCfgCon']]],{
 CFGEMP:{empresa_PLATINUM:PLA,empresa_JIRE:{razon:'JIRE DEMO SA DE CV',rfc:'',domicilio:'CALLE JIRE 2'},carta_finiquito:{dest:'DESTINATARIO PLATINUM',lugar:'Pachuca de Soto, Hidalgo'}},
 EMPRESAS:{PLATINUM:{nombre:'PLATINUM'},JIRE:{nombre:'JIRE'}},ES_ADMIN:true,SOLO_CONTRATOS:false,USER:{email:'captura@prueba.test'},OBRA:{id:'o',nombre:'CENTRO JIRE',empresa_codigo:'JIRE'},OBRAS:[],WORKERS:[],MES:Array(12).fill('ENERO'),
 esc:v=>String(v??''),toast:m=>avisos.push(m),money:v=>Number(v).toFixed(2),markWrite(){},puedeEditarTrabajador:()=>true,empresaDeTrabajador:()=>'JIRE',empresaDeObra:o=>o.empresa_codigo,fullName:w=>w.nombres,today:()=>'2026-12-23',fmtD:v=>v,sb:db,
 logoEmpresa:()=>'',LOGO_JIRE:'',$:()=>null,closeModal(){},docWin(){},rpDe:()=>'L0000000000',guardadoSinConfirmar:async q=>{const r=await q;return r.error?.message||'';},loadObraData:async()=>{},numLetras:()=>'',window:{open:()=>({document:{open(){},write(){},close(){}},close(){}})}});
require('./soporte_puestos_vistas.cjs').instalar(c);
(async()=>{
 const j=c.datosPatron('JIRE');
 eq([j.razon,j.rfc,j.domicilio,j.representante],['JIRE DEMO SA DE CV','','CALLE JIRE 2',''],'lo que JIRE no tiene se queda vacío');
 ok(!JSON.stringify(j).includes('PLATINUM'),'JIRE nunca toma un dato de PLATINUM');
 const aviso=c.avisoPatron('JIRE',['razon','rfc','representante']);
 ok(aviso.includes('Falta capturar de JIRE: RFC, representante legal.')&&aviso.includes('Sistema → Datos de la empresa'),'dice qué falta y dónde se captura');
 eq(c.avisoPatron('PLATINUM',['razon','rfc','representante']),'','con los datos completos no hay aviso');
 eq(c.cartaCfg('JIRE').dest,'','la carta de JIRE no va dirigida al destinatario de PLATINUM');
 eq(c.cartaCfg('PLATINUM').dest,'DESTINATARIO PLATINUM');
 const con=c.cartaCfgCon('JIRE',{dest:'DESTINATARIO JIRE'});
 eq([con.dest,con.porEmpresa.JIRE.dest],['DESTINATARIO PLATINUM','DESTINATARIO JIRE'],'guardar la carta de JIRE no cambia la de PLATINUM');
 // Imprimir un contrato no escribe los datos de la empresa
 const antes=JSON.stringify(c.CFGEMP),w={id:'w',no_trab:9,nombres:'PERSONA DE PRUEBA',obra_id:'o',fecha_alta:'2026-10-05',tipo_contrato:'OBRA DETERMINADA',sd:320,periodo_pago:'SEMANAL',puesto:'AYUDANTE'};
 const html=await c.generarContrato('w',{devolverHTML:true,trabajador:w,obra:c.OBRA,datos:{tipo:'OBRA DETERMINADA',fecha:'2026-10-05',fin:''}});
 ok(html.includes('JIRE DEMO SA DE CV')&&!html.includes('PLATINUM DEMO')&&!html.includes('REPRESENTANTE PLATINUM'),'el contrato de JIRE sale con JIRE');
 ok(html.includes('DOCUMENTO INCOMPLETO')&&html.includes('representante legal'),'el contrato dice que está incompleto');
 eq(db.escrituras.filter(x=>x.t==='config').length,0,'generar un contrato no guarda la configuración');
 eq(JSON.stringify(c.CFGEMP)===antes,true,'ni la cambia en la pantalla');
 console.log(`PASS documentos · datos de la empresa: ${n} comprobaciones.`);
})().catch(e=>{console.error(e);process.exit(1);});
