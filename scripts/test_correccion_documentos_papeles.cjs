// Control de papeles y avance de documentación: código real de 00, 05, 09 y 17 con datos ficticios.
const assert=require('node:assert/strict'),{contexto,base}=require('./soporte_documentos.cjs'),{parseHTML}=require('linkedom');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a??null)),b,m);n++;},ok=(c,m)=>{assert(c,m);n++;};
const db=base({}),avisos=[],preguntas=[],hojas=[];let responde=true;
const {document}=parseHTML('<body><input id="cp-sem"><div id="cp-sem-ayuda"></div><input id="cp-nom"><input id="cp-puesto"><div id="cp-stats"></div><table><tbody id="cp-body"></tbody></table></body>');
const SEM={a:39,b:28};
const c=contexto([['116-guardado-confirmado.js',['sinRespuesta','avisoDudoso','textoNoGuardado','nuevaOperacion','mismoValor','mismoDato','guardarNuevo','guardarCambio','ocupado']],['29-bajas-creditos-motor.js',['unaVez']],['00-configuracion-utilidades.js',['DOCS','docsOk']],['09-documentacion-reportes.js',['rdSemDe']],['05-alta-edicion.js',['cpCerrarPorAlta']],
 ['17-recepcion-papeles.js',['norm_sem','cpSemanaDelCentro','cpSemanaTexto','cpSemanaAyuda','cpEstado','CP_BADGE','cpFaltanDocs','cpFaltanTexto','cpPartirNombre','renderPapeles','cpBoton','cpRegistrar','cpCerrarConc','cpCerrarConcUno','cpConcBoton','cpCerrarTodasConc','exportPendientesPapeles']]],{
 document,window:{},$:i=>document.getElementById(i),OBRA:{id:'a',nombre:'CENTRO A'},WORKERS:[],PAPELES:[],USER:{email:'x@prueba.test'},VIEW:'',esc:v=>String(v??''),toast:m=>avisos.push(m),confirm:m=>{preguntas.push(m);return responde;},markWrite(){},exigeEdicion:()=>true,puedeEditarTrabajador:()=>true,
 semRange:s=>['2026-12-21','2026-12-27'],fmtD:v=>v,today:()=>'2026-12-23',cpCargar:async()=>{},cpChecaAlta:async()=>null,cpLimpiaAviso(){},cpAlerta(){},modal(){},closeModal(){},argJs:v=>v,textoError:e=>e.message,
 ST:{},buildSheet:(rows,styles)=>{hojas.push([rows,styles]);return {};},dl(){},XLSX:{utils:{book_new:()=>({}),book_append_sheet(){}}},isoWeekDe:()=>0,sb:db});
c.isoWeek=()=>SEM[c.OBRA.id];
const val=(i,v)=>{const e=document.getElementById(i);if(v!==undefined)e.value=v;return e.value;};
(async()=>{
 // 1. La semana del formulario es la del centro abierto
 c.cpSemanaDelCentro();eq(Number(val('cp-sem')),39);c.OBRA={id:'b',nombre:'CENTRO B'};c.cpSemanaDelCentro();eq(Number(val('cp-sem')),28,'al cambiar de centro cambia la semana');
 ok(document.getElementById('cp-sem-ayuda').textContent.includes('CENTRO B'));val('cp-sem','27');c.cpSemanaDelCentro();eq(Number(val('cp-sem')),27,'lo escrito a mano se respeta en el mismo centro');
 // 2. Una semana que no ha llegado se pregunta antes
 val('cp-sem','40');val('cp-nom','PERSONA DE PRUEBA');responde=false;await c.cpRegistrar();eq([preguntas.length,db.rpcs.length],[1,0]);responde=true;val('cp-sem','28');await c.cpRegistrar();eq([preguntas.length,db.rpcs.length],[1,1]);
 // 3. Del renglón al alta: el nombre se separa respetando partículas, y el renglón se cierra con SU ficha sin decir que entregó
 eq(['DE LA CRUZ PEREZ JUAN CARLOS','LOPEZ DEL RIO ANA','SOTO LUIS'].map(x=>Object.values(c.cpPartirNombre(x))),[['DE LA CRUZ','PEREZ','JUAN CARLOS'],['LOPEZ','DEL RIO','ANA'],['SOTO','','LUIS']]);
 db.rpcs.length=0;await c.cpCerrarPorAlta('r1','w1');eq([db.rpcs[0][0],db.rpcs[0][1].p_id,db.rpcs[0][1].p_trabajador],['marcar_pendiente_en_padron','r1','w1']);
 // 4. En lote sólo se cierran los nombres idénticos
 db.rpcs.length=0;c.window._CPCONC=[{id:'r1',trab_id:'w1',trab_nombre:'UNO',exacto:true},{id:'r2',trab_id:'w2',trab_nombre:'DOS PARECIDO',exacto:false}];await c.cpCerrarTodasConc();
 eq(db.rpcs.map(x=>[x[0],x[1].p_id]),[['marcar_pendiente_en_padron','r1']]);eq(c.window._CPCONC.map(x=>x.id),['r2']);
 // 5. «Ya en el padrón» no es «ya entregó»: dice lo que falta en su expediente
 c.WORKERS=[{id:'w1',docs:{INE:'ENTREGADO','ACTA DE NACIMIENTO':'NO APLICA'}}];c.PAPELES=[{id:'r1',nombre_completo:'UNO',estado:'EN_PADRON',entregado:true,trabajador_id:'w1',semanas_adeudadas:2},{id:'r3',nombre_completo:'TRES',estado:'NO_SE_PRESENTO',semanas_adeudadas:4},{id:'r4',nombre_completo:'CUATRO',estado:'PENDIENTE',semanas_adeudadas:1,semana_ingreso:'S28',ultima_semana_registrada:'S28'}];
 eq(c.PAPELES.map(c.cpEstado),['EN_PADRON','NO_SE_PRESENTO','PENDIENTE']);eq(c.cpFaltanTexto('w1'),'le faltan 5 documento(s)');
 const sel=document.createElement('input');sel.id='cp-filtro';sel.value='PADRON';document.body.appendChild(sel);c.renderPapeles();const t=document.getElementById('cp-body').textContent;ok(t.includes('YA EN EL PADRÓN')&&t.includes('le faltan 5')&&!t.includes('ENTREGÓ'));
 // 6. El Excel de pendientes no cuenta a quien dejó de presentarse
 c.exportPendientesPapeles();const filas=hojas[0][0],total=filas.findIndex(f=>f[0]==='TOTAL');eq(filas[total][3],1);ok(filas.slice(0,total).every(f=>f[0]!=='TRES')&&filas.slice(total+1).some(f=>f[0]==='TRES'),'va aparte');
 // 7. Un documento que no aplica cuenta como cumplido en todas las pantallas
 eq(c.docsOk(c.WORKERS[0]),2);
 // 8. Una fecha fuera del calendario cargado no se vuelve «semana 1»
 c.window.PLATINUM_PERIODOS={estricto:()=>true};eq(c.rdSemDe({},{fecha_alta:'2026-01-02'}),null);c.window.PLATINUM_PERIODOS={estricto:()=>false};eq(c.rdSemDe({},{fecha_alta:'2026-01-02'}),1);
 console.log(`PASS documentos · control de papeles: ${n} comprobaciones.`);
})().catch(e=>{console.error(e);process.exit(1);});
