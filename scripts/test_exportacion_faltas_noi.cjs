// Faltas e incapacidades para NOI (109-exportacion-faltas-noi.js): núcleo real, Excel real releído y vista en DOM sintético con
// datos ficticios. Sin red, sin Supabase y sin escrituras.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),XLSX=require('xlsx-js-style'),{parseHTML}=require('linkedom');
const fuente=fs.readFileSync('frontend/modulos/109-exportacion-faltas-noi.js','utf8'),vacaciones=fs.readFileSync('frontend/modulos/110-vacaciones-noi.js','utf8'),idse=fs.readFileSync('frontend/modulos/100-reporte-idse.js','utf8');
let n=0;const plano=x=>x===undefined?null:JSON.parse(JSON.stringify(x));
const ok=(c,m)=>{assert(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(plano(a),plano(b),m);n++;};
const base={console,Date,Math,Number,String,Array,Object,Set,Map,JSON,Promise,Error,Intl,RegExp,Symbol,parseInt};
const c={...base};c.globalThis=c;c.window=c;vm.createContext(c);vm.runInContext(fuente,c);
const F=c.PLATINUM_FALTAS_NOI,S={desde:'2026-12-21',hasta:'2026-12-27'};
const ficha=(id,no,x={})=>({id,obra_id:'P1',eliminado:false,estatus:'ACTIVO',no_trab:no,nombres:'NOMBRE '+id,primer_apellido:'PATERNO',segundo_apellido:'MATERNO',fecha_alta:'2026-05-04',fecha_baja:null,fecha_reingreso:null,periodo_pago:'SEMANAL',...x});
const falta=(id,f,x={})=>({id:id+f,obra_id:'P1',retroactivo:false,desde_aplicacion:null,hasta_aplicacion:null,empleado_id:id,fecha_aplicacion:f,id_incidencia:2,clase:'AUSENCIA',estado:'APLICADO',created_at:'2026-12-22T15:00:00Z',...x});
const caso=(id,d,h,x={})=>({id:'c'+id+d,obra_id:'P1',eliminado_en:null,fecha_evento:null,trabajador_id:id,ramo_certificado:'ENFERMEDAD_GENERAL',tipo_certificado:'INICIAL',calificacion_rt:'NO_APLICA',certificado_desde:d,certificado_hasta:h,folio_certificado:'AA000001',estado:'EN_SEGUIMIENTO',created_at:'2026-12-20T15:00:00Z',...x});
const semana=['2026-12-21','2026-12-22','2026-12-23','2026-12-24','2026-12-25','2026-12-26','2026-12-27'];
const correr=x=>F.construir({obraId:'P1',semana:S,...x});
const motivos=r=>r.excluidas.map(x=>[x.trabajador_id,x.desde,x.motivo]);

/* ---------- Plantilla oficial ---------- */
eq(F.COLUMNAS.map(x=>x[1]),['Clave trabajador','Tipo falta','% falta','Certificado IMSS','% pagado por IMSS','Fecha inicio','Fecha fin','Clave tipo de incapacidad','Observaciones'],'encabezados y orden de la plantilla de Aspel NOI 11');
eq(F.HOJA,'Faltas','nombre de la hoja de la plantilla');

/* ---------- Faltas ---------- */
{const r=correr({faltas:[falta('b','2026-12-22'),falta('a','2026-12-23'),falta('a','2026-12-21')],fichas:[ficha('a',10),ficha('b',2)]});
 eq(r.filas.map(x=>[x.clave,x.tipo,x.pct,x.certificado,x.pct_imss,x.desde,x.hasta,x.incapacidad]),[[2,2,100,null,null,'2026-12-22','2026-12-22',null],[10,2,100,null,null,'2026-12-21','2026-12-21',null],[10,2,100,null,null,'2026-12-23','2026-12-23',null]],'un renglón por día, 100 %, ordenado por clave y fecha');}
{const r=correr({faltas:semana.map(f=>falta('a',f)),fichas:[ficha('a',1)]});
 eq([r.filas.length,motivos(r)],[7,[]],'semana completa: 7 faltas, domingo incluido');
 eq(F.resumen(r.filas),{renglones:7,personas:1,faltas:7,incapacidades:0,domingos:1},'resumen');}
{const r=correr({faltas:[falta('a','2026-12-20'),falta('a','2026-12-28'),falta('a','2026-12-21',{estado:'ANULADO'}),falta('a','2026-12-22',{clase:'PERCEPCION'}),falta('a','2026-12-23'),falta('a','2026-12-23',{id:'otra'}),falta('a','2026-12-24',{id_incidencia:9}),falta('a','2026-12-26',{id_incidencia:4})],fichas:[ficha('a',1)]});
 eq(r.filas.map(x=>[x.desde,x.tipo]),[['2026-12-23',2],['2026-12-24',9]],'fuera de la semana, anuladas, otras clases y repetidas no salen; tipo 9 conserva su clave');
 eq(motivos(r),[['a','2026-12-21','ANULADA'],['a','2026-12-26','TIPO']],'un tipo genérico se avisa para captura a mano; la anulada, para borrarla en NOI');}
{const an=(id,f,x={})=>falta(id,f,{estado:'ANULADO',...x}),r=correr({faltas:[an('a','2026-12-21'),falta('a','2026-12-21'),an('a','2026-12-22'),an('a','2026-12-23'),an('b','2026-12-22'),an('b','2026-12-20'),an('c','2026-12-24'),an('d','2026-12-22',{obra_id:'P2'})],casos:[caso('b','2026-12-22','2026-12-24')],fichas:[ficha('a',1),ficha('b',2),ficha('c',3,{estatus:'BAJA',fecha_baja:'2026-12-22'}),ficha('d',4)]});
 eq([r.filas.map(x=>x.clave+x.desde),motivos(r)],[['12026-12-21','22026-12-22'],[['a','2026-12-22','ANULADA'],['a','2026-12-23','ANULADA']]],'anuladas: sólo las que NOI podría conservar; no si se recapturó, la sobrescribe el certificado, no estaba contratado o es de otro centro');}
{const FG=[ficha('otro',5,{obra_id:'P2'}),ficha('sin',null),ficha('cero',0),ficha('papelera',6,{eliminado:true}),ficha('gemelo1',7),ficha('gemelo2',7)],r=correr({faltas:['x','otro','sin','cero','papelera','gemelo1','gemelo2'].map(id=>falta(id,'2026-12-21')),fichas:FG});
 eq([r.filas.length,Object.fromEntries(motivos(r).map(x=>[x[0],x[2]]))],[0,{x:'SIN_FICHA',otro:'OTRO_CENTRO',sin:'SIN_NUMERO',cero:'SIN_NUMERO',papelera:'SIN_FICHA',gemelo1:'NUMERO_REPETIDO',gemelo2:'NUMERO_REPETIDO'}],'sin clave única en el centro no se exporta');
 const k=correr({casos:['x','otro','sin','cero','papelera'].map(id=>caso(id,'2026-12-21','2026-12-22')),fichas:FG});
 eq([k.filas.length,Object.fromEntries(motivos(k).map(x=>[x[0],x[2]]))],[0,{x:'SIN_FICHA',otro:'OTRO_CENTRO',sin:'SIN_NUMERO',cero:'SIN_NUMERO',papelera:'SIN_FICHA'}],'los certificados pasan por los mismos candados');
 const t=correr({faltas:[falta('a','2026-12-21',{obra_id:'P2'})],casos:[caso('b','2026-12-21','2026-12-22',{obra_id:'P2'})],fichas:[ficha('a',1),ficha('b',2)]});
 eq([t.filas.length,motivos(t).map(x=>x[2])],[0,['DE_OTRO_CENTRO','DE_OTRO_CENTRO']],'quien llegó de otro centro: lo capturado allá se avisa aquí');}
{const q=[ficha('q',3,{periodo_pago:'QUINCENAL'}),ficha('s',4)],x={faltas:[falta('q','2026-12-21'),falta('s','2026-12-21')],fichas:q},Q={desde:'2026-12-16',hasta:'2026-12-31',periodicidad:'QUINCENAL'};
 eq([correr(x),correr({...x,semana:Q})].map(r=>[r.filas.map(y=>y.clave),motivos(r).map(y=>y[0]+y[2])]),[[[4],['qPERIODICIDAD']],[[3],['sPERIODICIDAD']]],'cada quien sólo en la nómina de su periodicidad');}
{const re=falta('a','2026-12-16',{retroactivo:true,desde_aplicacion:'2026-12-21',hasta_aplicacion:'2026-12-27'}),f=[ficha('a',1)],anterior={desde:'2026-12-14',hasta:'2026-12-20'};
 eq([correr({faltas:[re],fichas:f}),correr({faltas:[re],fichas:f,semana:anterior}),correr({faltas:[re],fichas:f,semana:{desde:'2026-12-07',hasta:'2026-12-13'}})].map(r=>[r.filas.length,motivos(r)]),[[0,[['a','2026-12-16','AJUSTE']]],[0,[['a','2026-12-16','AJUSTE']]],[0,[]]],'retroactiva: se avisa en su semana y en la que se descuenta, sin exportarla dos veces');
 eq(motivos(correr({faltas:[re],casos:[caso('a','2026-12-14','2026-12-20')],fichas:f,semana:anterior})),[['a','2026-12-16','CUBIERTA']],'retroactiva cubierta por certificado: no se pide capturarla');
 eq(correr({faltas:[falta('a','2026-12-22',{retroactivo:true,desde_aplicacion:'2026-12-21',hasta_aplicacion:'2026-12-27'})],fichas:f}).filas.length,1,'retroactiva dentro de su propia nómina: va normal');}
{const w=ficha('a',1,{estatus:'BAJA',fecha_baja:'2026-12-22'}),r=correr({faltas:semana.slice(0,4).map(f=>falta('a',f)),fichas:[w]});
 eq([r.filas.map(x=>x.desde),motivos(r).map(x=>x[1])],[['2026-12-21','2026-12-22'],['2026-12-23','2026-12-24']],'la falta del día de la baja va; las posteriores no');
 const re=ficha('b',2,{fecha_baja:'2026-12-07',fecha_reingreso:'2026-12-14'});
 eq(['2026-05-03','2026-05-04','2026-12-07','2026-12-10','2026-12-14','2026-12-21'].map(f=>F.contratado(re,f)),[false,true,true,false,true,true],'reingreso: ciclo anterior, hueco y ciclo vigente');
 eq(['2026-12-21','2026-12-22','2026-12-23'].map(f=>F.contratado({...re,estatus:'BAJA',fecha_baja:'2026-12-22'},f)),[true,true,false],'baja después del reingreso');}

{const fichas=[ficha('a',1),ficha('b',2),ficha('c',3),ficha('d',4,{fecha_alta:'2026-12-22'}),ficha('e',5),ficha('f',6),ficha('g',7,{estatus:'BAJA',fecha_baja:'2026-12-26'})],sin=(id,...n)=>semana.filter((_,i)=>!n.includes(i)).map(f=>falta(id,f)),navidad=f=>f==='2026-12-25';
 const r=correr({fichas,faltas:[...sin('a',6),...sin('b',4),...sin('c',2,6),...sin('d',0,6),...sin('e'),...sin('f',4,6),...sin('g',6)]}),ver=(r,...x)=>F.sinDomingo(r,fichas,...x).map(x=>[x.clave,x.fecha]);
 eq(ver(r,S,navidad),[[1,'2026-12-27'],[6,'2026-12-27']],'faltó todos los hábiles sin domingo: avisa, también en semana con festivo; no si el festivo quedó libre, trabajó un día, ingresó o causó baja');
 eq([ver(r,S),ver(r,{desde:'2026-12-16',hasta:'2026-12-31'}),ver(r,{desde:'2026-12-22',hasta:'2027-01-05'}),ver(r,S,f=>f==='2026-12-27')],[[[1,'2026-12-27']],[[1,'2026-12-27']],[],[]],'sin festivo se piden los seis hábiles; en quincena, las semanas que caben completas; si el domingo es festivo no aplica');
 eq(ver(correr({fichas,faltas:sin('a',6),casos:[caso('a','2026-12-27','2026-12-27')]}),S),[],'el domingo cubierto por incapacidad no se pide');
 eq([{id_incidencia:4},{retroactivo:true,desde_aplicacion:'2026-12-28',hasta_aplicacion:'2027-01-03'},{estado:'ANULADO'}].map(x=>ver(correr({fichas,faltas:[...sin('a',6),falta('a','2026-12-27',x)]}),S).length),[0,0,1],'domingo ya capturado que no va en el archivo: no se pide otra vez; anulado, sí');}

/* ---------- Incapacidades ---------- */
{const r=correr({casos:[caso('a','2026-12-12','2027-01-08',{ramo_certificado:'RIESGO_TRABAJO',calificacion_rt:'SI_TRABAJO',folio_certificado:' bb000004 '}),caso('b','2026-12-24','2026-12-25'),caso('m','2026-12-01','2026-12-23',{ramo_certificado:'MATERNIDAD',folio_certificado:'BB000003'})],fichas:[ficha('a',1),ficha('b',2),ficha('m',3)]});
 eq(r.filas.map(x=>[x.clave,x.tipo,x.pct,x.certificado,x.pct_imss,x.desde,x.hasta,x.incapacidad,x.revisar]),[[1,17,100,'BB000004',100,'2026-12-21','2026-12-27',1,false],[2,1,null,'AA000001',null,'2026-12-24','2026-12-25',2,false],[3,1,null,'BB000003',null,'2026-12-21','2026-12-23',3,false]],'ramo a tipo de falta y clave; el certificado se recorta a la nómina');}
{const r=correr({casos:[caso('a','2026-12-21','2026-12-22'),caso('a','2026-12-22','2026-12-23',{folio_certificado:'AA000002'}),caso('b','2026-12-21','2026-12-22',{folio_certificado:'111111'}),caso('c','2026-12-21','2026-12-22',{folio_certificado:null}),caso('d','2026-12-21','2026-12-22',{ramo_certificado:'SIN_CERTIFICADO'}),caso('e','2026-12-21','2026-12-22',{tipo_certificado:'SIN_CERTIFICADO'}),caso('f','2026-12-21','2026-12-22',{estado:'DESCARTADO'}),caso('g','2026-11-01','2026-12-20'),caso('h',null,null)],
  faltas:[falta('a','2026-12-21'),falta('a','2026-12-24'),falta('b','2026-12-21'),falta('d','2026-12-21'),falta('e','2026-12-21')],fichas:['a','b','c','d','e','f','g','h'].map((id,i)=>ficha(id,i+1))});
 eq(r.filas.map(x=>[x.clave,x.clase,x.desde]),[[1,'INCAPACIDAD','2026-12-21'],[1,'FALTA','2026-12-24'],[2,'FALTA','2026-12-21'],[4,'FALTA','2026-12-21'],[5,'FALTA','2026-12-21']],'la falta cubierta por certificado válido no se duplica; si el certificado se detuvo, la falta sigue');
 eq(motivos(r).map(x=>x[0]+x[2]).sort(),['aCUBIERTA','aENCIMADA','bFOLIO','cFOLIO','dSIN_CERTIFICADO','eSIN_CERTIFICADO','fANULADA','hSIN_CERTIFICADO'],'cada incapacidad detenida dice por qué; fuera de fecha no aparece');}
/* Certificado descartado o retirado: NOI lo conserva si ya se importó. */
{const ver=(...casos)=>correr({casos,fichas:[ficha('a',1)]}).excluidas.map(x=>[x.clase,x.desde,x.hasta,x.motivo]),q={estado:'DESCARTADO'},el={eliminado_en:'2026-12-23T00:00:00Z'};
 eq([ver(caso('a','2026-12-14','2026-12-23',q)),ver(caso('a','2026-12-22','2027-01-10',el))],[[['INCAPACIDAD','2026-12-21','2026-12-23','ANULADA']],[['INCAPACIDAD','2026-12-22','2026-12-27','ANULADA']]],'pide borrarlo, con sus fechas dentro de la nómina');
 eq([ver(caso('a','2026-12-22','2026-12-24',q),caso('a','2026-12-22','2026-12-26')),ver(caso('a','2026-12-22','2026-12-24',q),caso('a','2026-12-21','2026-12-24'))],[[],[['INCAPACIDAD','2026-12-22','2026-12-24','ANULADA']]],'vuelto a capturar: sólo si empieza otro día, porque el mismo día se sobrescribe');
 eq([ver(caso('a',null,null,{...el,fecha_evento:'2026-12-22'})),ver(caso('a','2026-12-22','2026-12-24',{...q,folio_certificado:null})),ver(caso('a','2026-12-22','2026-12-24',{...q,tipo_certificado:'SIN_CERTIFICADO'})),ver(caso('a','2026-12-14','2026-12-20',q)),ver(caso('a','2026-12-22','2026-12-24',{...q,obra_id:'P2'}))],[[],[],[],[],[]],'nada si no pudo llegar a NOI en esta nómina');
 ok(F.posteriores(correr({casos:[caso('a','2026-12-22','2026-12-24',el)],fichas:[ficha('a',1)]}),{desde:'2026-12-21',hasta:'2026-12-27'},'2026-12-22T18:00:00Z').otras,'retirado después de cargar NOI: cuenta como cambio posterior');}
ok(correr({casos:[caso('a','2026-12-21','2026-12-22',{ramo_certificado:'RIESGO_TRABAJO'})],fichas:[ficha('a',1)]}).filas[0].revisar,'riesgo de trabajo sin calificación se marca para revisar');
eq(['CERRADO','PENDIENTE_CALIFICACION','PENDIENTE_CERTIFICADO'].map(estado=>correr({casos:[caso('a','2026-12-21','2026-12-22',{estado})],fichas:[ficha('a',1)]}).filas.length),[1,1,1],'con certificado va, sin importar la etapa del caso');
{const rv=(ramo_certificado,calificacion_rt)=>correr({casos:[caso('a','2026-12-21','2026-12-22',{ramo_certificado,calificacion_rt})],fichas:[ficha('a',1)]}).filas.map(x=>[x.tipo,x.revisar])[0];
 eq([rv('RIESGO_TRABAJO','NO_TRABAJO'),rv('RIESGO_TRABAJO','SI_TRABAJO'),rv('RIESGO_TRABAJO','PENDIENTE'),rv('ENFERMEDAD_GENERAL','SI_TRABAJO'),rv('ENFERMEDAD_GENERAL','PENDIENTE')],[[17,true],[17,false],[17,false],[1,true],[1,false]],'ramo y calificación distintos: se marca en los dos sentidos y no se cambia el tipo');}
{const p=x=>caso('a',null,null,{ramo_certificado:'SIN_CERTIFICADO',tipo_certificado:'SIN_CERTIFICADO',folio_certificado:null,estado:'PENDIENTE_CERTIFICADO',fecha_evento:'2026-12-21',...x}),ver=(x,w={})=>motivos(correr({casos:[p(x)],fichas:[ficha('a',1,w)]}));
 eq([ver({}),ver({fecha_evento:null}),ver({fecha_evento:'2026-12-28'}),ver({estado:'CERRADO'}),ver({},{estatus:'BAJA',fecha_baja:'2026-12-01'})],[[['a','2026-12-21','SIN_CERTIFICADO']],[['a','','SIN_CERTIFICADO']],[],[],[]],'caso que espera su certificado: se avisa mientras siga abierto y contratado');
 eq([ver({estado:'EN_SEGUIMIENTO'}).length,ver({fecha_evento:null,created_at:'2026-12-28T15:00:00Z'}),ver({estado:'DESCARTADO'})],[1,[],[]],'también si el seguimiento cambió de etapa; sin fecha del evento, no antes de su captura');}
eq(correr({casos:[caso('a','2026-12-12','2026-12-23',{semanas:[{detalle_dias:[{fecha:'2026-12-20',pagador:'EMPRESA'},{fecha:'2026-12-21',pagador:'EMPRESA'},{fecha:'2026-12-22',pagador:'IMSS'}]},{detalle_dias:null}]})],fichas:[ficha('a',1)]}).filas.map(x=>[x.desde,x.hasta,x.empresa]),[['2026-12-21','2026-12-23',['2026-12-21']]],'días que paga la empresa: el certificado va completo y se señalan');
eq(motivos(correr({casos:[caso('a','2026-12-21','2026-12-22')],fichas:[ficha('a',1,{estatus:'BAJA',fecha_baja:'2026-12-18'})]})),[['a','2026-12-21','FUERA_DE_CONTRATO']],'certificado posterior a la baja: se detiene a la vista');
eq(correr({casos:[caso('a','2026-12-12','2027-01-08')],fichas:[ficha('a',1,{estatus:'BAJA',fecha_baja:'2026-12-23'})]}).filas.map(x=>[x.desde,x.hasta,x.dias]),[['2026-12-21','2026-12-23',3]],'la incapacidad termina con la baja');
eq(Object.keys(F.MOTIVOS).length,16,'todos los motivos tienen texto');

/* ---------- Capturas posteriores al reporte de NOI ---------- */
{const f=correr({faltas:[falta('a','2026-12-21'),falta('b','2026-12-21',{created_at:'2026-12-22T18:00:00+00:00'}),falta('b','2026-12-22',{created_at:'2026-12-22T18:00:05+00:00'})],fichas:[ficha('a',1),ficha('b',2)]}).filas;
 const pos=(r,t,s=S)=>{const p=F.posteriores(r,s,t),k=xs=>xs.map(x=>[x.clave,x.dias]).sort();return [k(p.capturadas),k(p.editadas),p.otras];};
 eq([pos({filas:f},'2026-12-22T17:00:00.5+00:00'),pos({filas:f},'2026-12-23T00:00:00Z')],[[[[2,2]],[],false],[[],[],false]],'sólo lo capturado después de cargar NOI');
 const r=correr({casos:[caso('a','2026-12-21','2026-12-23',{updated_at:'2026-12-24T18:00:00Z'}),caso('b','2026-12-21','2026-12-22',{folio_certificado:'123',created_at:'2026-12-24T18:00:00Z'})],faltas:[falta('c','2026-12-22',{id_incidencia:4,created_at:'2026-12-24T18:00:00Z'}),falta('a','2026-12-22',{created_at:'2026-12-24T18:00:00Z'}),falta('d','2026-12-22',{created_at:'2026-12-24T18:00:00Z'})],fichas:[ficha('a',1),ficha('b',2),ficha('c',3),ficha('d',4,{estatus:'BAJA',fecha_baja:'2026-12-21'})]});
 eq(pos(r,'2026-12-23T18:00:00Z'),[[[2,2],[3,1]],[[1,3]],true],'capturas detenidas cuentan; el caso editado va aparte; las cubiertas o fuera de contrato sólo se mencionan');
 const re=correr({faltas:[falta('a','2026-12-16',{retroactivo:true,desde_aplicacion:'2026-12-21',hasta_aplicacion:'2026-12-27',created_at:'2026-12-26T18:00:00Z'})],fichas:[ficha('a',1)]});
 eq([pos(re,'2026-12-25T18:00:00Z'),pos(re,'2026-12-25T18:00:00Z',{desde:'2026-12-14',hasta:'2026-12-20'})],[[[[1,1]],[],false],[[],[],true]],'retroactiva: cuenta en la nómina que la descuenta, no en la de su fecha');
 const pg=correr({casos:[caso('a','2026-12-21','2026-12-24',{semanas:[{detalle_dias:[{fecha:'2026-12-21',pagador:'IMSS'}],updated_at:'2026-12-26T18:00:00Z'},{detalle_dias:[{fecha:'2026-12-28',pagador:'IMSS'}],updated_at:'2026-12-30T18:00:00Z'}]}),caso('b',null,null,{estado:'PENDIENTE_CERTIFICADO',created_at:'2026-12-26T18:00:00Z',fecha_evento:'2026-12-22'})],fichas:[ficha('a',1),ficha('b',2)]});
 eq([pos(pg,'2026-12-25T18:00:00Z'),pos(pg,'2026-12-29T18:00:00Z')],[[[],[[1,4]],true],[[],[],false]],'cambiar quién paga los días de esta nómina cuenta como edición; un caso sin certificado se menciona');}

/* ---------- Excel ---------- */
{const r=correr({faltas:[falta('b','2026-12-22')],casos:[caso('a','2026-12-12','2027-01-08',{ramo_certificado:'RIESGO_TRABAJO'})],fichas:[ficha('a',12),ficha('b',40)]});
 const wb=XLSX.read(XLSX.write(F.libro(XLSX,r.filas),{type:'buffer',bookType:'xlsx'}),{type:'buffer',cellNF:true}),ws=wb.Sheets.Faltas;
 eq([wb.SheetNames,ws['!ref']],[['Faltas'],'A1:I3'],'una hoja, encabezado en la fila 1 y nueve columnas');
 eq(['A2','B2','C2','D2','E2','H2'].map(k=>[ws[k].t,ws[k].v]),[['n',12],['n',17],['n',100],['s','AA000001'],['n',100],['n',1]],'números como número y certificado como texto');
 eq(['F2','G2','F3','G3'].map(k=>[ws[k].t,XLSX.SSF.format('dd/mm/yyyy',ws[k].v),ws[k].z]),[['n','21/12/2026','dd/mm/yyyy'],['n','27/12/2026','dd/mm/yyyy'],['n','22/12/2026','dd/mm/yyyy'],['n','22/12/2026','dd/mm/yyyy']],'fechas reales de Excel');
 eq(['D3','E3','H3','I3'].map(k=>ws[k]?.v??null),[null,null,null,null],'la falta deja vacías las columnas de incapacidad');
 ok(!Object.keys(ws).some(k=>ws[k]?.f),'sin fórmulas');}
ok(!/\.(insert|update|upsert|delete)\(|\.rpc\(/.test(fuente),'el módulo no escribe');
ok(!/sal_semanal|\bsdi?\b|sueldo_/i.test(fuente.replace(/\/\*[\s\S]*?\*\//g,'')),'no lee ni usa sueldos');

/* ---------- Vista ---------- */
(async()=>{
 const {document}=parseHTML('<!doctype html><html><body><div id="modals"></div></body></html>');
 const v={...base,document,XLSX};v.globalThis=v;v.window=v;vm.createContext(v);
 vm.runInContext('var OBRA=null;function modal(h,w){document.getElementById("modals").innerHTML=\'<div class="modal \'+w+\'">\'+h+\'</div>\';}function closeModal(){document.getElementById("modals").innerHTML="";}var AVISOS=[],SALUD={salud:true};function toast(m){AVISOS.push(m);}async function ctrlPermisoSalud(){return SALUD;}function semanaBaseObra(o){return o.fecha_inicio;}',v);
 vm.runInContext(idse,v);vm.runInContext(fuente,v);vm.runInContext(vacaciones,v);v.sb={rpc:async()=>({data:{archivos:[]}})};v.diasVacaciones=a=>a<1?0:12;
 const tablas={incidencias_empleados:[...semana.map(f=>falta('a',f)),falta('b','2026-12-14',{created_at:'2026-12-22T18:00:00Z'})],control_casos_imss:[caso('c','2026-12-12','2027-01-08',{ramo_certificado:'RIESGO_TRABAJO'})],
  trabajadores:[ficha('a',10),ficha('b',20),ficha('c',30)],vacaciones:[],prima_pagos:[],control_cierres_nomina:[{obra_id:'P1',desde:'2026-12-14',hasta:'2026-12-20',archivo_noi:'NOMINA PRUEBA.xlsx',noi:[{created_at:'2026-12-18T18:00:00.5+00:00'}]}]};
 const consultas=[];let ctx={},retener=null,fallo=null;
 const consulta=t=>{const q={t,sel:'',f:[]};const p=new Proxy({},{get:(_,k)=>k==='q'?q:(...a)=>{if(k==='select')q.sel=a[0];else q.f.push([k,...a]);return p;}});return p;};
 v.PLATINUM_PERSONAL={contexto:()=>ctx,vigente:x=>x===ctx,leer:async(t,k,f)=>{const q=f(consulta(t)).q;consultas.push(q);if(retener)await retener;if(fallo&&(fallo===t||k.endsWith(':'+fallo)))throw Error('sin conexión');
  const pk=x=>x.empleado_id||x.trabajador_id,campo=(x,c)=>c.startsWith('trabajadores.')?tablas.trabajadores.find(w=>w.id===pk(x))?.[c.slice(13)]:c.startsWith('snapshot->>')?x[c.slice(11)]:x[c];
  const op=(a,o,b)=>o==='eq'?a!=null&&String(a)===String(b):o==='neq'?a!=null&&String(a)!==String(b):o==='is'?(b==='null'||b===null?a==null:String(a)===String(b)):o==='gte'?a!=null&&a>=b:o==='lte'?a!=null&&a<=b:o==='in'?b.includes(a):assert.fail('operador '+o);
  const partes=s=>{const r=[];let p=0,i=0;[...s].forEach((ch,j)=>{if(ch==='(')p++;if(ch===')')p--;if(ch===','&&!p){r.push(s.slice(i,j));i=j+1;}});assert.equal(p,0,'paréntesis de or');r.push(s.slice(i));return r;};
  const cond=(x,s)=>{const g=/^(and|or)\((.*)\)$/.exec(s);if(g)return partes(g[2])[g[1]==='and'?'every':'some'](y=>cond(x,y));const [c,o,...b]=s.split('.');assert(c in x,'columna '+c);return op(x[c],o,b.join('.'));};
  const filas=tablas[t].filter(x=>q.f.every(([m,c,o,b])=>m==='or'?partes(c).some(s=>cond(x,s)):m==='not'?!op(campo(x,c),o,b):m==='limit'?true:op(campo(x,c),m,o)));
  return {filas:plano(filas)};}};
 v.PLATINUM_PERIODOS={estricto:()=>false,fechaLocal:()=>'2026-12-23',cargar:async()=>({periodos:[]})};
 const $=id=>document.getElementById(id),A=v.PLATINUM_FALTAS_NOI,filas=()=>[...document.querySelectorAll('#fnoi-tabla tbody tr')].map(tr=>[...tr.children].map(td=>td.textContent));
 await A.abrir();ok(v.AVISOS.pop().includes('Selecciona un centro'),'sin centro no abre');
 v.OBRA={id:'P1',nombre:'INFONAVIT PRUEBA',empresa_codigo:'PLATINUM',fecha_inicio:'2026-03-30'};
 const abriendo=A.abrir();ok($('fnoi-excel').disabled&&$('fnoi-estado').textContent.includes('Consultando'),'sin Excel mientras consulta');await abriendo;
 eq($('fnoi-estado').textContent,'7 días de falta y 1 incapacidad · 2 personas · Semana 39 · 21–27 dic 2026 · Ejercicio 2026','abre en la nómina vigente del centro con su conteo');
 eq([filas().length,filas()[0].slice(0,7),filas()[7].slice(0,7)],[8,['10','PATERNO MATERNO NOMBRE a','Falta','2','21/12/2026','21/12/2026',''],['30','PATERNO MATERNO NOMBRE c','Incapacidad · riesgo de trabajo','17','21/12/2026','27/12/2026','AA000001']],'tabla con lo que lleva el Excel');
 ok($('fnoi-avisos').textContent.includes('#30')&&$('fnoi-avisos').textContent.includes('no está calificado así'),'riesgo de trabajo sin calificar: aviso');
 ok(!consultas.some(q=>/sal_semanal|sd\b|sdi/.test(q.sel)),'no se consultan sueldos');
 ok(!/no tienen el domingo|descanso obligatorio/.test($('fnoi-avisos').textContent),'semana completa sin festivo: sin avisos');
 {const todas=tablas.incidencias_empleados,con=async(...f)=>{tablas.incidencias_empleados=todas.filter(x=>!f.includes(x.fecha_aplicacion));await $('fnoi-recargar').onclick();return $('fnoi-avisos').textContent;};
  v.PLATINUM_JORNADA={descansosObligatorios:a=>[{fecha:a+'-12-25'}]};
  ok(/descanso obligatorio, que se deja libre.*#10 .*\(25\/12\/2026\)/.test(await con()),'falta capturada en festivo: se señala');
  ok(!/no tienen el domingo|descanso obligatorio/.test(await con('2026-12-25')),'festivo libre y domingo capturado: correcto, sin avisos');
  ok(/no tienen el domingo.*#10 .*\(27\/12\/2026\)/.test(await con('2026-12-25','2026-12-27')),'festivo libre y sin domingo: dice a quién y qué día');
  delete v.PLATINUM_JORNADA;await con();}
 const escritos=[],bitacora=[];v.XLSX={...XLSX,writeFile:(wb,nombre,o)=>escritos.push({wb,nombre,tipo:o?.bookType})};v.registrarExportacion=async(wb,nombre)=>bitacora.push([nombre,plano(wb.__auditObraIds)]);
 {const g=[...document.querySelectorAll('#fnoi-root ~ * details,#modals details')].map(d=>d.textContent).filter(t=>/Cómo importar/.test(t));
  ok(g.length===2&&g.every(t=>/ciérralo antes[^]*Agregar información[^]*Si ya habías importado esta nómina[^]*primero con Actualizar información[^]*registro no existente[^]*después con Agregar información/.test(t)),'las dos guías: cerrar el archivo, agregar y, si se repite, actualizar primero');}
 await $('fnoi-excel').onclick();
 ok(/«Agregar información»; si ya habías importado esta nómina, primero con «Actualizar información»/.test(v.AVISOS.at(-1)),'el aviso al generar dice con qué opción se importa');
 eq([escritos[0].nombre,escritos[0].wb.Sheets.Faltas['!ref'],bitacora],['NOI_FALTAS_PLATINUM_INFONAVIT_PRUEBA_2026_S39.xls','A1:I9',[['NOI_FALTAS_PLATINUM_INFONAVIT_PRUEBA_2026_S39.xls',['P1']]]],'Excel con centro y semana, registrado en la bitácora de exportaciones');
 // Semana anterior, con el reporte de NOI ya cargado y una falta capturada después.
 const sel=$('fnoi-semana'),s38=A._estado().semanas.find(s=>s.numero===38);await sel.onchange({target:{value:s38.id}});
 ok($('fnoi-estado').textContent.startsWith('1 día de falta y 1 incapacidad'),'cambia de semana y vuelve a consultar');
 ok(/18\/12\/2026.*NOMINA PRUEBA\.xlsx.*2 personas, así que NOI pudo pagar completo: #20 .*\(1 día\), #30 .*\(7 días\)/.test($('fnoi-avisos').textContent),'avisa quién quedó fuera de la nómina ya calculada');
 // Sin permiso de salud no se consultan certificados y se dice.
 v.SALUD={salud:false};consultas.length=0;await $('fnoi-recargar').onclick();
 ok(!consultas.some(q=>q.t==='control_casos_imss')&&$('fnoi-avisos').textContent.includes('no ve incapacidades')&&filas().length===1,'sin permiso de salud: sólo faltas');
 ok(!$('fnoi-excel').disabled&&/puede tener certificado/.test($('fnoi-avisos').textContent)&&/incapacidades no se revisaron|editaron faltas/.test($('fnoi-avisos').textContent),'y advierte que alguna falta puede tener certificado');
 v.SALUD={salud:false,error:'x'};await $('fnoi-recargar').onclick();ok($('fnoi-avisos').textContent.includes('No se pudo comprobar')&&$('fnoi-excel').disabled,'permiso no comprobado: no se genera hasta reintentar');v.SALUD={salud:true};
 // Lo que el servidor simulado debe filtrar: casos retirados, capturas y cierres de otro centro.
 await $('fnoi-recargar').onclick();
 {const n0=filas().length,x=[caso('b','2026-12-16','2026-12-20',{eliminado_en:'2026-12-17T00:00:00Z'}),caso('z','2026-12-14','2026-12-20',{obra_id:'P2'})];
  tablas.control_casos_imss.push(...x);tablas.incidencias_empleados.push(falta('z','2026-12-15',{obra_id:'P2'}));tablas.trabajadores.push(ficha('z',10,{obra_id:'P2'}));await $('fnoi-recargar').onclick();
  eq([filas().length,[...document.querySelectorAll('#fnoi-excluidas tbody tr')].map(tr=>[tr.children[2].textContent,/bórrala allá/.test(tr.textContent)]),/faltas o incapacidades se anularon.*16\/12\/2026/.test($('fnoi-avisos').textContent)],[n0,[['Incapacidad · enfermedad general',true]],true],'el certificado retirado se pide borrar en NOI; personas de otro centro no aparecen');tablas.control_casos_imss.splice(-2,1);
  tablas.trabajadores.find(w=>w.id==='z').obra_id='P1';tablas.trabajadores.find(w=>w.id==='z').no_trab=77;await $('fnoi-recargar').onclick();
  eq([filas().length,[...document.querySelectorAll('#fnoi-excluidas tbody tr')].map(tr=>[tr.children[0].textContent,tr.children[2].textContent,/centro anterior/.test(tr.textContent)])],[n0,[['77','Incapacidad · enfermedad general',true],['77','Falta',true]]],'quien llegó de otro centro se avisa en «No van en el archivo»');
  tablas.control_casos_imss.splice(-1);tablas.incidencias_empleados.pop();tablas.trabajadores.pop();}
 // Avisos: certificado que sustituye faltas, días que paga la empresa, retroactivas y pendientes, cada quien con su motivo.
 {const t0=plano(tablas);
  tablas.incidencias_empleados.push(falta('c','2026-12-14'),falta('c','2026-12-15'),falta('b','2026-12-08',{retroactivo:true,desde_aplicacion:'2026-12-14',hasta_aplicacion:'2026-12-20'}),falta('a','2026-12-17',{id_incidencia:4}),falta('b','2026-12-16',{estado:'ANULADO'}),falta('b','2026-12-09',{retroactivo:true,desde_aplicacion:'2026-12-14',hasta_aplicacion:'2026-12-27'}));
  tablas.control_casos_imss=[caso('c','2026-12-14','2026-12-15',{semanas:[{detalle_dias:[{fecha:'2026-12-14',pagador:'EMPRESA'},{fecha:'2026-12-15',pagador:'IMSS'}]}],calificacion_rt:'SI_TRABAJO'}),caso('a',null,null,{estado:'PENDIENTE_CERTIFICADO',ramo_certificado:'SIN_CERTIFICADO',fecha_evento:'2026-12-18'}),caso('a',null,null,{id:'sinfecha',estado:'EN_SEGUIMIENTO',folio_certificado:null,created_at:'2026-12-10T15:00:00Z'})];
  await $('fnoi-recargar').onclick();eq($('fnoi-estado').getAttribute('role'),'status','lectura completa');const av=$('fnoi-avisos').textContent,ex=[...document.querySelectorAll('#fnoi-excluidas tbody tr')].map(tr=>[tr.children[0].textContent,tr.children[3].textContent,tr.children[4].textContent]);
  ok(/bórralas en NOI: #20 [^#]*\(16\/12\/2026\), #30 [^#]*\(15\/12\/2026\)\./.test(av),'falta sustituida por certificado: pide borrar sólo la que NOI no sobrescribe');
  ok(/los paga la empresa.*#30 [^#]*\(14\/12\/2026\)\./.test(av),'días que paga la empresa, con fecha');
  ok(/calificó el caso como tal: #30 /.test(av),'calificado como riesgo con otro ramo: aviso propio');
  eq(ex,[['10','Sin fecha, 18/12/2026','Falta el certificado del IMSS o sus datos'],
   ['10','17/12/2026','Tipo de falta sin equivalencia automática. Captúrala a mano'],
   ['20','08/12/2026','Falta retroactiva. Si no la cubre un certificado, captúrala a mano en la nómina de NOI que la descuenta: 14/12/2026 al 20/12/2026'],
   ['20','09/12/2026','Falta retroactiva. Si no la cubre un certificado, captúrala a mano en la nómina de NOI que la descuenta: 14/12/2026 al 27/12/2026'],
   ['20','16/12/2026','Se anuló en la plataforma. Si ya estaba en NOI, bórrala allá'],
   ['30','14/12/2026, 15/12/2026','Ese día ya va como incapacidad. Si ya estaba en NOI como falta, bórrala allá']],'cada persona con sus fechas y su motivo');
  Object.assign(tablas,t0);}
 // Una lectura de apoyo fallida no detiene; la de faltas sí y no deja generar.
 fallo='control_cierres_nomina';await $('fnoi-recargar').onclick();ok(!$('fnoi-excel').disabled&&$('fnoi-avisos').textContent.includes('No se pudo revisar si esta semana'),'sin historial de NOI se puede generar y se dice');
 for(const t of ['incidencias_empleados','control_casos_imss','trabajadores']){fallo=t;await $('fnoi-recargar').onclick();eq([$('fnoi-excel').disabled,$('fnoi-estado').getAttribute('role'),filas().length],[true,'alert',0],'si falla '+t+' no hay archivo parcial');}fallo=null;
 // Respuesta tardía al cambiar de centro.
 let soltar;retener=new Promise(r=>soltar=r);const vieja=$('fnoi-recargar').onclick();v.OBRA={...v.OBRA,id:'P2',nombre:'OTRO CENTRO'};ctx={};soltar();retener=null;await vieja;
 eq([$('fnoi-excel').disabled,filas().length],[true,0],'la respuesta del centro anterior se descarta');
 const antes=escritos.length;await $('fnoi-excel').onclick();eq(escritos.length,antes,'no se genera con otro centro activo');
 v.OBRA.id='P3';tablas.incidencias_empleados=[];tablas.control_casos_imss=[];await A.abrir();
 ok($('fnoi-excel').disabled&&$('fnoi-estado').textContent.startsWith('Sin faltas ni incapacidades')&&filas()[0][0].includes('No hay faltas ni incapacidades')&&$('fnoi-excel-vac').disabled&&$('fnoi-vac').hidden,'semana sin faltas: no se genera un archivo vacío');
 // Quincenas: centro PLATINUM que paga por quincena y calendario estricto (JIRE).
 {const Q=(id,d,h,n)=>({periodo_id:id,clase:'ORDINARIO',es_principal:true,periodicidad:'QUINCENAL',anio:2026,ejercicio:2026,semana:n,numero_noi:n,desde:d,hasta:h}),per=[Q('q23','2026-12-01','2026-12-15',23),Q('q24','2026-12-16','2026-12-31',24)];
  tablas.trabajadores.push(ficha('k',8,{obra_id:'P4',periodo_pago:'QUINCENAL'}));tablas.incidencias_empleados=['2026-12-15','2026-12-17','2026-12-22'].map(f=>falta('k',f,{obra_id:'P4'}));
  v.PLATINUM_PERIODOS={...v.PLATINUM_PERIODOS,cargar:async()=>({periodos:per})};v.OBRA={id:'P4',nombre:'QUINCENAL PRUEBA',empresa_codigo:'PLATINUM',fecha_inicio:'2026-03-30'};await A.abrir();
  eq([/NOI 24 · 16–31 dic 2026 · Quincenal/.test($('fnoi-estado').textContent),filas().map(x=>x[4])],[true,['17/12/2026','22/12/2026']],'abre en la quincena vigente, sin mezclar la anterior');
  v.PLATINUM_PERIODOS={...v.PLATINUM_PERIODOS,cargar:async()=>({periodos:per.slice(0,1)})};await A.abrir();A._estado().semana=null;A._estado().semanas=[];await $('fnoi-recargar').onclick();
  eq([/NOI 23 · /.test($('fnoi-estado').textContent),/quincena vigente no está documentada/.test($('fnoi-avisos').textContent)],[true,true],'sin la quincena vigente: abre en la última documentada y lo dice');
  v.PLATINUM_PERIODOS={...v.PLATINUM_PERIODOS,cargar:async()=>({periodos:per})};await A.abrir();ok(!/no está documentada/.test($('fnoi-avisos').textContent),'documentada: sin aviso');
  const s39=A._estado().semanas.find(s=>s.numero===39&&s.periodicidad==='SEMANAL');await $('fnoi-semana').onchange({target:{value:s39.id}});
  eq([$('fnoi-excel').disabled,/no es de este tipo/.test($('fnoi-excluidas').textContent)],[true,true],'en una semana, las personas quincenales no se exportan y se dice');
  v.PLATINUM_PERIODOS={...v.PLATINUM_PERIODOS,estricto:()=>true};v.OBRA={...v.OBRA,id:'P5',empresa_codigo:'JIRE'};tablas.trabajadores.find(w=>w.id==='k').obra_id='P5';tablas.incidencias_empleados.forEach(x=>x.obra_id='P5');await A.abrir();
  eq([A._estado().semanas.length,filas().length],[2,2],'calendario estricto: sólo los periodos documentados');}
 // Vacaciones en la misma ventana: tabla propia, segundo Excel, avisos y números cotejados con los recibos.
 {const vac=(id,d,h,dias,x={})=>({id:'v'+id+d+(x.activo===false?'q':''),trabajador_id:id,obra_id:'P6',tipo:'VACACIONES',fecha_inicio:d,fecha_fin:h,dias,notas:'',activo:true,created_at:'2026-12-22T19:00:00Z',...x}),R=(id,no,alta,previo=no)=>({formato:'XML',documento_id:'d',trabajador_id:id,datos:{numero_empleado_documento:String(no),hasta:'2026-12-20',ciclo_inicio_documento:alta,resultado:{numero:String(previo)}}});
  v.PLATINUM_PERIODOS={...v.PLATINUM_PERIODOS,estricto:()=>false,cargar:async()=>({periodos:[]})};v.PLATINUM_JORNADA={descansosObligatorios:a=>[{fecha:a+'-12-25'}]};v.OBRA={id:'P6',nombre:'VACACIONES PRUEBA',empresa_codigo:'PLATINUM',fecha_inicio:'2026-03-30'};
  const F6=(id,no,x={})=>ficha(id,no,{obra_id:'P6',fecha_alta:'2024-02-01',...x});tablas.trabajadores=[F6('p',10),F6('q',53),F6('r',12,{fecha_alta:'2026-06-01'}),F6('s',60)];tablas.incidencias_empleados=[falta('q','2026-12-22',{obra_id:'P6'}),falta('p','2026-12-22',{obra_id:'P6'}),falta('s','2026-12-23',{obra_id:'P6'})];tablas.control_casos_imss=[];
  tablas.vacaciones=[vac('p','2026-12-21','2026-12-26',5),vac('q','2026-12-24','2026-12-24',1),vac('r','2026-12-21','2026-12-22',2),vac('s','2026-12-26','2026-12-26',1,{activo:false})];tablas.prima_pagos=[{trabajador_id:'p',periodo:2027,fecha_pago:'2026-02-10',activo:true}];
  tablas.control_cierres_nomina=[{obra_id:'P6',desde:'2026-12-21',hasta:'2026-12-27',archivo_noi:'NOI S39.xlsx',noi:[{created_at:'2026-12-22T18:00:00Z'}]}];
  let recibos=[R('p',10,'2026-11-30'),R('q',49,'2024-02-01',53)],pedidas=0;v.sb={rpc:async(f,p)=>{pedidas++;assert.equal(p.p_accion,'CONTEXTO');return {data:{archivos:p.p_datos.contexto.semana===38?recibos:[]}};}};
  await A.abrir();const av=()=>$('fnoi-avisos').textContent,tv=()=>[...document.querySelectorAll('#fnoi-vac tbody tr')].map(tr=>[...tr.children].map(td=>td.textContent));
  eq($('fnoi-estado').textContent,'2 días de falta y 0 incapacidades · 2 personas · 4 días de vacaciones de 1 persona · Semana 39 · 21–27 dic 2026 · Ejercicio 2026','cuenta faltas y vacaciones');
  eq(tv(),[['21',1],['23',2],['24',3],['26',4]].map(([d,n])=>['10','PATERNO MATERNO NOMBRE p',d+'/12/2026',n+' de 12','2','0.00','27/12/2026']),'tabla de vacaciones sin el día con falta ni el festivo, con lo que lleva y su prima en 0');
  ok(/cargaría a otra persona.*#53 PATERNO MATERNO NOMBRE q \(en NOI es el #49\)\. Si ya importaste algo con ese número, revísalo en NOI\./.test(av())&&!filas().some(x=>x[0]==='53'),'número distinto en NOI: ni su falta ni sus vacaciones salen');
  ok(/aún no tiene recibo: #60 /.test(av()),'centro con números distintos: señala a quien falta comprobar');
  ok(/otra fecha de alta.*#10 .*\(en NOI 30\/11\/2026, en su ficha 01\/02\/2024\)/.test(av()),'fecha de alta de NOI con la que podría rechazar las vacaciones');
  ok(/Pronto cumplen otro año y no llegan al 80 % de sus días\. Su prima se debe igual.*#53 PATERNO MATERNO NOMBRE q \(01\/02\/2027, lleva 1 de 12, prima de 3\.00 días\), #60 .*\(01\/02\/2027, lleva 0 de 12, prima de 3\.00 días\)\./.test(av()),'a quién se le acaba el año sin su prima, también sin vacaciones en esta nómina');
  ok(!/#10 [^,.]*\(01\/02\/2027|#12 [^,.]*prima de|no lleva su prima|antes de esta nómina|pago de prima de ese año/.test(av()),'ni a quien ya la tiene registrada ni a quien no cumple un año');
  ok(/registraron vacaciones\. Revisa si NOI ya las tiene y, si les toca, su prima: #10 /.test(av()),'vacaciones registradas después de cargar NOI');
  ok(/no van porque se quitaron en Vacaciones\. Si ya los habías importado, bórralos en NOI: #60 [^#]*\(26\/12\/2026\)\./.test(av())&&/no van porque tienen falta\.[^#]*#10 [^#]*\(22\/12\/2026; sí va con 4 otros días\)\./.test(av())&&!/posteriores a su baja/.test(av()),'días que ya no van: cada causa por separado y con lo que sí va');
  eq([...document.querySelectorAll('#fnoi-excluidas tbody tr')].map(tr=>[tr.children[0].textContent,tr.children[2].textContent,tr.children[3].textContent,tr.children[4].textContent.slice(0,34)]),[['10','Vacaciones','22/12/2026','Ese día también tiene falta. Deja '],['12','Vacaciones','21/12/2026 – 22/12/2026','Adelantadas: aún no cumple un año '],['53','Falta','22/12/2026','En NOI tiene otro número en esta n'],['53','Vacaciones','24/12/2026','En NOI tiene otro número en esta n'],['60','Vacaciones','26/12/2026','Se quitó en la plataforma. Si ya e']],'«No van» junta faltas y vacaciones con su motivo');
  const n0=escritos.length;await $('fnoi-excel-vac').onclick();const x=escritos[n0];eq([x.nombre,x.wb.SheetNames,x.wb.Sheets.Vacaciones['!ref'],bitacora[bitacora.length-1]],['NOI_VACACIONES_PLATINUM_VACACIONES_PRUEBA_2026_S39.xls',['Vacaciones'],'A1:F5',['NOI_VACACIONES_PLATINUM_VACACIONES_PRUEBA_2026_S39.xls',['P6']]],'Excel de vacaciones aparte, también en la bitácora');
  await $('fnoi-excel').onclick();eq(escritos[n0+1].wb.Sheets.Faltas['!ref'],'A1:I3','y el de faltas no lleva al #53');
  {const registrar=v.registrarExportacion,n1=escritos.length;v.registrarExportacion=async()=>{throw Error('Failed to fetch');};await $('fnoi-excel-vac').onclick();eq(escritos.length,n1,'si la descarga no se pudo registrar, el Excel no se entrega');v.registrarExportacion=registrar;}
  // Prima: la del año completo al llegar al 80 % de los días. El 22 tiene falta y no cuenta.
  {const V0=tablas.vacaciones,P0=tablas.prima_pagos,I0=tablas.incidencias_empleados,W0=tablas.trabajadores,fila=()=>tv().map(x=>[x[2].slice(0,2),x[3],x[5]]),con=async(vs,ps=[])=>{tablas.vacaciones=vs;tablas.prima_pagos=ps;await $('fnoi-recargar').onclick();},pago=(f,periodo=2027)=>({trabajador_id:'p',periodo,fecha_pago:f,activo:true});
   const ocho=vac('p','2026-03-02','2026-03-10',8),aqui=vac('p','2026-12-21','2026-12-24',4),SIN=[['21','9 de 12','0.00'],['23','10 de 12','0.00'],['24','11 de 12','0.00']],CON=SIN.map(x=>[x[0],x[1],x[0]==='23'?'3.00':'0.00']);
   await con([ocho,aqui],P0);eq([fila(),/no lleva su prima porque ya tiene un pago registrado de ese año\. Si fue parcial, revisa[^#]*#10 [^#]*\(10\/02\/2026\)\./.test(av())],[SIN,true],'ya registrada: no se paga dos veces y se dice');
   await con([ocho,aqui]);eq([fila(),/· 3 días de vacaciones de 1 persona · prima del año de 1 persona ·/.test($('fnoi-estado').textContent),/Cuando NOI la pague, regístrala en Vacaciones › Registrar pago[^#]*#10 [^#]*\(prima de 3\.00 días\)\./.test(av())],[CON,true,true],'llega a 10 el 23: ese renglón lleva la del año y se pide registrarla');
   const n1=escritos.length;await $('fnoi-excel-vac').onclick();eq([['F2','F3','F4'].map(k=>escritos[n1].wb.Sheets.Vacaciones[k].v),escritos[n1].tipo,/\.xls$/.test(escritos[n1].nombre)],[[0,3,0],'biff8',true],'y así va en el Excel, en formato 97-2003');
   await con([ocho,aqui],[pago('2026-12-27')]);eq([fila(),/pago de prima de ese año.*#10 .*\(27\/12\/2026\)/.test(av()),/Cuando NOI la pague/.test(av())],[CON,true,false],'registrada con esta misma nómina: el archivo la conserva y pide revisar');
   await con([vac('p','2026-03-02','2026-03-12',10),vac('p','2026-12-21','2026-12-21',1)]);eq([fila(),/Llegaron al 80 % de sus días antes de esta nómina y su prima no está registrada.*regístrala en Vacaciones[^#]*#10 [^#]*\(lleva 11 de 12, prima de 3\.00 días\)/.test(av())],[[['21','11 de 12','0.00']],true],'llegó en otra nómina: se avisa mientras no conste su pago');
   await con([ocho,vac('p','2026-12-14','2026-12-14',1,{activo:false}),vac('p','2026-12-15','2026-12-15',1),aqui]);eq([fila()[0],/con días que ya no cuentan [^#]*habían llegado al 80 % en otra nómina[^#]*regístrala en Vacaciones › Registrar pago: #10 /.test(av()),/Cuando NOI la pague/.test(av())],[['21','10 de 12','3.00'],true,false],'si con un día que se quitó ya había llegado, pide revisar que NOI no la haya pagado');
   tablas.incidencias_empleados=[];tablas.trabajadores=W0.map(w=>w.id==='p'?{...w,no_trab:null}:w);await con([ocho,aqui]);ok(tv().length===0&&/el archivo no lleva su prima porque esos días no van\. Si NOI no la ha pagado[^#]*regístrala[^#]*: Sin número PATERNO MATERNO NOMBRE p \(prima de 3\.00 días\)/.test(av()),'llega en días que no van: la prima se corrige o se captura a mano');
   await con([ocho,aqui],[pago('2026-12-27')]);ok(!/captura su prima a mano/.test(av())&&/ya tiene un pago registrado de ese año[^#]*Sin número PATERNO/.test(av()),'si ya se registró, no se pide capturarla otra vez');
   tablas.trabajadores=W0.map(w=>w.id==='p'?{...w,estatus:'BAJA',fecha_baja:'2026-12-21'}:w);await con([ocho,aqui]);ok(/Causan baja en esta nómina y la prima de su año cumplido no está registrada como pagada\. El finiquito[^#]*#10 [^#]*\(prima de 3\.00 días\)\./.test(av())&&/no van porque son posteriores a su baja/.test(av())&&!/captura su prima a mano|Llegaron al 80/.test(av()),'se va sin llegar: falta la prima del año cumplido y no se pide capturarla aquí');
   tablas.trabajadores=W0.map(w=>w.id==='p'?{...w,estatus:'BAJA',fecha_baja:'2026-12-19'}:w);await con([ocho]);ok(/Causaron baja en una nómina anterior[^#]*regístrala en su ficha [^#]*#10 [^#]*\(baja 19\/12\/2026, prima de 3\.00 días\)\./.test(av())&&!/Causan baja en esta nómina/.test(av()),'baja capturada después de su nómina: se sigue diciendo');
   tablas.trabajadores=W0.map(w=>w.id==='p'?{...w,fecha_alta:'2024-12-23'}:w.id==='s'?{...w,fecha_alta:'2023-11-10'}:w);await con([]);ok(/Cumplen otro año en esta nómina sin llegar al 80 %[^#]*#10 [^#]*\(23\/12\/2026, lleva 0 de 12, prima de 3\.00 días\)\./.test(av())&&/Ya cumplieron otro año y la prima del que terminó[^#]*en el año que venció: #60 [^#]*\(10\/11\/2026, prima de 3\.00 días\)\./.test(av())&&!/Pronto cumplen[^.]*\.[^.]*\.[^.]*#10 /.test(av()),'el año termina en esta nómina o terminó hace poco: ya no se propone programar vacaciones');
   // Faltas y certificados de otras nóminas tampoco acercan a la prima.
   tablas.trabajadores=W0;tablas.incidencias_empleados=[falta('p','2026-12-16',{obra_id:'P6'})];const jun=vac('p','2026-12-14','2026-12-16',3),siete=vac('p','2026-03-02','2026-03-09',7);
   await con([siete,jun,vac('p','2026-12-21','2026-12-22',2)]);eq([fila(),/con días que ya no cuentan/.test(av()),/Llegaron al 80/.test(av())],[[['21','10 de 12','3.00'],['22','11 de 12','0.00']],true,false],'la falta del 16 no cuenta: llega el 21 y se pide revisar si ya se pagó');
   tablas.incidencias_empleados=[];tablas.control_casos_imss=[caso('p','2026-12-15','2026-12-17',{obra_id:'P6'})];await con([siete,jun,vac('p','2026-12-21','2026-12-22',2)]);eq(fila(),[['21','9 de 12','0.00'],['22','10 de 12','3.00']],'ni los días con certificado');
   v.SALUD={salud:false};await $('fnoi-recargar').onclick();ok(/no ve incapacidades/.test(av()),'sin permiso de salud se avisa');v.SALUD={salud:true};tablas.control_casos_imss=[];
   fallo='faltasanio';await con([ocho,aqui]);eq([$('fnoi-excel-vac').disabled,/No se pudieron leer las vacaciones/.test(av())],[true,true],'sin esas faltas no se genera el de vacaciones');fallo=null;
   fallo='veteranos';await con([aqui]);eq([tv().length,$('fnoi-excel-vac').disabled,/No se pudo revisar a quién se le acaba el año/.test(av()),/#53 [^#]*lleva/.test(av())],[4,false,true,false],'si no se puede leer a los demás, el archivo sale, se dice y no se afirma nada de ellos');
   fallo='prima_pagos';await con([ocho,aqui],[pago('2026-11-10')]);const sinPagos=[$('fnoi-excel-vac').disabled,/No se pudo revisar qué primas ya están pagadas\. Presiona «Actualizar» antes de generar\./.test(av()),/no está registrada como pagada|Pronto cumplen/.test(av())];await con([aqui]);eq([sinPagos,$('fnoi-excel-vac').disabled],[[true,true,false],false],'sin leer los pagos no se genera un archivo con prima ni se afirma quién la debe');
   fallo='vacaciones';await con([ocho,aqui]);eq([$('fnoi-excel-vac').disabled,/No se pudieron leer las vacaciones/.test(av()),/80 % de sus días/.test(av())],[true,true,false],'sin leer las vacaciones tampoco');fallo=null;
   tablas.vacaciones=V0;tablas.prima_pagos=P0;tablas.incidencias_empleados=I0;await $('fnoi-recargar').onclick();}
  tablas.trabajadores.find(w=>w.id==='q').no_trab=49;await $('fnoi-recargar').onclick();ok(filas().some(x=>x[0]==='49')&&!/cargaría a otra persona/.test(av()),'corregido el número de la ficha, sale');
  v.sb={rpc:async()=>({error:{message:'tiempo agotado'}})};await $('fnoi-recargar').onclick();ok(/No se pudo comprobar.*tiempo agotado.*Compáralos en NOI/.test(av())&&!$('fnoi-excel').disabled,'sin recibos a la vista: se genera y se dice');
  v.sb={rpc:async(f,p)=>p.p_datos.contexto.semana>37?{data:{archivos:p.p_datos.contexto.semana===38?[R('p',10,'2024-02-01')]:[]}}:{error:{message:'tiempo agotado'}}};await $('fnoi-recargar').onclick();ok(/No se pudieron leer todos los recibos \(tiempo agotado\)\. Comprueba en NOI el número de: .*#60 /.test(av())&&!/número de: #10|No se pudo comprobar/.test(av()),'si falla sólo una nómina de recibos, nombra a quien falta');
  v.sb={rpc:async()=>{throw Error('red');}};await $('fnoi-recargar').onclick();ok(/No se pudo comprobar.*red/.test(av())&&!$('fnoi-excel').disabled,'una caída de red en los recibos no bloquea');
  v.sb={rpc:async()=>({data:{archivos:[]}})};await $('fnoi-recargar').onclick();ok(/No hay recibos recientes de este centro para comprobar los números/.test(av())&&!$('fnoi-excel').disabled,'centro sin recibos: dice que no se comprobó nada');
  v.sb={rpc:async()=>({data:{archivos:[R('p',10,'2024-02-01')]}})};await $('fnoi-recargar').onclick();ok(/Aún sin recibo para comprobar su número en NOI: .*#60 /.test(av())&&!/números distintos/.test(av()),'los demás coinciden: sólo señala a quien no tiene recibo');
  {const F0=tablas.incidencias_empleados,V0=tablas.vacaciones,T0=tablas.trabajadores;v.sb={rpc:async()=>({data:{archivos:[]}})};
   tablas.trabajadores=[F6('p',10),F6('u',10)];tablas.vacaciones=[vac('p','2026-12-21','2026-12-22',2)];tablas.incidencias_empleados=[falta('u','2026-12-22',{obra_id:'P6'})];await $('fnoi-recargar').onclick();
   eq([$('fnoi-excel').disabled,$('fnoi-excel-vac').disabled,[...document.querySelectorAll('#fnoi-excluidas tbody tr')].map(tr=>tr.children[4].textContent)],[true,true,Array(2).fill('Su número de trabajador lo tiene otra persona de esta nómina')],'número repetido entre los dos archivos: ninguno sale');
   tablas.trabajadores=[F6('p',10)];tablas.incidencias_empleados=[];tablas.vacaciones=[vac('p','2026-12-21','2026-12-22',2,{activo:false,created_at:'2026-12-01T00:00:00Z'})];await $('fnoi-recargar').onclick();ok(/Revisa los días de vacaciones que ya no van/.test(av())&&!/No hay nada capturado/.test(av()),'vacaciones quitadas con NOI cargado: no afirma que nada cambió');
   tablas.vacaciones=[vac('p','2026-12-21','2026-12-22',3)];await $('fnoi-recargar').onclick();ok(/Hay cambios posteriores en «No van en el archivo»/.test(av())&&!/No hay nada capturado/.test(av()),'vacaciones detenidas registradas después de cargar NOI');
   fallo='vacaciones';await $('fnoi-recargar').onclick();ok(/Las vacaciones no se revisaron/.test(av())&&!/No hay nada capturado/.test(av()),'sin leer las vacaciones no afirma que nada cambió');fallo=null;
   tablas.incidencias_empleados=F0;tablas.vacaciones=V0;tablas.trabajadores=T0;}
  v.sb={rpc:async()=>({data:{archivos:recibos}})};fallo='vacaciones';await $('fnoi-recargar').onclick();eq([/No se pudieron leer las vacaciones/.test(av()),$('fnoi-excel-vac').disabled,$('fnoi-excel').disabled],[true,true,false],'si fallan las vacaciones, las faltas siguen');
  fallo='prima_pagos';await $('fnoi-recargar').onclick();ok(/No se pudo revisar qué primas ya están pagadas\. Presiona «Actualizar»\./.test(av())&&!$('fnoi-excel-vac').disabled,'si fallan las primas pagadas y el archivo no lleva ninguna, se genera y se dice');fallo=null;
  tablas.incidencias_empleados=[];tablas.vacaciones=[];pedidas=0;v.sb={rpc:async()=>{pedidas++;return {data:{archivos:[]}};}};await $('fnoi-recargar').onclick();eq([pedidas,$('fnoi-vac').hidden,av().includes('No se pudo')],[0,true,false],'sin nada que exportar no se piden recibos');
  let soltarR;v.sb={rpc:()=>new Promise(r=>soltarR=()=>r({data:{archivos:recibos}}))};tablas.vacaciones=[vac('p','2026-12-21','2026-12-22',2)];const tarde=$('fnoi-recargar').onclick();await new Promise(r=>setTimeout(r,5));ok(/Comprobando sus números/.test($('fnoi-estado').textContent)&&$('fnoi-excel-vac').disabled,'no se genera mientras comprueba');v.OBRA={...v.OBRA,id:'P7'};soltarR();await tarde;eq([$('fnoi-excel-vac').disabled,tv().length],[true,0],'recibos tardíos de otro centro se descartan');delete v.PLATINUM_JORNADA;}
 // Integración: orden de carga, menú y acceso desde Exports contables.
 const mods=JSON.parse(fs.readFileSync('frontend/modulos.json','utf8')).modules,pos=x=>mods.indexOf('frontend/modulos/'+x+'.js');
 ok(pos('110-vacaciones-noi')>pos('109-exportacion-faltas-noi')&&pos('109-exportacion-faltas-noi')>pos('100-reporte-idse')&&pos('100-reporte-idse')>0,'carga después del calendario que reutiliza');
 ok(fs.readFileSync('frontend/index.template.html','utf8').includes('sbGo(()=>PLATINUM_FALTAS_NOI.abrir(),this)')&&fs.readFileSync('frontend/modulos/18-exportacion-banca-tarjetas.js','utf8').includes('PLATINUM_FALTAS_NOI.abrir()'),'accesos en el menú y en Exports contables');
 console.log('PASS faltas para NOI: '+n+' comprobaciones · plantilla oficial, faltas por día, certificados recortados a la nómina, bajas y reingresos, claves únicas, permisos de salud, capturas tardías y Excel releído. Sin importación real en NOI.');
})().catch(e=>{console.error(e);process.exit(1);});
