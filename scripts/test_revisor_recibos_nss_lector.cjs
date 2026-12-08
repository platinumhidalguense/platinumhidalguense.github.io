// REVISOR independiente (08/12/2026): matriz del lector contextual real (módulos 44 + 68) para el NSS impreso: formatos raros
// (puntos, espacios, guiones, decimales), deducciones «Seguridad social» y filas de dos columnas estilo JIRE. Ejecuta la misma
// matriz contra varias versiones de 68 tomadas de git (por omisión HEAD, d3fbbc1 y d3fbbc1~1) para separar regresiones.
// Datos sintéticos. Uso: node scripts/test_revisor_recibos_nss_lector.cjs [ref …]
'use strict';
const vm=require('node:vm'),{execFileSync}=require('node:child_process'),path=require('node:path');
const REPO=path.resolve(__dirname,'..');
const refs=process.argv.slice(2).length?process.argv.slice(2):['HEAD','4a874bd','d3fbbc1~1'];
const fuente=(ref,m)=>execFileSync('git',['show',ref+':frontend/modulos/'+m+'.js'],{cwd:REPO}).toString('utf8');
const uuid='AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE';
// Diseño de dos columnas (JIRE) de las pruebas existentes; la fila del NSS y las extras son variables.
const base=(filaNss,extra=[])=>[[760,[[30,'EMPRESA FICTICIA DE PRUEBA']]],[745,[[30,'RFC: FIC221209AA1']]],[650,[[32,'Nombre:'],[119,'PERSONA DE PRUEBA']]],
 [629,[[32,'CURP:'],[119,'PRUP900101HHGXXX01'],[369,'No. Nóm ina:'],[446,'43']]],...(filaNss?[[607,filaNss]]:[]),
 [617,[[32,'RFC:'],[119,'PRUP900101AA1'],[369,'Periodo del:'],[446,'30/nov./2026 al 06/dic./2026']]],[576,[[92,'PERCEPCIONES'],[377,'DEDUCCIONES']]],
 [560,[[32,'P001 001 SUELDO'],[265,'2,400.26'],[311,'D001 002 ISR'],[551,'0.00']]],...extra,[432,[[32,'Total Percepciones'],[265,'2,400.26'],[311,'Total Deducciones'],[551,'0.00']]],
 [422,[[32,'Neto Pagado'],[265,'2,400.26']]],[354,[[35,'Folio Fiscal:'],[88,uuid]]]];
const nssFila=v=>[[32,'R. IM SS:'],[119,v],[369,'Días trabajados:'],[446,'7']];
const ded=(y,izq,imp)=>[y,[[311,izq],[551,imp]]];
const CASOS=[
 ['L1 11 dígitos',nssFila('12345678901'),[],{nss:'12345678901'}],
 ['L2 9 dígitos (caso real)',nssFila('123456789'),[],{nss:'123456789',invalido:true}],
 ['L3 con puntos 12.34.56.7890.1',nssFila('12.34.56.7890.1'),[],{nss:'12345678901'}],
 ['L4 con espacios',nssFila('12 34 56 7890 1'),[],{nss:'12345678901'}],
 ['L5 con guiones',nssFila('12-34-56-7890-1'),[],{nss:'12345678901'}],
 ['L6 1234567890.1',nssFila('1234567890.1'),[],{nss:'12345678901'}],
 ['L7 formato numérico 123456789.01',nssFila('123456789.01'),[],{nss:'12345678901'}],
 ['L8 11 + deducción «D002 001 SEGURIDAD SOCIAL» 345.67',nssFila('12345678901'),[ded(545,'D002 001 SEGURIDAD SOCIAL','345.67')],{nss:'12345678901'}],
 ['L9 sin NSS + deducción «SEGURIDAD SOCIAL» 345.67',null,[ded(545,'D002 001 SEGURIDAD SOCIAL','345.67')],{nss:null}],
 ['L10 11 + «Cuotas seguridad social (IMSS)» 345.67',nssFila('12345678901'),[ded(545,'D002 Cuotas seguridad social (IMSS)','345.67')],{nss:'12345678901'}],
 ['L11 11 + «SEGURIDAD SOCIAL 001» 345.67',nssFila('12345678901'),[ded(545,'D002 SEGURIDAD SOCIAL 001','345.67')],{nss:'12345678901'}],
 ['L12 11 + «SEGURIDAD SOCIAL» $ 1,234.56',nssFila('12345678901'),[ded(545,'D002 SEGURIDAD SOCIAL','$ 1,234.56')],{nss:'12345678901'}],
 ['L13 dos columnas: 9 dígitos | Sueldo diario: 345.67',[[32,'R. IM SS:'],[119,'123456789'],[369,'Sueldo diario:'],[446,'345.67']],[],{nss:'123456789',invalido:true}],
 ['L14 dos columnas: NSS vacío | Días trabajados: 7.00',[[32,'R. IM SS:'],[369,'Días trabajados:'],[446,'7.00']],[],{nss:null}],
 ['L15 dos columnas: 11 | «Salario base» sin dos puntos 345.67',[[32,'R. IM SS:'],[119,'12345678901'],[369,'Salario base'],[446,'345.67']],[],{nss:'12345678901'}],
 ['L16 dos columnas: importe a la izquierda | R. IMSS: 9 dígitos',[[32,'Total gravado:'],[119,'2,400.26'],[369,'R. IM SS:'],[446,'123456789']],[],{nss:'123456789',invalido:true}],
 ['L17 «No. Seguridad Social:» 9 dígitos',[[32,'No. Seguridad Social:'],[160,'123456789']],[],{nss:'123456789',invalido:true}],
 ['L18 «Número de Seguridad Social:» 9 dígitos',[[32,'Número de Seguridad Social:'],[180,'123456789']],[],{nss:'123456789',invalido:true}],
 ['L19 «Seguridad Social:» 11 dígitos',[[32,'Seguridad Social:'],[160,'12345678901']],[],{nss:'12345678901'}],
 ['L20 dos columnas: R. IMSS: 1,234.56 (importe en la celda del NSS) ⇒ pendiente',nssFila('1,234.56'),[],{nss:null,pend:true}],
 ['L21 NSS vacío y un número en la celda vecina sin etiqueta',[[32,'R. IM SS:'],[446,'1234567']],[],{nss:null,pendOk:true}],
 ['L22 «Seguridad Social:» 11 | «Salario base» sin dos puntos 345.67',[[32,'Seguridad Social:'],[160,'12345678901'],[369,'Salario base'],[446,'345.67']],[],{nss:'12345678901'}],
 ['L23 una sola celda «R. IMSS: 12345678901 7 Días trabajados»',[[32,'R. IMSS: 12345678901 7 Días trabajados']],[],{nss:'12345678901'}],
 ['L24 una sola celda «R. IMSS: 12345678901 Días trabajados 7»',[[32,'R. IMSS: 12345678901 Días trabajados 7']],[],{nss:'12345678901'}],
 ['L25 11 | CURP en la celda contigua sin etiqueta',[[32,'R. IM SS:'],[119,'12345678901'],[369,'PRUP900101HHGXXX01']],[],{nss:'12345678901'}],
 ['L26 NSS vacío | CURP en la celda contigua sin etiqueta',[[32,'R. IM SS:'],[369,'PRUP900101HHGXXX01']],[],{nss:null,pendOk:true}],
 ['L27 NSS vacío | «RFC:» PRUP900101AA1 en la celda contigua',[[32,'R. IM SS:'],[369,'RFC:'],[446,'PRUP900101AA1']],[],{nss:null}],
 ['L28 dos columnas: 9 dígitos | «Días trabajados» sin dos puntos 7',[[32,'R. IM SS:'],[119,'123456789'],[369,'Días trabajados'],[446,'7']],[],{nss:'123456789',invalido:true}],
 ['L29 una sola celda «R. IMSS: 1234 5678 901 Días»',[[32,'R. IMSS: 1234 5678 901 Días']],[],{nss:'12345678901'}],
 ['L30 una sola celda «R. IMSS: 12345678901 7» (días sin texto)',[[32,'R. IMSS: 12345678901 7']],[],{nss:'12345678901',pendOk:true}],
 ['L31 dos columnas: NSS vacío | «No. Empleado» 43 sin dos puntos',[[32,'R. IM SS:'],[369,'No. Empleado'],[446,'43']],[],{nss:null,pendOk:true}],
 ['L32 dos columnas: 11 | «Días trabajados» 7 | «Sueldo diario» 345.67 sin dos puntos',[[32,'R. IM SS:'],[119,'12345678901'],[300,'Días trabajados'],[380,'7'],[420,'Sueldo diario'],[500,'345.67']],[],{nss:'12345678901'}],
];
function leerCon(ref){
 const box=vm.createContext({window:{}});for(const m of ['44-respaldo-recibos','68-lectura-contextual-recibos'])vm.runInContext(fuente(ref,m),box);
 const {PLATINUM_CAMPOS_RECIBO:campos,PLATINUM_RESPALDO_RECIBO:lector}=box.window;
 return (filaNss,extra)=>{const items=base(filaNss,extra).flatMap(([y,p])=>p.map(([x,str])=>({str,width:str.length*4.5,transform:[9,0,0,9,x,y]})));
  return campos.leer([{pagina:1,texto:items.map(x=>x.str).join(' '),lineas:campos.lineas(items,1)}],lector);};
}
const tabla={};
for(const ref of refs){const leer=leerCon(ref);
 for(const [id,fila,extra,esp] of CASOS){const d=leer(fila,extra);
  const pend=(d.pendientes||[]).filter(p=>p.campo==='nss').map(p=>p.causa).join('|'),err=(d.errores||[]).filter(e=>/nss/i.test(e)).join('|');
  const ok=(d.datos.nss??null)===esp.nss&&!!d.datos.nss_formato_invalido===!!esp.invalido&&!err&&(esp.nss===null?(esp.pend?!!pend:(esp.pendOk||!pend)):true);
  (tabla[id]??={})[ref]={nss:d.datos.nss??null,inv:!!d.datos.nss_formato_invalido,pend,err,ok,rfc:d.datos.rfc,curp:d.datos.curp,neto:d.datos.neto};}
}
let fallos=0;
for(const [id,,,esp] of CASOS){
 const fila=tabla[id];const cel=r=>{const x=fila[r];return `${x.ok?'OK ':'XX '}nss=${x.nss}${x.inv?'(inv)':''}${x.pend?' pend:'+x.pend:''}${x.err?' ERR:'+x.err:''}`;};
 if(!fila[refs[0]].ok)fallos++;
 console.log(`${fila[refs[0]].ok?'PASS':'FAIL'} ${id} (esperado nss=${esp.nss}${esp.invalido?' inválido':''})\n   `+refs.map(r=>r.padEnd(10)+' '+cel(r)).join('\n   '));
 if(fila[refs[0]].rfc!=='PRUP900101AA1'||fila[refs[0]].neto!==2400.26)console.log('   ⚠ RFC/neto alterados:',fila[refs[0]].rfc,fila[refs[0]].neto);
}
console.log(fallos?`FAIL revisor NSS lector: ${fallos} de ${CASOS.length} en ${refs[0]}.`:`PASS revisor NSS lector: ${CASOS.length} casos en ${refs[0]}.`);process.exitCode=fallos?1:0;
