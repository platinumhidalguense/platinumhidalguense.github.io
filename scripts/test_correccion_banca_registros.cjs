// Centro de control: una consulta fallida nunca se muestra como cero; documentos, movimientos IMSS, actas y NOM-035 se renuevan,
// corrigen o anulan con motivo y comprobando la versión. Ejecuta el módulo 35 real con un servidor simulado.
'use strict';const {tomar}=require('./soporte_correccion_cheques.cjs'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');const {parseHTML}=require('linkedom');
const src=fs.readFileSync(path.join(__dirname,'../frontend/modulos/35-centro-control.js'),'utf8')+';function ctrlListaMovimientos(){return "";}const CTRL_MOV_FICHA={ALTA:"ALTA",REINGRESO:"ALTA",BAJA:"BAJA",MODIFICACION_SALARIO:"MODIFICACION"};'
 +fs.readFileSync(path.join(__dirname,'../frontend/modulos/116-guardado-confirmado.js'),'utf8')+tomar('36-imss-sin-servicio-st7.js',['ctrlVentana','ctrlTrasGuardar','ctrlNoGuardado']),espera=()=>new Promise(r=>setTimeout(r,5));
function app({falla={},datos={},editor=true}={}){
 const {document}=parseHTML('<html><body><div id="modals"></div></body></html>'),$=id=>document.getElementById(id),rpc=[],avisos=[];
 const pinta=h=>{const d=document.createElement('div');d.className='overlay';d.innerHTML=h;$('modals').appendChild(d);};
 const w={id:'w1',nombre:'PERSONA UNO',no_trab:1,movimiento_imss:'ALTA PRESENTADA'};
 const c={console,document,$,window:{},setTimeout,Promise,OBRA:{id:'o1',nombre:'OBRA'},USER:{id:'u',email:''},EMPRESAS:{P:{nombre:'P'}},empresaDeObra:()=>'P',WORKERS:[w],ACTAS:[{id:'a1',trabajador_id:'w1',tipo:'LLAMADA DE ATENCION',fecha:'2026-12-01',activo:true}],NOM:[],
  esc:x=>String(x??'').replace(/[<>"&]/g,k=>({'<':'&lt;','>':'&gt;','"':'&quot;','&':'&amp;'})[k]),fmtD:x=>String(x||''),fullName:x=>x.nombre,today:()=>'2026-12-22',toast:(m,t)=>avisos.push([m,t]),markWrite(){},renderTable(){},renderActasView(){},renderNomView(){},
  puedeEditarTrabajador:()=>editor,modal:h=>{$('modals').innerHTML='';pinta(h);},modal2:pinta,closeModal(){$('modals').innerHTML='';},closeModal2(){$('modals').lastElementChild?.remove();},
  _uuid:()=>'nuevo',fetchAllRows:async f=>f(),sb:{rpc:async(n,p)=>{rpc.push([n,p]);return {data:{ficha_regresada:n==='control_movimiento_ss_corregir'},error:null};},from:t=>{const r=falla[t]?{data:null,error:{message:falla[t]}}:{data:datos[t]||[],error:null};const q={select:()=>q,eq:()=>q,neq:()=>q,insert:()=>q,maybeSingle:async()=>({data:(c.window._CTRLMOV||[])[0]||null,error:null}),then:(a,b)=>Promise.resolve(r).then(a,b)};return q;}}};
 c.globalThis=c;vm.createContext(c);vm.runInContext(src,c);return {c,$,rpc,avisos,texto:()=>$('modals').textContent};
}
(async()=>{let n=0;
 {const a=app({falla:{control_conciliacion_noi:'Failed to fetch'},datos:{control_documentos_cumplimiento:[{estado_manual:'VIGENTE',fecha_vencimiento:'2026-01-01'},{estado_manual:'RENOVADO',fecha_vencimiento:'2025-01-01'}]}});
  await a.c.openControlEmpresarial();const cajas=[...a.$('ctrl-home').querySelectorAll('.stat')].map(x=>x.textContent.replace(/\s+/g,' '));
  assert.match(cajas[1],/^—Diferencias NOI · no se pudo consultar/);assert.match(cajas[3],/^1Documentos vencidos/,'El renovado ya no cuenta');assert.match(a.texto(),/No significa que estén en cero/);assert.match(a.texto(),/Conciliador General/,'Las herramientas siguen disponibles');n++;}
 {const doc={id:'d1',tipo:'REPSE',titulo:'REGISTRO',estado_manual:'VIGENTE',semaforo:'VENCIDO',fecha_vencimiento:'2026-01-01',folio:'F1',alerta_dias:30,updated_at:'v1'},viejo={...doc,id:'d0',estado_manual:'RENOVADO',semaforo:'RENOVADO',titulo:'ANTERIOR'};
  const a=app({datos:{v_control_documentos_semaforo:[doc,viejo]}});await a.c.openCtrlDocumentos();assert.doesNotMatch(a.texto(),/ANTERIOR/);assert.match(a.texto(),/Ver renovados y anulados \(1\)/);
  a.c.openCtrlNuevoDocumento('d1','RENOVAR');assert.equal(a.$('cd-n').getAttribute('value'),'REGISTRO');assert.equal(a.$('cd-fol').getAttribute('value'),'');
  for(const id of ['cd-t','cd-es'])Object.defineProperty(a.$(id),'value',{value:id==='cd-t'?'REPSE':'VIGENTE'});a.$('cd-obs').value='';
  await a.c.ctrlGuardarDocumento();assert.equal(a.rpc.length,0,'Sin vencimiento nuevo no se renueva');a.$('cd-ve').value='2029-01-01';await a.c.ctrlGuardarDocumento();
  assert.equal(a.rpc[0][0],'control_documento_cumplimiento');assert.equal(a.rpc[0][1].p_accion,'RENOVAR');assert.equal(a.rpc[0][1].p_datos.version,'v1');n++;}
 {const a=app();a.c.window._CTRLMOV=[{id:'m1',trabajador_id:'w1',trabajador_nombre:'PERSONA UNO',tipo:'ALTA',estado:'PRESENTADO',folio:'X',fecha_efectiva:'2026-12-01',updated_at:'v9'}];
  a.c.ctrlCorregirMov('m1','REGRESAR');assert.match(a.texto(),/deja de decir «ALTA PRESENTADA»/);a.$('ctrl-motivo').value='no';await a.$('ctrl-motivo-ok').onclick();assert.equal(a.rpc.length,0);
  a.$('ctrl-motivo').value='No se presentó';await a.$('ctrl-motivo-ok').onclick();assert.equal(a.rpc[0][1].p_datos.version,'v9');assert.equal(a.c.WORKERS[0].movimiento_imss,'SIN MOVIMIENTO');n++;}
 {const a=app();a.c.sb.rpc=async()=>({data:{ficha_regresada:true,ficha_movimiento:'ALTA CON ACUSE',ficha_fecha:'2026-05-01'},error:null});a.c.WORKERS[0].movimiento_imss='BAJA PRESENTADA';
  a.c.window._CTRLMOV=[{id:'m2',trabajador_id:'w1',trabajador_nombre:'PERSONA UNO',tipo:'BAJA',estado:'PRESENTADO',folio:'X',fecha_efectiva:'2026-12-01',updated_at:'v9'}];
  a.c.ctrlCorregirMov('m2','CANCELAR');assert.match(a.texto(),/deja de decir «BAJA PRESENTADA» y regresa a lo que decía antes/);a.$('ctrl-motivo').value='No se presentó';await a.$('ctrl-motivo-ok').onclick();
  assert.deepEqual([a.c.WORKERS[0].movimiento_imss,a.c.WORKERS[0].fecha_mov_imss],['ALTA CON ACUSE','2026-05-01'],'La baja regresada recupera lo que decía la ficha');n++;}
 {const a=app();a.c.registroAnular('ACTA','a1');a.$('ctrl-motivo').value='Persona equivocada';await a.$('ctrl-motivo-ok').onclick();assert.deepEqual({...a.rpc[0][1]},{p_tipo:'ACTA',p_id:'a1',p_motivo:'Persona equivocada'});assert.equal(a.c.ACTAS[0].activo,false);
  const b=app({editor:false});b.c.registroAnular('ACTA','a1');assert.equal(b.$('ctrl-motivo'),null,'Sólo consulta no anula');n++;}
 console.log(`PASS ${n} contratos de corrección, renovación y anulación.`);
})().catch(e=>{console.error(e);process.exitCode=1;});
