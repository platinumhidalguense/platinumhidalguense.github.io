// 29/12/2026. Saldo a favor de ISR en pantalla y archivos: código real, servidor simulado y personas ficticias. Sin red.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),XLSX=require('xlsx-js-style'),S=require('./soporte_isr_anual_semanal.cjs');
const {J,O,id:W}=S,c2=x=>Math.round((x+1e-9)*100)/100;let n=0;
const eq=(a,b,m)=>{assert.deepEqual(J(a),J(b),m);n++;},ok=(c,m)=>{assert(c,m);n++;};
const P={semana:25,numero_noi:2,desde:'2027-01-11',hasta:'2027-01-17',fecha_pago:'2027-01-15'};
const crear=(gente,filas,op={})=>{
 const B=S.crear({hoy:op.hoy||'2027-01-12',periodo:P});B.FISC.valores=[...B.FISC.base,...B.FISC.base.filter(v=>v.desde>='2026-01-01'&&v.hasta<='2026-12-31').map(v=>({...v,desde:'2027-01-01',hasta:'2027-12-31'}))];
 for(const w of gente)w.sal_semanal=B.nominaSemanal(w,{fecha:P.fecha_pago}).neto;B.WORKERS=gente;
 const llamadas=[];B.sb={rpc:async(f,p)=>{llamadas.push([f,p.p_accion,J(p.p_datos)]);if(f!=='control_isr_saldo_favor')return {data:null,error:Error('No previsto: '+f)};if(op.error===p.p_accion)return {data:null,error:Error('sin conexión')};
  return {data:p.p_accion==='LEER'?{ejercicio:p.p_datos.ejercicio,filas:typeof filas==='function'?filas(p.p_datos):filas,fotografias:op.fotos||[]}:op.foto?{guardados:0,fotografia:true}:{guardados:1},error:null};}};
 return {B,llamadas,modelo:()=>B.proyModelo(gente,[],'S25',[])};
};
const saldo=(k,importe,compensado=[],x={})=>({trabajador_id:W(k),no_trab:k,estatus:'ACTIVO',saldo:importe,hasta:'2026-12-31',origen:'NOMINA',compensado,...x}),reg=(desde,hasta,importe,x={})=>({desde,hasta,fecha_pago:desde===P.desde?P.fecha_pago:hasta,isr_normal:importe,importe,propia:true,fija:false,pagada:false,...(x.fija?{semana:({'2027-01-11':25,'2027-01-18':26})[desde]||24}:{}),...x});
(async()=>{
 const gente=()=>[S.persona(1,376),S.persona(4,334.97),S.persona(5,410.74)],f4=m=>m.filas.find(f=>f.w.no_trab===4);
 {const {B,llamadas,modelo}=crear(gente(),[]),base=modelo();eq(await B.isrAplicarAjustes(base,{guardar:true}),base,'sin saldos la nómina queda igual');eq(llamadas.map(x=>x[1]),['LEER']);eq([B.isrSVistaResumen(base),B.isrSHoja(base),B.isrSVistaSaldos({ejercicio:2026,filas:[]})],['',null,'']);}
 const {B,llamadas,modelo}=crear(gente(),[saldo(4,195.99)]),sin=modelo(),isr=B.nominaSemanal(f4(sin).w,{fecha:P.fecha_pago}).isr;ok(isr>0&&isr<195.99);
 const m=await B.isrAplicarAjustes(modelo(),{guardar:true}),a=f4(m).isr_compensacion;
 eq([a.isr_normal,a.importe,a.restante,a.ejercicio,a.otras_nominas],[isr,isr,c2(195.99-isr),2026,0]);eq([f4(m).neto,f4(m).sueldo,f4(m).costo,m.neto,m.costo],[f4(sin).neto,f4(sin).sueldo,f4(sin).costo,sin.neto,sin.costo].map(x=>c2(x+isr)));
 eq(llamadas.at(-1),['control_isr_saldo_favor','GUARDAR',{obra_id:O,ejercicio:2026,desde:P.desde,hasta:P.hasta,filas:[{trabajador_id:W(4),isr_normal:isr,importe:isr}]}]);eq(m.filas.filter(f=>f.isr_compensacion).length,1);
 /* Qué cuenta contra el saldo. */
 const casos=[[[reg('2027-01-01','2027-01-10',170)],c2(25.99),'lo de la nómina anterior'],[[reg('2027-01-18','2027-01-24',170)],isr,'una posterior sólo apartada cede'],[[reg('2027-01-18','2027-01-24',170,{fija:true})],c2(25.99),'una posterior ya fija no'],
  [[reg('2027-01-11','2027-01-17',190)],isr,'lo de esta misma nómina se vuelve a calcular'],[[reg('2027-01-04','2027-01-12',190,{propia:false})],isr,'lo apartado en otro centro en esos días cede'],[[reg('2027-01-04','2027-01-12',190,{propia:false,pagada:true})],c2(5.99),'lo ya pagado en otro centro, no'],[[reg('2027-01-04','2027-01-12',190,{propia:false,fija:true})],c2(5.99),'ni lo que ya tiene fotografía'],[[reg('2027-01-11','2027-01-17',190,{propia:false,pagada:true})],isr,'la misma nómina en el centro anterior cede'],[[reg('2027-01-18','2027-01-24',170,{pagada:true})],c2(25.99),'una posterior ya pagada no cede'],[[reg('2027-01-01','2027-01-10',195.99)],undefined,'agotado'],[[reg('2027-01-01','2027-01-10',250,{fija:true})],undefined,'de más']];
 for(const [c,importe,txt] of casos){const x=crear(gente(),[saldo(4,195.99,c)]),r=f4(await x.B.isrAplicarAjustes(x.modelo()));eq(r.isr_compensacion?.importe,importe,txt);eq(r.neto,c2(f4(sin).neto+(importe||0)),txt);}
 const guarda=async(c,op={},cambia)=>{const x=crear(gente(),[saldo(4,195.99,c,op.saldo)],op),mm=x.modelo();if(cambia)cambia(mm);await x.B.isrAplicarAjustes(mm,{guardar:true,...op.op});return x.llamadas.filter(l=>l[1]==='GUARDAR').map(l=>l[2].filas.map(f=>f.importe));},baja=mm=>{f4(mm).fin=true;};
 eq(await guarda([reg('2027-01-11','2027-01-17',isr)]),[],'si ya está igual no se repite');eq(await guarda([reg('2027-01-11','2027-01-17',190,{fija:true})],{op:{fotografia:true}}),[],'con fotografía no se intenta: la que se prepara es el registro');
 eq(await guarda([],{op:{solo:[W(1)]}}),[],'sólo las personas corregidas');eq(await guarda([],{op:{guardar:false}}),[],'comparar no escribe');
 eq(await guarda([reg('2027-01-11','2027-01-17',40)],{},baja),[[0]],'la baja libera lo apartado');eq(await guarda([],{},baja),[]);eq(await guarda([],{saldo:{hasta:'2027-01-12'}}),[],'el saldo debe ser de una nómina anterior');
 {const x=crear(gente(),[saldo(4,195.99)]);x.B.puedeEditarTrabajador=()=>false;eq(f4(await x.B.isrAplicarAjustes(x.modelo(),{guardar:true})).isr_compensacion.importe,isr);eq(x.llamadas.map(l=>l[1]),['LEER']);}
 /* Nómina con fotografía o ya pagada: conserva lo que compensó mientras su ISR no cambie. */
 const una=async(c,op={})=>{const x=crear(gente(),[saldo(4,195.99,c)],op);return f4(await x.B.isrAplicarAjustes(x.modelo(),op.op)).isr_compensacion;},parte=(importe,k)=>[reg('2027-01-01','2027-01-10',100),reg('2027-01-11','2027-01-17',importe,{isr_normal:isr,...k})];
 for(const [k,espera] of [[{},isr],[{fija:true},12.5],[{pagada:true},12.5],[{fija:true,isr_normal:99},isr],[{fija:true,semana:26},isr]]){const z=await una(parte(12.5,k));eq([z.importe,z.restante],[espera,c2(195.99-100-(k.semana?12.5:0)-espera)],J(k)+' conserva');}
 eq((await una([reg('2027-01-01','2027-01-10',195.99,{fija:true}),reg('2027-01-11','2027-01-17',12.5,{isr_normal:isr,pagada:true})])),{...(await una(parte(12.5,{pagada:true}))),otras_nominas:195.99,importe:12.5,restante:0},'aunque ya no quede saldo');
 /* El archivo de una nómina con fotografía compensa lo que ésta trae, con permiso de captura o sin él; lo de hoy sólo se avisa. */
 for(const editar of [true,false])for(const [c,trae,avisa] of [[[],0,isr],[[reg('2027-01-11','2027-01-17',12.5,{fija:true,isr_normal:99})],12.5,isr],[[reg('2027-01-11','2027-01-17',12.5,{fija:true,isr_normal:isr})],12.5,null],[[reg('2027-01-11','2027-01-17',190,{fija:true,isr_normal:190})],isr,null]]){
  const x=crear(gente(),[saldo(4,195.99,c)],{fotos:[25]});x.B.puedeEditarTrabajador=()=>editar;const y=f4(await x.B.isrAplicarAjustes(x.modelo(),{guardar:true})),a=y.isr_compensacion,v=x.B.isrSVistaResumen({filas:[y]});
  eq([a.importe,a.con_datos_de_hoy??null,y.neto,x.llamadas.map(l=>l[1])],[trae,avisa,c2(f4(sin).neto+trae),['LEER']]);eq(/prepara otra vez la fotografía/.test(v),avisa!=null,v);if(avisa&&!trae)ok(/la fotografía de esta nómina no le compensa/.test(v)&&!/ya no le queda saldo/.test(v),v);
  eq(f4(await x.B.isrAplicarAjustes(x.modelo(),{fotografia:true})).isr_compensacion.importe,avisa??trae,'al prepararla, lo de hoy');}
 {const x=crear(gente(),[saldo(4,195.99)],{foto:true});await assert.rejects(x.B.isrAplicarAjustes(x.modelo(),{guardar:true}),/se preparó mientras se generaba este archivo: genéralo otra vez/);n++;}
 /* Pagada antes de guardar el ajuste anual: no compensó. Si se guardó ese día o antes, o ya tenía registro, sí. */
 for(const [guardado,c,importe] of [['2027-01-16',[],0],['2027-01-15',[],isr],['2026-12-30',[],isr],['2027-01-16',[reg('2027-01-11','2027-01-17',12.5,{pagada:true,isr_normal:isr})],12.5]]){const x=crear(gente(),[saldo(4,195.99,c,{guardado})]),y=f4(await x.B.isrAplicarAjustes(x.modelo(),{fotografia:true}));eq([y.isr_compensacion.importe,y.isr_compensacion.pagada_antes===true],[importe,!importe],guardado);if(!importe)ok(/se pagó antes de guardar su ajuste anual; le quedan \$195\.99/.test(B.isrSVistaResumen({filas:[y]})),B.isrSVistaResumen({filas:[y]}));}
 /* Esos días ya se los pagó, con su compensación, el centro del que se fue después: aquí no compensan otra vez. */
 for(const [x,importe] of [[{quedo:true},null],[{quedo:false},isr],[{quedo:true,desde:'2027-01-04',hasta:'2027-01-10'},isr]]){const c=[{...reg('2027-01-11','2027-01-17',40,{propia:false,pagada:true}),...x}],y=crear(gente(),[saldo(4,195.99,c)]);eq(f4(await y.B.isrAplicarAjustes(y.modelo(),{fotografia:true})).isr_compensacion?.importe??null,importe,JSON.stringify(x));}
 eq(await guarda([reg('2027-01-11','2027-01-17',isr,{fecha_pago:'2027-01-16'})]),[[isr]],'si cambió la fecha de pago se vuelve a registrar');
 eq(await guarda([reg('2027-01-11','2027-01-17',12.5,{fija:true,isr_normal:isr})]),[],'sin cambios se genera igual que la fotografía');
 {const x=crear(gente(),[saldo(4,195.99,[reg('2027-01-11','2027-01-17',isr)])]),mm=x.modelo();mm.filas.push({...f4(mm),fin:true,items:[]});await x.B.isrAplicarAjustes(mm,{guardar:true});eq(x.llamadas.map(l=>l[1]),['LEER'],'el finiquito del ciclo anterior no libera la nómina del reingreso');}
 /* Propuesta de corrección: debe seguir cabiendo antes de aprobarse. */
 {const z=await una(parte(12.5,{isr_normal:99})),h={isr_compensacion:z},p=v=>({isr_compensacion:{importe:v}});eq([95.99,96,12.5,0].map(v=>B.isrSPropuestaCabe(p(v),h)),[true,false,true,true]);eq([B.isrSPropuestaCabe(p(1),{}),B.isrSPropuestaCabe(p(1),undefined),B.isrSPropuestaCabe({},h)],[false,true,true]);
  eq(B.isrSPropuestaCabe(p(12.5),{isr_compensacion:{...z,saldo:5}}),true,'lo que ya tenía se acepta');}
 for(const [e,rx] of [['LEER',/No se pudo comprobar el saldo a favor/],['GUARDAR',/No se pudo registrar la compensación/]]){const x=crear(gente(),[saldo(4,195.99)],{error:e});await assert.rejects(x.B.isrAplicarAjustes(x.modelo(),{guardar:true}),rx);n++;}
 {const q=gente();q[1].periodo_pago='QUINCENAL';eq(B.isrSPeriodo(q[1],'S25'),null,'en quincena no se compensa');}
 /* Pantalla y Excel, con los estilos reales. */
 const h=B.isrSVistaResumen(m),texto=`su ISR es $${isr.toFixed(2)} y se le compensan $${isr.toFixed(2)}; le quedan $${c2(195.99-isr).toFixed(2)} por compensar`;ok(h.includes(texto),h);ok(!/archivo de NOI/.test(h));
 ok(/puede cambiar hasta que se autorice/.test(B.isrSVistaResumen({filas:[{...f4(m),isr_compensacion:{...a,origen:'ARCHIVO'}}]})));
 eq([saldo(77,1,[],{nombre:'PERSONA DE OTRO CENTRO'}),saldo(77,1)].map(x=>/<td>PERSONA DE OTRO CENTRO<\/td>/.test(B.isrSVistaSaldos({ejercicio:2026,filas:[x]}))),[true,false]);
 const t=B.isrSVistaSaldos({ejercicio:2026,filas:[saldo(4,195.99,[reg('2027-01-01','2027-01-10',70.16)]),saldo(9,10,[reg('2027-01-01','2027-01-10',12.5)],{estatus:'BAJA'})]});for(const x of ['<b>$125.83</b>','01/01/2027 al 10/01/2027: $70.16','Se compensaron $2.50 de más','(baja)','nóminas de 2027'])ok(t.includes(x),x+' '+t);
 const cod=fs.readFileSync(path.join(__dirname,'../frontend/modulos/07-exportacion-corporativa.js'),'utf8').replace(/^const (BORD|ST)\b/gm,'var $1');vm.runInContext(cod,B);
 const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,B.isrSHoja(m),'ISR COMPENSADO');const r=XLSX.utils.sheet_to_json(XLSX.read(XLSX.write(wb,{type:'buffer',bookType:'xlsx'}),{type:'buffer'}).Sheets['ISR COMPENSADO'],{header:1});
 eq([r[1].length,r[2].length],[12,12]);eq(r[2].slice(3),[2026,195.99,0,isr,isr,0,c2(195.99-isr),f4(sin).neto,f4(m).neto]);
 /* Año que se enseña. */
 const pide=async(e,con)=>{const x=crear(gente(),d=>d.ejercicio===con?[saldo(4,1)]:[]);const d=await x.B.isrSLeerPantalla(O,e);return [d.ejercicio,x.llamadas.length];};eq(await pide(2026,0),[2026,1]);eq(await pide(2027,2026),[2026,2]);eq(await pide(2027,2027),[2027,1]);
 console.log(`PASS saldo a favor de ISR en pantalla y archivos: ${n} comprobaciones`);
})().catch(e=>{console.error(e.message,e.stack?.split('\n').find(l=>/test_isr_saldo/.test(l))||'');process.exit(1);});
