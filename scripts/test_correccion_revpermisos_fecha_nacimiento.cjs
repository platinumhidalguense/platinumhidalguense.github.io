// Fecha de nacimiento escrita a mano (05): si no existe o está incompleta, la ficha no se guarda sin ella ni borra la que ya tenía.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),acorn=require('acorn');
let n=0;const ok=(c,m)=>{assert(c,m);n++;};
const src=fs.readFileSync('frontend/modulos/05-alta-edicion.js','utf8'),util=fs.readFileSync('frontend/modulos/00-configuracion-utilidades.js','utf8'),fns={};
for(const nd of acorn.parse(src,{ecmaVersion:'latest'}).body)if(nd.type==='FunctionDeclaration')fns[nd.id.name]=src.slice(nd.start,nd.end);
const constante=k=>{for(const nd of acorn.parse(util,{ecmaVersion:'latest'}).body)if(nd.type==='VariableDeclaration'&&nd.declarations.some(d=>d.id.name===k))return util.slice(nd.start,nd.end);throw Error('falta '+k);};
const box={console,String,Number,Array,Object,RegExp,Set,Map,Date,marcas:[],campo:'',OBRA:{id:'o1',empresa_codigo:'JIRE'},WORKERS:[{id:'a',obra_id:'o1',nombres:'PERSONA',primer_apellido:'FICTICIA',fecha_nacimiento:'1990-02-05',fecha_alta:'2026-11-30',estatus:'ACTIVO'}]};
vm.createContext(box);
vm.runInContext(`${constante('RX')}\n${constante('dmyAiso')}\nconst $=id=>id==='f-fecha_nacimiento'?{value:campo}:null;function valMark(id,v){marcas.push([id,v]);}function fullName(w){return w.nombres;}function bankFromClabe(){return '';}
 const today=()=>'2026-12-01',fmtD=v=>String(v||'').slice(0,10).split('-').reverse().join('/');\n${fns.nssDigitoOk}\n${fns.nssDeOtraPersona}\n${fns.fechasIncongruentes}\n${fns.sueldoIncongruente}\n${fns.validateWorker}`,box);
const base={nombres:'PERSONA',primer_apellido:'FICTICIA',curp:'',rfc:'',nss:'',clabe:'',cp:'',telefono:'',correo:'',cuenta:'',observaciones:'',fecha_alta:'2026-11-30'};
const val=(texto,id=null)=>{box.campo=texto;box.marcas.length=0;return JSON.parse(vm.runInContext(`JSON.stringify(validateWorker({...${JSON.stringify(base)},fecha_nacimiento:dmyAiso(campo)},${JSON.stringify(id)}))`,box));};
for(const t of ['31/02/1990','15/02/90','05/13/1990','05/02'])for(const id of [null,'a']){
  const r=val(t,id);ok(r.errs.some(e=>/fecha de nacimiento no existe o está incompleta/.test(e))&&r.campos.includes('fecha_nacimiento'),`«${t}» ${id?'al modificar':'en el alta'} detiene el guardado`);
  ok(box.marcas.some(([k,v])=>k==='fecha_nacimiento'&&!v),`«${t}» marca el campo`);
}
for(const t of ['05/02/1990','5/2/1990','']){const r=val(t);ok(!r.campos.includes('fecha_nacimiento'),`«${t||'vacío'}» se puede guardar`);}
console.log(`PASS fecha de nacimiento escrita a mano: ${n} comprobaciones.`);
