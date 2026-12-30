// Identidades ficticias. Importador real en VM, sin navegador ni escrituras.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn');
const src=fs.readFileSync('frontend/modulos/35-centro-control.js','utf8');
const names=['ctrlNormHdr','ctrlPeriodoEsperadoNOI','ctrlAvisoDescartadasNOI','ctrlNumero','ctrlPuntajeColNOI','ctrlDetectarLayoutNOI','ctrlExtraerFilasNOI','ctrlIdentificadorNOI','ctrlNombreIdentidadNOI','ctrlCruzarIdentidadNOI','ctrlOrigenHojasNOI','ctrlSepararGruposNOI','ctrlRespaldosCeroNOI','ctrlLeerArchivoNOI'];
const code=acorn.parse(src,{ecmaVersion:'latest'}).body.filter(n=>n.type==='FunctionDeclaration'&&names.includes(n.id.name)).map(n=>src.slice(n.start,n.end)).join('\n');
let checks=0;const ok=(v,m)=>{assert.ok(v,m);checks++;},el={innerHTML:''},messages=[];
const w1={id:'a',obra_id:'o',no_trab:7,rfc:'PRUA900101AB1',nss:'01234567890',nombre:'PRUEBA ALFA ANA'},w2={id:'b',obra_id:'o',no_trab:3,rfc:'PRUB900101AB2',nombre:'PRUEBA BETA LUIS'};
const items=[{trabajador_id:'a',numero:7,nombre:w1.nombre,monto:100,tipo:'NOMINA'},{trabajador_id:'b',numero:3,nombre:w2.nombre,monto:100,tipo:'NOMINA'}];
const matrix=[['Clave','Nombre del trabajador','RFC','NSS','Neto pagado'],[3,'ANA PRUEBA ALFA',w1.rfc,1234567890,100],[7,'LUIS PRUEBA BETA',w2.rfc,'',100]];
const box={window:{_CTRL_CIERRE:{id:'c',snapshot:{items}}},OBRA:{id:'o'},OBRAS:[{id:'o'}],WORKERS:[w1,w2],USER:{email:'fixture@test.invalid'},
 redondearCentavos:n=>Math.round(Number(n)*100)/100,finTransDe:()=>false,esc:String,$:()=>el,ctrlSha:async()=> 'a'.repeat(64),toast:m=>messages.push(m),ctrlRenderConciliacion:r=>{box.preview=r;return '';},ctrlTabla:(headers,rows)=>headers.join(' ')+rows.join(''),
 XLSX:{read:()=>({SheetNames:['FICTICIO'],Sheets:{FICTICIO:matrix}}),utils:{sheet_to_json:s=>s}}};
box.sb={rpc:async()=>({data:[],error:null})};
vm.createContext(box);vm.runInContext(code+fs.readFileSync('frontend/modulos/122-contexto-archivo-noi.js','utf8'),box);
const layout=box.ctrlDetectarLayoutNOI(matrix),rows=box.ctrlExtraerFilasNOI(matrix,layout,'FICTICIO'),cross=(r=rows,w=[w1,w2])=>box.ctrlCruzarIdentidadNOI(r,items,w,'o');
ok(rows[0].nss===1234567890&&rows[0].rfc===w1.rfc,'Conserva identificadores de la fila');
ok(box.ctrlExtraerFilasNOI([...matrix,[9,'NOMBRE','','','']],layout,'FICTICIO').length===2,'Un neto vacío no se convierte en pago cero');
ok(cross()[0].w.id==='a'&&cross()[1].w.id==='b','Números intercambiados y netos iguales no intercambian personas');
ok(cross()[0].identidad.numero_noi===3&&cross()[0].identidad.numero_plataforma===7,'Conserva ambas numeraciones');
const historical={...rows[0],rfc:'PRUA900101IY6',curp:'PRUA900101HHGRRA01'},current={...w1,rfc:'PRUA9001011Y6',curp:historical.curp};
const resolution={id:'RESOLUCION-FICTICIA',trabajador_id:current.id,rfc_origen:historical.rfc,rfc_validado:current.rfc,curp:historical.curp,nss:current.nss,nombre:historical.nombre};
assert.throws(()=>box.ctrlCruzarIdentidadNOI([historical],items,[current],'o'),/contradictorios/);checks++;
const resolved=box.ctrlCruzarIdentidadNOI([historical],items,[current],'o',[resolution])[0];ok(resolved.identidad.rfc===historical.rfc&&current.rfc===resolution.rfc_validado,'Conserva ambas fuentes sin corregir caracteres globalmente');
assert.throws(()=>box.ctrlCruzarIdentidadNOI([{...historical,nss:'99999999999'}],items,[current],'o',[resolution]),/contradictorios|personas distintas/);checks++;
assert.throws(()=>box.ctrlCruzarIdentidadNOI([historical],items,[current],'o',[{...resolution,trabajador_id:'OTRO'}]),/contradictorios/);checks++;
ok(box.ctrlIdentificadorNOI('nss',1234567890)==='01234567890','Conserva cero inicial NSS');
ok(box.ctrlNombreIdentidadNOI('ÁNA Prueba Alfa')===box.ctrlNombreIdentidadNOI('PRUEBA ALFA ANA'),'Orden del nombre y acentos');
assert.throws(()=>cross([{...rows[0],rfc:w2.rfc,nss:''}]),/contradictorios|no concuerdan/);checks++;
assert.throws(()=>cross([{...rows[0],nss:w1.nss,rfc:w2.rfc}]),/personas distintas/);checks++;
assert.throws(()=>cross(rows,[w1,w2,{...w1,id:'duplicado'}]),/duplicada/);checks++;
assert.throws(()=>cross([{...rows[0],rfc:'',nss:'',nombre:'',curp:''}]),/por sí solo/);checks++;
assert.throws(()=>cross([{...rows[0],rfc:'',nss:''}],[w1,{...w1,id:'dup',rfc:''}]),/ambiguo/);checks++;
assert.throws(()=>cross([rows[0],{...rows[0],m:101}]),/datos distintos/);checks++;
ok(cross([rows[0],{...rows[0]}]).length===1,'Duplicado exacto no suma dos veces');
ok(cross([{...rows[0],rfc:'',nss:''}])[0].w.id==='a','Nombre completo único sin identificadores');
ok(cross([{...rows[0],rfc:'',nss:'',nombre:'OTRA PERSONA'}])[0].w===undefined,'No acepta sólo el mismo número');
ok(cross([{...rows[0],rfc:'PRUC900101AB3',nss:'',nombre:'OTRA PERSONA'}],[{...w1,obra_id:'otra'}])[0].w===undefined,'Identidad de otro centro no cruza');
let conflictos;
try{cross([{...rows[0],rfc:'PRUX900101AB1'},{...rows[1],rfc:'PRUY900101AB2'}]);}catch(e){conflictos=e;}
ok(conflictos?.conflictosNOI?.length===2,'Informa todos los conflictos en una lectura, no sólo el primero');
ok(conflictos.message.includes('PRUX900101AB1')&&conflictos.message.includes(w1.rfc),'Explica el campo y ambos valores sin sobrescribirlos');
ok(conflictos.conflictosNOI[0].fila===2&&conflictos.conflictosNOI[1].fila===3,'Conserva hoja, fila y persona para corregir la fuente');
(async()=>{
 await box.ctrlLeerArchivoNOI({files:[{name:'FICTICIO.xlsx',arrayBuffer:async()=>new ArrayBuffer(0)}]});
 ok(!messages.length,messages.join(' '));ok(box.preview.length===2&&box.preview.every(x=>x.estatus==='COINCIDE'),'Importador completo cruza por UUID, sin falsos faltantes');
 ok(box.window._CTRLNOI.rows[0].detalle.identidad_noi.numero_noi===3,'Fuente trazable en payload');
 matrix[1][2]=w2.rfc;
 await box.ctrlLeerArchivoNOI({files:[{name:'ERROR.xlsx',arrayBuffer:async()=>new ArrayBuffer(0)}]});
 ok(box.window._CTRLNOI===null&&messages.length===1,'Fallo invalida conciliación anterior sin permitir guardarla');
 ok(el.innerHTML.includes('conflicto(s) de identidad')&&!el.innerHTML.includes('id="noi-save"'),'Archivo legible con discrepancia: panel accionable y sin guardar parcial');matrix[1][2]=w1.rfc;
 const previous=box.window._CTRL_CIERRE;
 await box.ctrlLeerArchivoNOI({files:[{name:'CAMBIO.xlsx',arrayBuffer:async()=>{box.window._CTRL_CIERRE={...previous};return new ArrayBuffer(0);}}]});
 ok(box.window._CTRLNOI===null&&messages.at(-1).includes('Cambió'),'Descarta lectura al cambiar cierre');
 console.log('PASS '+checks+' contratos de identidad NOI: claves cruzadas, igualdad engañosa, duplicados, contradicciones, alcance y contexto.');
})().catch(e=>{console.error(e);process.exitCode=1;});
