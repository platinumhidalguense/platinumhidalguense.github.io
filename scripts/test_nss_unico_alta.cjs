// NSS en el alta/edición de trabajadores (05): dígito verificador, NSS único por persona y aviso de año de nacimiento.
// Caso de origen (datos ficticios con la misma forma): dos altas del mismo día con el NSS de una persona nacida en 1992
// capturado también a otra nacida en 2002; NOI rechazaba el archivo por «NSS repetido en la selección».
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn');
let n=0;const ok=(c,m)=>{assert(c,m);n++;};
const src=fs.readFileSync('frontend/modulos/05-alta-edicion.js','utf8'),fns={};
for(const nd of acorn.parse(src,{ecmaVersion:'latest'}).body)if(nd.type==='FunctionDeclaration')fns[nd.id.name]=src.slice(nd.start,nd.end);
for(const k of ['nssDigitoOk','nssDeOtraPersona','validateWorker'])ok(fns[k],'función '+k+' en 05');
const util=fs.readFileSync('frontend/modulos/00-configuracion-utilidades.js','utf8');
const rx=util.match(/const RX = \{[^\n]*\};/)[0];
// NSS ficticios con dígito verificador válido.
const dv=b=>{let s=0;for(let i=0;i<10;i++){let d=Number(b[i]);if(i%2===1){d*=2;if(d>9)d-=9;}s+=d;}return b+((10-s%10)%10);};
const NSS92=dv('9916920001'),NSS02=dv('9916020002');
const marcas=[];
const box={console,String,Number,Array,Object,RegExp,Set,Map,marcas,OBRA:{id:'o1',empresa_codigo:'JIRE'},
 WORKERS:[{id:'a',obra_id:'o1',no_trab:860,primer_apellido:'UNO',segundo_apellido:'FICTICIO',nombres:'PERSONA',curp:'XAXX920211HHGLRN02',nss:NSS92,estatus:'ACTIVO'},
  {id:'h',obra_id:'o1',no_trab:null,primer_apellido:'HISTORICO',nombres:'SIN CURP',curp:null,nss:dv('9916850003'),estatus:'BAJA'}]};
vm.createContext(box);
vm.runInContext(`${rx}\nfunction valMark(id,ok){marcas.push([id,ok]);}\nfunction fullName(w){return [w.primer_apellido,w.segundo_apellido,w.nombres].filter(Boolean).join(' ');}
 function bankFromClabe(){return 'BBVA';}\n${fns.nssDigitoOk}\n${fns.avisoAnioNss||""}\n${fns.nssDeOtraPersona}\nconst today=()=>'2026-12-01',fmtD=v=>String(v||'').slice(0,10).split('-').reverse().join('/');\n${fns.fechasIncongruentes}\n${fns.sueldoIncongruente}\n${fns.validateWorker}`,box);
const base={nombres:'DOS',primer_apellido:'OTRO',curp:'XEXX021217HHGRLHA2',rfc:'',nss:NSS02,clabe:'',cp:'',telefono:'',correo:'',cuenta:'',observaciones:'',fecha_alta:'2026-11-30'};
const val=(w,id)=>JSON.parse(JSON.stringify(vm.runInContext(`validateWorker(${JSON.stringify(w)},${JSON.stringify(id??null)})`,box)));
// Dígito verificador.
ok(vm.runInContext(`nssDigitoOk('${NSS92}')&&nssDigitoOk('${NSS02}')`,box),'NSS válidos aceptados');
const malo=NSS02.slice(0,10)+String((Number(NSS02[10])+1)%10);
ok(!vm.runInContext(`nssDigitoOk('${malo}')`,box),'dígito verificador alterado: inválido');
let r=val({...base,nss:malo});ok(r.errs.some(e=>/dígito verificador/.test(e)),'alta con dígito verificador incorrecto: bloquea');
// Caso de origen: NSS de otra persona (CURP distinta) en el mismo centro.
r=val({...base,nss:NSS92});
ok(r.errs.some(e=>e.includes('El NSS '+NSS92+' ya pertenece a otra persona: #860 UNO FICTICIO PERSONA')),'NSS de otra persona: bloquea y la nombra: '+r.errs.join(' | '));
ok(!r.warns.some(e=>/año de nacimiento/.test(e)),'con el bloqueo no se agrega además el aviso de año');
// Editar a la misma persona conserva su NSS.
r=val({...base,curp:'XAXX920211HHGLRN02',nss:NSS92},'a');ok(!r.errs.length,'editar a la persona dueña del NSS no bloquea: '+r.errs.join(' | '));
// Misma persona (misma CURP) reingresando: no bloquea.
r=val({...base,curp:'XAXX920211HHGLRN02',nss:NSS92});ok(!r.errs.some(e=>/otra persona/.test(e)),'misma CURP: no es otra persona');
// Registro histórico sin CURP con el mismo NSS: no bloquea.
r=val({...base,nss:dv('9916850003'),curp:'XEXX850101HHGRLHA2'});ok(!r.errs.length,'histórico sin CURP no bloquea: '+r.errs.join(' | '));
// NSS correcto de la persona: sin errores ni avisos de NSS.
r=val(base);ok(!r.errs.length&&!r.warns.some(e=>/NSS/.test(e)),'NSS propio (año 02 = CURP 02): sin errores ni avisos');
// Año de nacimiento distinto: sólo aviso.
r=val({...base,nss:dv('9916990004')});ok(!r.errs.length&&r.warns.some(e=>/año de nacimiento 99 y la CURP 02/.test(e)),'año de nacimiento distinto: aviso, no bloqueo');
ok(marcas.some(([id,v])=>id==='nss'&&v===false),'campo NSS marcado en rojo cuando bloquea');
console.log('PASS NSS en alta/edición: '+n+' comprobaciones; dígito verificador, NSS único por persona (CURP) y aviso de año de nacimiento.');
