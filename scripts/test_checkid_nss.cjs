// CheckID: el NSS oficial (IMSS, consultado con la CURP de la ficha) se puede aplicar a la ficha con confirmación.
// Código real de 25 (consulta y aplicación) y 05 (dígito verificador y NSS de otra persona). Respuesta de CheckID simulada
// con la forma del API; datos ficticios. Sin red ni consultas reales (cada consulta real gasta una solicitud del plan).
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn'),{parseHTML}=require('linkedom');
let n=0;const ok=(c,m)=>{assert(c,m);n++;};
const fns={};
for(const p of ['frontend/modulos/25-validaciones-cfdi.js','frontend/modulos/05-alta-edicion.js']){const s=fs.readFileSync(p,'utf8');
 for(const nd of acorn.parse(s,{ecmaVersion:'latest'}).body)if(nd.type==='FunctionDeclaration')fns[nd.id.name]=s.slice(nd.start,nd.end);}
for(const k of ['checkidConsulta','actualizarNssCheckid','ckInvoke','nssDigitoOk','nssDeOtraPersona'])ok(fns[k],'función '+k);
const dv=b=>{let s=0;for(let i=0;i<10;i++){let d=Number(b[i]);if(i%2===1){d*=2;if(d>9)d-=9;}s+=d;}return b+((10-s%10)%10);};
const NSS_A=dv('9916920001'),NSS_B=dv('9916020002');
const {document}=parseHTML('<html><body><div id="ck-out"></div></body></html>');
const box={document,console,JSON,String,Number,Array,Object,RegExp,Promise,Error,Set,Map,toasts:[],confirms:[],updates:[],invocaciones:[],respuesta:null,confirmar:true,
 WORKERS:[{id:'a',no_trab:860,primer_apellido:'UNO',nombres:'PERSONA',curp:'XAXX920211HHGLRN02',nss:NSS_A},
  {id:'b',no_trab:861,primer_apellido:'DOS',nombres:'PERSONA',curp:'XEXX021217HHGRLHA2',nss:NSS_A}]};
box.window=box;
box.sb={functions:{invoke:(nombre,{body})=>{box.invocaciones.push({nombre,body});return Promise.resolve({data:box.respuesta,error:null});}},
 from:t=>{const st={t,f:[]};const q={update(v){st.v=v;return q;},eq(k,v){st.f.push(['eq',k,v]);return q;},or(x){st.f.push(['or',x]);return q;},
  select(){box.updates.push(st);const w=box.WORKERS.find(x=>x.id===st.f.find(f=>f[1]==='id')[2]);
   const igual=st.f.filter(f=>f[1]==='nss').every(f=>String(w.nss)===f[2]);return Promise.resolve({data:igual?[{...w,...st.v}]:[],error:null});}};return q;}};
vm.createContext(box);
vm.runInContext(`const $=id=>document.getElementById(id);const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 function fullName(w){return [w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' ');}
 function toast(m,t){toasts.push([m,t]);} function confirm(m){confirms.push(m);return confirmar;} function markWrite(){} function closeModal(){} function openDetail(){} function exigeEdicion(){return true;} function puedeEditarTrabajador(){return true;}
 ${fns.ckInvoke}\n${fns.checkidConsulta}\n${fns.actualizarNssCheckid}\n${fns.nssDigitoOk}\n${fns.nssDeOtraPersona}`,box);
const respuesta=nss=>({exitoso:true,resultado:{nss:{exitoso:true,nss},curp:{exitoso:true,curp:'XEXX021217HHGRLHA2',nombres:'PERSONA',primerApellido:'DOS'}}});
const out=()=>document.getElementById('ck-out').innerHTML;
(async()=>{
 // Caso de origen: #861 tiene el NSS de #860; CheckID (por su CURP) devuelve su NSS propio.
 box.respuesta=respuesta(NSS_B);
 await vm.runInContext("checkidConsulta('b','nss')",box);
 ok(box.invocaciones.at(-1).body.tipo==='nss'&&box.invocaciones.at(-1).body.valor==='XEXX021217HHGRLHA2','consulta CheckID con la CURP de la ficha');
 ok(out().includes('difiere (base: '+NSS_A+')')&&out().includes('Usar el NSS oficial '+NSS_B),'muestra diferencia y botón para aplicar el NSS oficial');
 // Cancelar no escribe.
 box.confirmar=false;await vm.runInContext('actualizarNssCheckid()',box);
 ok(box.updates.length===0&&/Actualizar el NSS de DOS PERSONA/.test(box.confirms.at(-1)),'confirmación obligatoria; cancelar no escribe');
 // Confirmar: escribe sólo el NSS, condicionado al NSS anterior.
 box.confirmar=true;await vm.runInContext('actualizarNssCheckid()',box);
 const u=box.updates.at(-1);
 ok(u&&u.t==='trabajadores'&&JSON.stringify(u.v)===JSON.stringify({nss:NSS_B}),'sólo se escribe el NSS');
 ok(u.f.some(f=>f[1]==='id'&&f[2]==='b')&&u.f.some(f=>f[1]==='nss'&&f[2]===NSS_A),'condicionado al id y al NSS anterior (concurrencia)');
 ok(box.WORKERS.find(w=>w.id==='b').nss===NSS_B&&/NSS actualizado/.test(box.toasts.at(-1)[0]),'ficha actualizada en memoria y aviso');
 // NSS oficial que ya está en otra ficha: no se aplica.
 box.WORKERS.find(w=>w.id==='a').nss=NSS_A;box.WORKERS.push({id:'c',no_trab:900,primer_apellido:'TRES',nombres:'PERSONA',curp:'XIXX850101HHGRLHA2',nss:dv('9916850003')});
 box.respuesta=respuesta(NSS_A);const antes=box.updates.length;
 await vm.runInContext("checkidConsulta('c','nss')",box);await vm.runInContext('actualizarNssCheckid()',box);
 ok(box.updates.length===antes&&/ya está en la ficha de #860 UNO PERSONA/.test(box.toasts.at(-1)[0]),'NSS de otra persona: no se aplica y se nombra la ficha');
 // NSS devuelto con dígito verificador incorrecto: no se aplica.
 const malo=NSS_B.slice(0,10)+String((Number(NSS_B[10])+1)%10);box.respuesta=respuesta(malo);
 await vm.runInContext("checkidConsulta('c','nss')",box);await vm.runInContext('actualizarNssCheckid()',box);
 ok(box.updates.length===antes&&/no es válido/.test(box.toasts.at(-1)[0]),'NSS inválido: no se aplica');
 // Ficha cambiada entre la consulta y la aplicación: no se aplica.
 box.respuesta=respuesta(dv('9916850004'));await vm.runInContext("checkidConsulta('c','nss')",box);
 box.WORKERS.find(w=>w.id==='c').nss=dv('9916850005');await vm.runInContext('actualizarNssCheckid()',box);
 ok(box.updates.length===antes&&/La ficha cambió/.test(box.toasts.at(-1)[0]),'ficha cambiada: vuelve a consultar');
 // NSS que coincide: sin botón.
 box.respuesta=respuesta(NSS_A);await vm.runInContext("checkidConsulta('a','nss')",box);
 ok(out().includes('coincide con la base')&&!out().includes('Usar el NSS oficial'),'NSS que coincide: sin botón');
 // Consulta por RFC: no ofrece aplicar NSS.
 box.WORKERS.find(w=>w.id==='a').rfc='XAXX920211AB1';box.respuesta=respuesta(NSS_B);await vm.runInContext("checkidConsulta('a','rfc')",box);
 ok(!out().includes('Usar el NSS oficial'),'consulta por RFC no ofrece aplicar el NSS');
 console.log('PASS CheckID NSS: '+n+' comprobaciones; NSS oficial por CURP aplicado con confirmación, validación y concurrencia.');
})().catch(e=>{console.error(e);process.exit(1);});
