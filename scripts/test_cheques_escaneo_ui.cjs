// Cheques escaneados en Gestión de Cheques (21/12/2026), sin navegador: dobles de control_cheques_listar y
// control_cheque_escaneo con la forma del contrato y datos ficticios.
// 1) Columnas Consecutivo (primera) y Escaneo, con el marcador al estilo del aviso IMSS; en teléfono el marcador va en Estado.
// 2) Clic en «Por escanear» marca; clic en «Escaneado» pide confirmación y quita la marca; doble clic no repite la operación.
// 3) Sin permiso o sin bandera del servidor no hay botón; sin `escaneo` (servidor anterior) no se ofrece marcar.
// 4) Filtros Escaneo y Consecutivo del/al; mosaicos Escaneados / Por escanear; detalle y exportación con el escaneo.
// 5) Marcar por rango: vista previa (centro elegido, sin los demás filtros), faltantes del rango, sólo marca lo permitido,
//    quitar marcas con confirmación, límite del rango. 6) Servicio: lotes de 500, verificación por cheque y resultado parcial.
// 7) Revisión: folios vistos (FOLIO_CAMBIADO), foco conservado, fecha en hora de México, centro explícito en el rango,
//    aviso aunque se cierre la ventana, error a medio lote, cambio de centro en vuelo, orden en el teléfono, rango invertido,
//    servidor anterior sin filtros de escaneo y papelera en el Excel.
const fs=require('fs'),assert=require('node:assert/strict'),vm=require('vm'),{parseHTML}=require('linkedom'),acorn=require('acorn');
const {window,document}=parseHTML('<html><body><section id="cs-gestion"><div id="gestion"></div></section><div id="modal"></div></body></html>');
let foco;Object.defineProperty(document,'activeElement',{get:()=>foco&&foco.isConnected?foco:document.body});window.HTMLElement.prototype.focus=function(){if(this.disabled||!this.isConnected)return;foco=this;};
window.HTMLElement.prototype.getBoundingClientRect=function(){return {left:0,top:0,right:100,bottom:100,width:100,height:100};};
Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._v??this.querySelector('option[selected]')?.getAttribute('value')??this.querySelector('option')?.getAttribute('value')??'';},set(v){this._v=v;}});
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;},eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)),m);n++;};
const $=id=>document.getElementById(id),calls=[],messages=[];let allowed=true,escribe=true,sinEscaneo=false,holdEsc=null,holdList=null,confirma=true,preguntas=[];
const ID=i=>'c0000000-0000-4000-8000-'+String(i).padStart(12,'0');
// Cheques ficticios: consecutivo, número, estatus, eliminado, centro y marca (con los folios que tenía al escanearse).
let S=[
 {i:1,con:'0000701',num:'20000701',est:'EXPEDIDO'},{i:2,con:'0000702',num:'20000702',est:'ENTREGADO',esc:{en:'2026-12-21T01:30:00Z',por:'capturista@ejemplo.test',num:'20000702',con:'0000702',nota:'Carpeta A'}},
 {i:3,con:'0000704',num:'20000704',est:'CANCELADO',esc:{en:'2026-12-19T10:00:00Z',por:'otra@ejemplo.test',num:'20000703',con:'0000703',nota:null}},
 {i:4,con:'',num:'',est:'PENDIENTE'},{i:5,con:'0000705',num:'20000705',est:'EXPEDIDO',el:true},{i:6,con:'0000706',num:'20000706',est:'EXPEDIDO',obra:'o2'},
 {i:7,con:'0000710',num:'20000710',est:'EXPEDIDO'}].map(c=>({obra:'o',el:false,esc:null,...c,id:ID(c.i),nombre:'PERSONA FICTICIA '+c.i,no_trab:c.i}));
const estado=c=>c.esc?(c.esc.num===c.num&&c.esc.con===c.con?'ESCANEADO':'REVISAR'):(!c.el&&(c.num||c.con)?'POR_ESCANEAR':'NO_APLICA');
const aplica=c=>!c.el&&!!(c.num||c.con);
const escaneo=c=>({estado:estado(c),en:c.esc?.en??null,por:c.esc?.por??null,num_cheque:c.esc?.num??null,consecutivo:c.esc?.con??null,nota:c.esc?.nota??null,puede_marcar:escribe&&aplica(c)&&estado(c)!=='ESCANEADO',puede_quitar:escribe&&!!c.esc});
const fila=c=>({id:c.id,version:'2026-12-01T00:00:00Z',obra_id:c.obra,obra:c.obra==='o'?'CENTRO FICTICIO':'CENTRO DOS',contratista:'CONTRATISTA FICTICIA',trabajador_id:'w'+c.i,no_trab:c.no_trab,nombre:c.nombre,semana:'S40',periodo:{desde:'2026-12-14',hasta:'2026-12-20'},
 concepto:'NOMINA',importe:100+c.i,estatus:c.est,num_cheque:c.num,consecutivo:c.con,origen:'OBLIGACION',eliminado:c.el,ejercicio:2026,obligacion:null,respaldo:{pagos_exitosos:0,aplicado:0},reposicion:{},
 ...(sinEscaneo?{}:{escaneo:escaneo(c)}),puede:{capturar:true},motivo_bloqueo:{}});
function listar(d){
 let rs=S.filter(c=>d.obra_ids.includes(c.obra)&&(d.incluir_papelera||!c.el)
  &&(!d.escaneado||(d.escaneado==='SI'?estado(c)==='ESCANEADO':['POR_ESCANEAR','REVISAR'].includes(estado(c))))
  &&(d.consecutivo_desde==null||(c.con&&Number(c.con)>=Number(d.consecutivo_desde)))&&(d.consecutivo_hasta==null||(c.con&&Number(c.con)<=Number(d.consecutivo_hasta))));
 rs.sort((a,b)=>(a.con?Number(a.con):1e12)-(b.con?Number(b.con):1e12)||a.i-b.i);
 if(d.orden?.direccion==='desc')rs.reverse();
 const por=Math.min(200,d.por_pagina||100),vivos=rs.filter(c=>!c.el);
 return {filas:rs.slice(d.pagina*por,(d.pagina+1)*por).map(fila),total:rs.length,conteos:{EXPEDIDO:rs.filter(c=>c.est==='EXPEDIDO').length},pagina:d.pagina,por_pagina:por,
  ...(sinEscaneo?{}:{escaneo_conteos:{escaneados:vivos.filter(c=>estado(c)==='ESCANEADO').length,por_escanear:vivos.filter(c=>['POR_ESCANEAR','REVISAR'].includes(estado(c))).length,revisar:vivos.filter(c=>estado(c)==='REVISAR').length,sin_folios:vivos.filter(c=>estado(c)==='NO_APLICA').length}})};
}
let falloEsc=null,omitir=null;
function marcar(d){
 if(!escribe)throw Error('Tu cuenta es de consulta: no puede marcar cheques escaneados');
 const resultados=[];let marcados=0,quitados=0,sin=0,rech=0;
 if(d.escaneado&&(!d.esperados||d.cheque_ids.some(id=>typeof d.esperados[id]?.num_cheque!=='string'||typeof d.esperados[id]?.consecutivo!=='string')))throw Error('Faltan los folios que viste de algún cheque');
 for(const id of d.cheque_ids){
  const c=S.find(x=>x.id===id);let r,e=null;
  if(!c)r='NO_ENCONTRADO';
  else if(d.escaneado){if(c.el)r='EN_PAPELERA';else if(!aplica(c))r='SIN_FOLIOS';else if(d.esperados[id].num_cheque.trim()!==c.num.trim()||d.esperados[id].consecutivo.trim()!==c.con.trim())r='FOLIO_CAMBIADO';else if(estado(c)==='ESCANEADO'&&(!d.nota||d.nota===c.esc.nota))r='YA_ESCANEADO';
   else{c.esc={en:'2026-12-21T18:00:00Z',por:'capturista@ejemplo.test',num:c.num,con:c.con,nota:d.nota??c.esc?.nota??null};r='MARCADO';marcados++;}
   if(c&&c.esc&&['MARCADO','YA_ESCANEADO'].includes(r))e={estado:'ESCANEADO',en:c.esc.en,por:c.esc.por,num_cheque:c.esc.num,consecutivo:c.esc.con,nota:c.esc.nota};}
  else if(!c.esc)r='SIN_MARCA';else{c.esc=null;r='QUITADO';quitados++;}
  if(['YA_ESCANEADO','SIN_MARCA'].includes(r))sin++;else if(['NO_ENCONTRADO','EN_PAPELERA','SIN_FOLIOS','FOLIO_CAMBIADO'].includes(r))rech++;
  if(id!==omitir)resultados.push({id,resultado:r,escaneo:e});
 }
 return {escaneado:d.escaneado,resultados,marcados,quitados,sin_cambio:sin,rechazados:rech};
}
const rpc=async(name,p)=>{calls.push({name,p:JSON.parse(JSON.stringify(p))});
 if(name==='control_cheques_listar'){if(holdList)await holdList;return {data:listar(p.p_datos)};}
 if(name==='control_cheque_escaneo'){if(holdEsc)await holdEsc;if(falloEsc&&falloEsc(p.p_datos))return {error:{message:'Falla simulada del servidor'}};try{return {data:marcar(p.p_datos)};}catch(e){return {error:{message:e.message}};}}
 throw Error('RPC no prevista '+name);};
const box={window,document,$,setTimeout,clearTimeout,OBRA:{id:'o',nombre:'CENTRO FICTICIO'},USER:{id:'u'},VIEW:'conciliador',CHEQUES:[],WORKERS:[],esc:x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),money:v=>Number(v).toFixed(2),
 normSem:v=>String(v||'').replace(/\D/g,''),fullName:w=>w.nombre,puedeEditarTrabajador:()=>allowed,esAdmin:()=>false,obrasEmpresa:()=>[{id:'o',nombre:'CENTRO FICTICIO'},{id:'o2',nombre:'CENTRO DOS'}],markWrite:()=>{},
 modal:h=>$('modal').innerHTML=h,closeModal:()=>$('modal').innerHTML='',toast:(s,t)=>messages.push({s,t}),confirm:m=>{preguntas.push(m);return confirma;},exportCheques:r=>calls.push({export:r}),sb:{rpc},BigInt};
vm.createContext(box);vm.runInContext(fs.readFileSync('frontend/modulos/114-guardado-confirmado.js','utf8'),box);vm.runInContext(fs.readFileSync('frontend/modulos/89-cheques-preregistro.js','utf8'),box);box.crypto={randomUUID:()=>'op-unica'};
vm.runInContext(fs.readFileSync('frontend/modulos/63-gestion-cheques.js','utf8'),box);const api=window.PLATINUM_GESTION_CHEQUES;
const settle=async()=>{for(let i=0;i<12;i++)await new Promise(r=>setImmediate(r));};
const click=async s=>{const e=typeof s==='string'?document.querySelector(s):s;assert(e,String(s));e.click();await settle();};
const filtro=async(k,v)=>{const e=$('gq-'+k);e.value=v;(k==='q'?e.onchange:e.onchange)();await settle();};
const fila$=i=>document.querySelector(`[data-cheque="${ID(i)}"]`),chip=(i,movil=false)=>fila$(i)?.querySelector(movil?'[data-escaneo-movil] .acuse-mark':'[data-escaneo] .acuse-mark');
const listados=()=>calls.filter(c=>c.name==='control_cheques_listar').map(c=>c.p.p_datos),marcas=()=>calls.filter(c=>c.name==='control_cheque_escaneo').map(c=>c.p);
const vio=(...is)=>Object.fromEntries(is.map(i=>{const c=S.find(x=>x.i===i);return [ID(i),{num_cheque:c.num,consecutivo:c.con}];}));
(async()=>{
 await api.montar('gestion');await settle();
 // 1) Encabezados y celdas.
 const ths=[...document.querySelectorAll('.gq-tabla thead th')].map(t=>t.textContent.trim());
 eq(ths[0],'Consecutivo','Consecutivo es la primera columna');ok(ths.indexOf('Escaneo')===ths.indexOf('Estado físico')+1,'Escaneo junto a Estado físico');
 eq([...document.querySelectorAll('.gq-tabla th[data-orden]')].map(t=>t.dataset.orden).slice(0,1),['consecutivo'],'Consecutivo ordena');
 {const t=document.querySelector('th[data-orden="escaneo"] [data-gq="ordenar"]').title;ok(t.includes('volver a escanear, por escanear, escaneado')&&!t.includes('por por'),'Ayuda del orden de Escaneo: '+t);}
 ok(document.querySelector('th[data-orden="estado"] [data-gq="ordenar"]').title.includes('estatus y consecutivo'),'Ayuda del orden de Estado físico');
 eq([...$('gq-tbody').querySelectorAll('[data-cheque]')].map(r=>r.querySelector('.gq-consec-n').textContent),['0000701','0000702','0000704','0000710','—Sin consecutivo'],'consecutivo en la primera celda (papelera y otro centro fuera)');
 ok(fila$(1).querySelector('.gq-consec').textContent.includes('Núm. 20000701'),'número de cheque bajo el consecutivo');
 const c1=chip(1);eq([c1.tagName,c1.dataset.gq,c1.dataset.id,c1.getAttribute('aria-pressed'),c1.textContent,c1.className],['BUTTON','escaneo',ID(1),'false','⚠ Por escanear','acuse-mark missing gq-escaneo-chip'],'Por escanear: botón para marcar');
 ok(c1.title.includes('clic para marcarlo escaneado')&&c1.getAttribute('aria-label').includes('consecutivo 0000701'),'ayuda y nombre accesible con el consecutivo');
 const c2=chip(2);eq([c2.tagName,c2.getAttribute('aria-pressed'),c2.textContent,c2.className.includes('ok')],['BUTTON','true','✓ Escaneado',true],'Escaneado: botón para quitar');
 ok(fila$(2).querySelector('.gq-escaneo-fecha').textContent==='20/12/2026 · capturista','fecha (hora de México: 19:30 del 20/12 es 01:30 UTC del 21/12) y usuario de la marca');ok(c2.title.includes('Carpeta A')&&c2.title.includes('quitar')&&c2.title.includes('Escaneado el 20/12/2026 por capturista'),'nota, fecha en hora de México y ayuda en el título');
 const c3=chip(3);eq([c3.textContent,c3.dataset.gq],['⚠ Volver a escanear','escaneo'],'folio cambiado: volver a escanear');ok(c3.title.includes('Consec. 0000703')&&c3.title.includes('cambiaron'),'explica los folios anteriores');
 const c4=chip(4);eq([c4.tagName,c4.textContent,c4.className],['SPAN','— Sin folios','acuse-mark na'],'sin folios: sin botón');
 const m1=chip(1,true);eq([m1.dataset.gq,m1.dataset.id],['escaneo-movil',ID(1)],'marcador del teléfono en Estado físico con su propia acción');
 ok(fila$(1).querySelector('.gq-estatus .gq-folios').textContent.includes('Consec. 0000701'),'folios en Estado físico, junto al marcador');
 eq([document.querySelector('[data-conteo="ESCANEADOS"] .n').textContent,document.querySelector('[data-conteo="POR_ESCANEAR"] .n').textContent],['1','3'],'mosaicos de escaneo');
 ok(!document.querySelector('[data-gq="escaneo-lote"]').hidden,'Marcar escaneados visible con permiso');
 // 2) Marcar con un clic; doble clic no repite; el foco vuelve al marcador.
 let soltar;holdEsc=new Promise(r=>soltar=r);c1.focus();c1.click();await settle();
 ok(chip(1).getAttribute('aria-disabled')==='true'&&!chip(1).disabled,'marcador ocupado (aria-disabled) mientras responde el servidor');
 ok(document.activeElement===chip(1),'el foco sigue en el marcador mientras responde');chip(1).click();await settle();
 // Toque doble antes de repintar (botón aún habilitado): la operación en curso no se repite.
 chip(1).removeAttribute('aria-disabled');chip(1).click();await settle();chip(1,true).removeAttribute('aria-disabled');chip(1,true).click();await settle();
 eq(marcas().length,1,'doble clic: una sola operación');eq(marcas()[0],{p_accion:'MARCAR',p_datos:{cheque_ids:[ID(1)],escaneado:true,esperados:vio(1)}},'contrato: MARCAR con ids, bandera y folios vistos, sin nota vacía');
 // La respuesta se refleja en la fila antes de que vuelva la consulta de la lista.
 let soltarLista;holdList=new Promise(r=>soltarLista=r);holdEsc=null;soltar();await settle();
 eq([chip(1).textContent,chip(1).getAttribute('aria-pressed')],['✓ Escaneado','true'],'la fila refleja la marca sin esperar la lista');holdList=null;soltarLista();await settle();
 eq([chip(1).textContent,chip(1).getAttribute('aria-pressed'),chip(1).disabled,chip(1).getAttribute('aria-disabled')],['✓ Escaneado','true',false,null],'queda escaneado');
 ok(document.activeElement===chip(1),'el foco vuelve al marcador de la fila');
 ok(messages.at(-1).s.includes('0000701')&&messages.at(-1).s.includes('1 marcado como escaneado')&&messages.at(-1).t==='ok','aviso con el consecutivo');
 eq(document.querySelector('[data-conteo="ESCANEADOS"] .n').textContent,'2','los mosaicos se actualizan con la lista');
 // Folio cambiado: se vuelve a marcar con un clic.
 await click(chip(3));eq(marcas().at(-1).p_datos,{cheque_ids:[ID(3)],escaneado:true,esperados:vio(3)},'volver a escanear (folios vigentes, no los de la marca anterior)');eq(chip(3).textContent,'✓ Escaneado','folio actualizado');
 // Quitar: pide confirmación; cancelar no llama al servidor.
 confirma=false;await click(chip(2));eq(marcas().length,2,'cancelar la confirmación no quita la marca');ok(preguntas.at(-1).includes('0000702')&&preguntas.at(-1).includes('PERSONA FICTICIA 2'),'la pregunta nombra consecutivo y trabajador');
 confirma=true;await click(chip(2));eq(marcas().at(-1).p_datos,{cheque_ids:[ID(2)],escaneado:false},'quitar la marca');eq(chip(2).textContent,'⚠ Por escanear','vuelve a por escanear');
 // Marcador del teléfono: misma operación.
 await click(chip(7,true));eq(marcas().at(-1).p_datos,{cheque_ids:[ID(7)],escaneado:true,esperados:vio(7)},'marcar desde el teléfono');eq(chip(7).textContent,'✓ Escaneado');
 // Error del servidor: aviso y la fila sigue igual.
 falloEsc=()=>true;await click(chip(2));ok(messages.at(-1).t==='err'&&messages.at(-1).s.includes('Falla simulada'),'error del servidor visible');eq(chip(2).textContent,'⚠ Por escanear','sin cambio tras el error');falloEsc=null;
 // Detalle.
 await click(fila$(1).querySelector('[data-gq="detalle"]'));ok($('modal').textContent.includes('Escaneado el 21/12/2026 por capturista'),'detalle con el escaneo');box.closeModal();
 // 3) Permisos.
 escribe=false;await api.refrescar();await settle();
 ok(['BUTTON'].indexOf(chip(1).tagName)<0&&chip(1).textContent==='✓ Escaneado','sin bandera del servidor: sólo el marcador');
 escribe=true;allowed=false;await api.montar('gestion');await settle();
 ok(!document.querySelector('[data-gq="escaneo"],[data-gq="escaneo-movil"]'),'consulta: sin botones de escaneo');ok(document.querySelector('[data-gq="escaneo-lote"]').hidden,'consulta: sin marcar por rango');
 allowed=true;sinEscaneo=true;await api.montar('gestion');await settle();
 ok(!document.querySelector('[data-gq="escaneo"]')&&chip(1).textContent==='—'&&!document.querySelector('[data-conteo="ESCANEADOS"]'),'servidor anterior: sin marcar y sin mosaicos');
 ok(['gq-escaneado','gq-consec_desde','gq-consec_hasta'].every(id=>$(id).disabled)&&document.querySelector('[data-gq="escaneo-lote"]').hidden,'servidor anterior: filtros de escaneo y rango deshabilitados, sin marcar por rango');
 ok(['consecutivo','escaneo'].every(k=>document.querySelector(`.gq-tabla [data-gq="ordenar"][data-col="${k}"]`).disabled)&&!document.querySelector('.gq-tabla [data-gq="ordenar"][data-col="trabajador"]').disabled,'servidor anterior: sin ordenar por consecutivo ni escaneo');
 {const ops=[...$('gq-ordenar').querySelectorAll('option')];ok(ops.filter(o=>/^(consecutivo|escaneo):/.test(o.getAttribute('value'))).every(o=>o.disabled)&&ops.filter(o=>/^trabajador:/.test(o.getAttribute('value'))).every(o=>!o.disabled),'servidor anterior: el selector del teléfono tampoco ofrece consecutivo ni escaneo');
  const nl=listados().length;$('gq-ordenar').value='escaneo:asc';$('gq-ordenar').onchange();await settle();eq([listados().length,$('gq-ordenar').value],[nl,''],'servidor anterior: elegir escaneo en el selector no consulta y se revierte');}
 sinEscaneo=false;
 // 4) Filtros.
 await api.montar('gestion');await settle();
 ok(['gq-escaneado','gq-consec_desde','gq-consec_hasta'].every(id=>!$(id).disabled)&&!document.querySelector('[data-gq="escaneo-lote"]').hidden&&![...$('gq-ordenar').querySelectorAll('option')].some(o=>o.disabled),'servidor con escaneo: filtros y selector activos');
 // Orden desde el teléfono: el selector «Ordenar» y los encabezados quedan sincronizados.
 ok([...$('gq-ordenar').querySelectorAll('option')].map(o=>o.getAttribute('value')).includes('consecutivo:desc'),'selector de orden con todas las columnas');
 $('gq-ordenar').value='consecutivo:desc';$('gq-ordenar').onchange();await settle();
 eq(listados().at(-1).orden,{columna:'consecutivo',direccion:'desc'},'el selector ordena en el servidor');eq(document.querySelector('th[data-orden="consecutivo"]').getAttribute('aria-sort'),'descending','encabezado sincronizado');
 await click('.gq-tabla [data-gq="ordenar"][data-col="consecutivo"]');ok(!listados().at(-1).orden&&$('gq-ordenar').value==='','el encabezado vuelve al predeterminado y el selector lo refleja');
 await click('.gq-tabla [data-gq="ordenar"][data-col="escaneo"]');eq($('gq-ordenar').value,'escaneo:asc','el selector refleja el orden del encabezado');
 $('gq-ordenar').value='';$('gq-ordenar').onchange();await settle();ok(!listados().at(-1).orden,'Predeterminado');
 await filtro('escaneado','NO');eq(listados().at(-1).escaneado,'NO','filtro por escanear');eq([...$('gq-tbody').querySelectorAll('[data-cheque]')].map(r=>r.dataset.cheque),[ID(2)],'sólo por escanear');
 await filtro('escaneado','SI');eq([...$('gq-tbody').querySelectorAll('[data-cheque]')].map(r=>r.dataset.cheque),[ID(1),ID(3),ID(7)],'sólo escaneados');await filtro('escaneado','');ok(!('escaneado' in listados().at(-1)),'Todos no filtra');
 const antes=listados().length;await filtro('consec_desde','12a');eq(listados().length,antes,'consecutivo no numérico: no consulta');ok(messages.at(-1).t==='err'&&messages.at(-1).s.includes('sólo con números'),'aviso del consecutivo');
 eq($('gq-consec_desde').value,'','el cuadro vuelve al valor aplicado');
 await filtro('consec_hasta','0000700');await filtro('consec_desde',' 0000702 ');
 ok(messages.at(-1).t==='err'&&messages.at(-1).s.includes('mayor que el final')&&$('gq-tbody').textContent.includes('mayor que el final'),'rango invertido: aviso y explicación en la lista');
 await filtro('consec_desde','12a');eq($('gq-consec_desde').value,'0000702','texto inválido: vuelve al consecutivo aplicado');
 await filtro('consec_hasta','704');eq([listados().at(-1).consecutivo_desde,listados().at(-1).consecutivo_hasta],['0000702','704'],'rango de consecutivo al servidor');
 eq([...$('gq-tbody').querySelectorAll('[data-cheque]')].map(r=>r.dataset.cheque),[ID(2),ID(3)],'filas del rango');
 eq(JSON.parse(JSON.stringify(api.parametros())).consecutivo_desde,'0000702','exportación y revisión usan el mismo rango');
 // Exportar: las filas llevan el escaneo.
 await click('[data-gq="herramientas"]');await click('#gq-menu [data-gq="exportar"]');eq(calls.at(-1).export.map(r=>r.escaneo.estado),['POR_ESCANEAR','ESCANEADO'],'la exportación recibe el escaneo');
 await click('[data-gq="limpiar"]');ok(!('consecutivo_desde' in listados().at(-1))&&$('gq-consec_desde').value==='','limpiar quita el rango');
 // 5) Marcar por rango.
 await filtro('consec_desde','700');await filtro('consec_hasta','712');await click('[data-gq="escaneo-lote"]');
 eq([$('gq-el-desde').value,$('gq-el-hasta').value],['700','712'],'el rango del filtro se propone');
 ok($('modal').querySelector('h2').textContent.includes('CENTRO FICTICIO')&&$('modal').querySelector('.fhint').textContent.includes('el centro CENTRO FICTICIO'),'la ventana nombra el centro');
 const ver=()=>click('#modal [data-el="ver"]'),res=()=>$('modal').querySelector('[data-el-resumen]').textContent,btnM=()=>$('modal').querySelector('[data-el="marcar"]'),btnQ=()=>$('modal').querySelector('[data-el="quitar"]');
 $('gq-el-desde').value='9';$('gq-el-hasta').value='1';await ver();ok(res().includes('mayor que el final')&&btnM().disabled,'rango invertido');
 $('gq-el-desde').value='70a';await ver();ok(res().includes('sólo con números'),'rango no numérico');
 $('gq-el-desde').value='0000700';$('gq-el-hasta').value='0000712';await ver();
 const pv=listados().at(-1);eq([pv.obra_ids,pv.consecutivo_desde,pv.consecutivo_hasta,pv.orden,pv.por_pagina,'escaneado' in pv],[['o'],'0000700','0000712',{columna:'consecutivo',direccion:'asc'},200,false],'vista previa: centro elegido y rango, sin otros filtros');
 ok(res().includes('4 cheques con consecutivo del 0000700 al 0000712: 1 por escanear, 0 con folio cambiado, 3 ya escaneados'),'resumen de la vista previa: '+res());
 ok(res().includes('no están en este centro, sin contar la papelera (9): 0000700, 0000703, 0000705, 0000706, 0000707, 0000708, 0000709, 0000711, 0000712'),'consecutivos faltantes con ceros: '+res());
 eq($('modal').querySelectorAll('[data-el-id]').length,4,'tabla de la vista previa');eq([btnM().disabled,btnM().textContent,btnQ().hidden,btnQ().textContent],[false,'Marcar 1 como escaneado',false,'Quitar marca a 3'],'botones según lo permitido');
 $('gq-el-nota').value='  Lote escáner 7 ';await click(btnM());
 eq(marcas().at(-1).p_datos,{cheque_ids:[ID(2)],escaneado:true,esperados:vio(2),nota:'Lote escáner 7'},'marca sólo lo permitido, con la nota y los folios de la vista previa');
 ok(res().startsWith('1 marcado como escaneado')&&res().includes('0 por escanear')&&btnM().disabled,'resumen y vista previa actualizada');
 ok(fila$(2)&&chip(2).textContent==='✓ Escaneado','la lista refleja la marca');
 confirma=false;await click(btnQ());eq(marcas().at(-1).p_datos.cheque_ids,[ID(2)],'cancelar no quita');confirma=true;
 await click(btnQ());eq(marcas().at(-1).p_datos,{cheque_ids:[ID(1),ID(2),ID(3),ID(7)],escaneado:false},'quitar marcas del rango (sin nota)');ok(preguntas.at(-1).includes('4 cheque(s)'),'confirmación con el número');
 ok(res().includes('4 sin marca de escaneo'),'resumen al quitar');
 $('gq-el-desde').value='1';$('gq-el-hasta').value='0000702';$('gq-el-desde').oninput();ok(btnM().disabled&&btnQ().hidden,'cambiar el rango invalida la vista previa');
 sinEscaneo=true;$('gq-el-desde').value='700';$('gq-el-hasta').value='712';await ver();ok(res().includes('todavía no tiene la marca de escaneo')&&btnM().disabled,'vista previa con servidor anterior: no marca');sinEscaneo=false;
 // Rango con más de 2000 cheques.
 const respaldo=S;S=Array.from({length:2001},(_,i)=>({i:100+i,id:ID(100+i),obra:'o',el:false,esc:null,con:String(1+i).padStart(7,'0'),num:String(30000000+i),est:'EXPEDIDO',nombre:'MASIVO '+i,no_trab:i}));
 $('gq-el-desde').value='1';$('gq-el-hasta').value='9999999';await ver();ok(res().includes('2001 cheques')&&res().includes('máximo 2000')&&btnM().disabled,'límite del rango');
 $('gq-el-hasta').value='0002000';await ver();ok(res().includes('2000 cheques')&&res().includes('No falta ningún consecutivo'),'2000 en 10 páginas: '+res().slice(0,80));
 eq(btnM().textContent,'Marcar 2000 como escaneados');
 // Falla el segundo lote: el resumen dice cuántos sí quedaron y la vista previa se actualiza.
 falloEsc=d=>d.cheque_ids[0]===ID(600);await click(btnM());falloEsc=null;
 eq(marcas().slice(-2).map(m=>m.p_datos.cheque_ids.length),[500,500],'lotes de 500 hasta la falla');
 ok(res().startsWith('500 marcados como escaneados. Se detuvo: Falla simulada')&&res().includes('1500 por escanear'),'error a medio lote: '+res().slice(0,120));
 ok(messages.at(-1).t==='err'&&messages.at(-1).s.startsWith('500 marcados'),'aviso del parcial');eq(btnM().textContent,'Marcar 1500 como escaneados','la vista previa ya no ofrece los marcados');
 // Cerrar la ventana mientras marca: el resultado se avisa de todos modos.
 let soltarL;holdEsc=new Promise(r=>soltarL=r);await click(btnM());box.closeModal();holdEsc=null;soltarL();await settle();
 eq(marcas().slice(-3).map(m=>m.p_datos.cheque_ids.length),[500,500,500],'resto en lotes de 500');
 ok(messages.at(-1).t==='ok'&&messages.at(-1).s.startsWith('1500 marcados como escaneados'),'aviso aunque la ventana se cerró: '+messages.at(-1).s.slice(0,60));
 await click('[data-gq="escaneo-lote"]');$('gq-el-desde').value='1';$('gq-el-hasta').value='9999999';await ver();ok(res().includes('muy amplio para listar los consecutivos faltantes')||res().includes('máximo 2000'),'rango amplio');
 S=respaldo;box.closeModal();
 // Rango con el filtro Centro en otro centro: la ventana lo nombra y la vista previa muestra la columna Centro.
 await click('[data-gq="limpiar"]');$('gq-centro').value='o2';$('gq-centro').onchange();await settle();await click('[data-gq="escaneo-lote"]');
 ok($('modal').querySelector('h2').textContent.includes('CENTRO DOS')&&$('modal').querySelector('.fhint').textContent.includes('el centro CENTRO DOS'),'otro centro: nombrado');
 $('gq-el-desde').value='700';$('gq-el-hasta').value='710';await ver();eq(listados().at(-1).obra_ids,['o2'],'vista previa del centro elegido');
 ok([...$('modal').querySelectorAll('th')].some(t=>t.textContent==='Centro')&&$('modal').querySelector('[data-el-id]').textContent.includes('CENTRO DOS'),'columna Centro en la vista previa');
 box.closeModal();await click('[data-gq="limpiar"]');
 // Folios corregidos entre la consulta y el clic: el servidor rechaza (FOLIO_CAMBIADO) y la lista se actualiza.
 const s1=S.find(c=>c.i===1);s1.con='0000799';await click(chip(1));
 eq(marcas().at(-1).p_datos.esperados,{[ID(1)]:{num_cheque:'20000701',consecutivo:'0000701'}},'se envían los folios que se veían');
 ok(messages.at(-1).t==='err'&&messages.at(-1).s.includes('folios que cambiaron'),'aviso de folio cambiado: '+messages.at(-1).s);
 eq([fila$(1).querySelector('.gq-consec-n').textContent,chip(1).textContent],['0000799','⚠ Por escanear'],'la lista recargada muestra el folio nuevo sin marca');s1.con='0000701';
 // Cheque sólo con número: avisos y nombre accesible con «núm.», no «consecutivo»; cambio de centro mientras marca.
 const s7=S.find(c=>c.i===7);s7.con='';await api.refrescar();await settle();
 ok(chip(7).getAttribute('aria-label').includes('núm. 20000710'),'nombre accesible con el número');
 let soltar7;holdEsc=new Promise(r=>soltar7=r);await click(chip(7));api.salir();await api.montar('gestion');await settle();
 ok(chip(7).getAttribute('aria-disabled')==='true','tras volver a entrar, el cheque en vuelo sigue ocupado');
 holdEsc=null;soltar7();await settle();
 ok(chip(7).getAttribute('aria-disabled')===null&&chip(7).textContent==='✓ Escaneado','al terminar se repinta y recarga la lista vigente');
 ok(messages.at(-1).s.startsWith('Núm. 20000710: 1 marcado'),'aviso con el número: '+messages.at(-1).s);
 confirma=true;await click(chip(7));ok(preguntas.at(-1).includes('cheque con núm. 20000710'),'confirmación con el número');s7.con='0000710';
 s7.num='20000710\t';await api.refrescar();await settle();await click(chip(7));eq(marcas().at(-1).p_datos.esperados[ID(7)].num_cheque,'20000710\t','un folio con tabulador se envía tal cual');eq(chip(7).textContent,'✓ Escaneado','y se marca');s7.num='20000710';
 // 6) Servicio: deduplicación, validación por cheque y parcial.
 const sv=window.PLATINUM_CHEQUES_PRERREGISTRO.servicio();
 await assert.rejects(sv.marcarEscaneo([],true),/al menos un cheque/);n++;
 await assert.rejects(sv.marcarEscaneo([ID(1)],'si'),/marca o se quita/);n++;
 await assert.rejects(sv.marcarEscaneo([{id:ID(1),num_cheque:'20000701',consecutivo:'0000701'}],true,'x'.repeat(201)),/200 caracteres/);n++;
 await assert.rejects(sv.marcarEscaneo([ID(1)],true),/folios de cada cheque/,'marcar sólo con ids se rechaza');n++;
 const r1=await sv.marcarEscaneo([{id:ID(1),num_cheque:' 20000701 ',consecutivo:'0000701'},{id:ID(1).toUpperCase(),num_cheque:'x',consecutivo:'y'},{id:' '+ID(7)+' ',num_cheque:'20000710',consecutivo:'0000710'}],true);
 eq(marcas().at(-1).p_datos.cheque_ids,[ID(1),ID(7)],'ids sin repetidos ni espacios');eq(marcas().at(-1).p_datos.esperados,{[ID(1)]:{num_cheque:' 20000701 ',consecutivo:'0000701'},[ID(7)]:{num_cheque:'20000710',consecutivo:'0000710'}},'folios vistos tal cual (el servidor recorta), el primero de cada id');eq([r1.marcados+r1.sin_cambio,r1.resultados.length],[2,2]);
 await sv.marcarEscaneo([ID(1),ID(7)],false);ok(!('esperados' in marcas().at(-1).p_datos),'quitar la marca no envía folios');
 omitir=ID(1);await assert.rejects(sv.marcarEscaneo([ID(1)],false),/no confirmó/,'un cheque sin respuesta se rechaza');n++;omitir=null;
 const muchos=Array.from({length:1001},(_,i)=>({id:ID(5000+i),num_cheque:'',consecutivo:''}));falloEsc=d=>d.cheque_ids[0]===ID(5500);
 let err=null;try{await sv.marcarEscaneo(muchos,true);}catch(e){err=e;}
 ok(err&&err.message.includes('Falla simulada')&&err.parcial?.resultados.length===500&&err.parcial.rechazados===500,'error en el segundo lote con el resultado parcial del primero');falloEsc=null;
 // Exportación (función original de 19-cheques.js con columnas de escaneo condicionales).
 const fuente19=fs.readFileSync('frontend/modulos/19-cheques.js','utf8'),ast=acorn.parse(fuente19,{ecmaVersion:'latest'});
 const nodo=ast.body.find(x=>x.type==='FunctionDeclaration'&&x.id.name==='exportCheques');let hoja=null;
 const ctx19={OBRA:{nombre:'CENTRO FICTICIO'},ST:new Proxy({},{get:(_,k)=>k}),buildSheet:(rows,styles,anchos,merges)=>{hoja={rows,styles,anchos,merges};return {};},XLSX:{utils:{book_new:()=>({}),book_append_sheet:()=>{}}},dl:()=>{},today:()=>'2026-12-21',toast:()=>{},chqFiltered:()=>[]};
 vm.createContext(ctx19);const totales=ast.body.find(x=>x.type==='FunctionDeclaration'&&x.id.name==='chqTotales');
 ctx19.redondearCentavos=n=>Math.round(n*100)/100;vm.runInContext(fuente19.slice(totales.start,totales.end)+fuente19.slice(nodo.start,nodo.end)+';this.exportCheques=exportCheques;',ctx19);
 const base={no_trab:1,contratista:'C',nombre:'N',puesto:'P',curp:'X',semana:'S40',periodo:'14/12/2026 al 20/12/2026',importe:10,tipo_pago:'CHEQUE',num_cheque:'1',consecutivo:'0000001',estatus:'EXPEDIDO'};
 ctx19.exportCheques([base]);eq([hoja.rows[1].length,hoja.anchos.length,hoja.merges[0].e.c,hoja.rows[2].length,hoja.rows[3].length],[12,12,11,12,12],'sin escaneo: el Excel de siempre');
 ctx19.exportCheques([{...base,escaneo:{estado:'ESCANEADO',en:'2026-12-21T01:30:00Z'}},{...base,escaneo:{estado:'POR_ESCANEAR'}},{...base,escaneo:{estado:'REVISAR',en:'2026-12-19T10:00:00Z'}},{...base,escaneo:{estado:'NO_APLICA'}},{...base,eliminado:true,escaneo:{estado:'NO_APLICA'}}]);
 eq(hoja.rows[1].slice(-2),['ESCANEADO','FECHA DE ESCANEO'],'columnas de escaneo');eq(hoja.rows.slice(2,6).map(r=>r.slice(-2)),[['SÍ','20/12/2026'],['NO',''],['VOLVER A ESCANEAR','19/12/2026'],['SIN FOLIOS','']],'valores de escaneo (fecha en hora de México)');eq(hoja.rows[6].slice(-2),['EN PAPELERA',''],'papelera sin marca: EN PAPELERA, no SIN FOLIOS');
 eq([hoja.anchos.length,hoja.merges[0].e.c,hoja.rows[7].length,hoja.styles[2].length],[14,13,14,14],'anchos, título, total y estilos con 14 columnas');
 const css=fs.readFileSync('assets/platinum-cinta.css','utf8');
 ok(/#cs-gestion \.gq-tabla\{[^}]*min-width:1290px/.test(css)&&/#cs-gestion \.gq-tabla \.gq-escaneo\{width:140px\}/.test(css),'tabla más ancha para las dos columnas; Escaneo cabe «Volver a escanear»');
 ok(/#cs-gestion \[data-escaneo-movil\],#cs-gestion \.gq-filtros>label\.gq-orden-movil\{display:none\}/.test(css)&&!/\.gq-folios[^{}]*\{display:none/.test(css),'en escritorio: marcador y selector del teléfono ocultos; folios visibles en Estado');
 ok(/\.gq-escaneo-fecha\{[^}]*white-space:normal;overflow-wrap:anywhere/.test(css),'la fecha y el usuario se ajustan a la columna');
 ok(/button\.gq-escaneo-chip:is\(:disabled,\[aria-disabled="true"\]\)\{cursor:progress/.test(css),'marcador ocupado con aria-disabled');
 ok(/@media\(max-width:760px\)\{[\s\S]*#cs-gestion \.gq-filtros>label\.gq-orden-movil\{display:grid/.test(css),'en teléfono el selector de orden');
 ok(/@media\(max-width:760px\)\{[\s\S]*#cs-gestion \[data-escaneo-movil\][^{]*\{display:block\}/.test(css),'en teléfono el marcador va en Estado');
 console.log(`PASS ${n} comprobaciones: marcador de escaneo por cheque (marcar, quitar, doble clic, permisos, servidor anterior), filtros, rango con vista previa y faltantes, lotes de 500, detalle y Excel.`);
})().catch(e=>{console.error(e.stack,messages.slice(-3));process.exitCode=1;});
