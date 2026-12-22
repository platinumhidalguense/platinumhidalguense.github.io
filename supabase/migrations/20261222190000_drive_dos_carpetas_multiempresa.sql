-- Drive documental, segunda parte (22/12/2026): dos carpetas de obra, varias razones sociales por carpeta y formatos reales.
-- Al leer las carpetas reales (sólo lectura) se confirmó que:
--  · Una misma carpeta puede guardar documentos de más de una razón social y de contratistas: la razón social de cada archivo se
--    decide por su contenido (RFC emisor o registro patronal), nunca por la carpeta.
--  · Los comprobantes de BBVA traen el folio del lote (global) o el folio interbancario (individual) que PLATINUM ya guarda en
--    pagos.folio_lote: identifica el mismo pago aunque el PDF no sea byte por byte el mismo.
--  · Hay pólizas, balanzas, relaciones de CFDI del SAT, registros de obra SIROC y opiniones de cumplimiento sin categoría propia.
-- Nada de esto escribe en Drive ni cambia nómina, pagos, fichas u obligaciones: sólo vínculos, contexto y propuestas.

-- ───────────────────────── Columnas nuevas ─────────────────────────
alter table platinum_internal.drive_conexiones add column if not exists empresas_adicionales text[] not null default '{}';
do $$ begin
 if not exists(select 1 from pg_constraint where conname='drive_conexiones_empresas_check' and conrelid='platinum_internal.drive_conexiones'::regclass) then
  alter table platinum_internal.drive_conexiones add constraint drive_conexiones_empresas_check
   check (array_position(empresas_adicionales,null) is null and not (empresa_codigo=any(empresas_adicionales)) and cardinality(empresas_adicionales)<=10);
 end if;
end $$;
comment on column platinum_internal.drive_conexiones.empresas_adicionales is 'Otras razones sociales propias que pueden aparecer en la carpeta, además de empresa_codigo.';
alter table platinum_internal.drive_elementos add column if not exists empresa_documento text;
alter table platinum_internal.drive_elementos add column if not exists emisor_tercero text;
alter table platinum_internal.drive_elementos add column if not exists emparejado_en timestamptz;
-- Cuándo toca volver a emparejarlo sin descargarlo otra vez (null: en la siguiente pasada).
alter table platinum_internal.drive_elementos add column if not exists reemparejar_en timestamptz;
-- Lecturas interrumpidas por tiempo o memoria del servidor, aparte de los intentos por otra causa: sólo ésas se leen solas.
alter table platinum_internal.drive_cola add column if not exists interrupciones int not null default 0;
comment on column platinum_internal.drive_elementos.empresa_documento is 'Razón social propia a la que pertenece el documento según su contenido; null si no se pudo determinar.';
comment on column platinum_internal.drive_elementos.emisor_tercero is 'RFC del emisor cuando el documento es de un tercero (contratista): no se vincula a personas ni a registros patronales propios.';
create index if not exists drive_elementos_reemparejar on platinum_internal.drive_elementos(conexion_id,reemparejar_en nulls first)
 where situacion='VIGENTE' and lectura in ('LEIDO','REQUIERE_VLM');
create index if not exists drive_propuestas_iguales on platinum_internal.drive_propuestas(tipo,destino,trabajador_id) where estado<>'OBSOLETA';

alter table platinum_internal.drive_asociaciones drop constraint if exists drive_asociaciones_criterio_check;
alter table platinum_internal.drive_asociaciones add constraint drive_asociaciones_criterio_check
 check (criterio in ('DRIVE_ID','SHA256','UUID','IDENTIDAD_Y_PERIODO','REGISTRO_PATRONAL','OBLIGACION_SEMANA','MANUAL','FOLIO_BANCO','SIROC','RFC_EMPRESA'));

-- ───────────────────────── Matriz de clasificación: categorías que faltaban ─────────────────────────
insert into platinum_internal.drive_taxonomia(categoria,area,nombre,niveles,nivel_persona,modulo,modulo_estado,reglas,extraibles,validaciones,orden) values
('CFDI_RELACION','NOMINA_CFDI','Relación de CFDI de nómina descargada del SAT (Excel)','{RAZON_SOCIAL,PERIODO}',false,'Recibos de nómina · Faltan recibos de nómina · Conciliador','EXISTENTE',
 'Hoja con columnas de folio fiscal (UUID), emisor, receptor, total y estado del CFDI, con varios folios.',
 '{uuids,uuids_cancelados,operaciones,total_neto,rfc_emisor,registro_patronal,periodo_inicio,periodo_fin}',
 '{"RFC emisor = razón social propia","Cada folio fiscal existe en PLATINUM (los que faltan quedan como propuesta)","Un CFDI cancelado ante el SAT no debe seguir activo"}',35),
('PAGO_REFERENCIADO','PAGOS_CONCILIACION','Pago referenciado o de convenio (CIE) que no es de nómina','{RAZON_SOCIAL,PERIODO}',false,'Documentos de Drive (consulta)','NUEVO',
 'Comprobante bancario de un convenio CIE con referencia y sin relación con IMSS, INFONAVIT ni FONACOT.',
 '{referencia,importe_total,fecha_operacion,folio_unico}','{"No se aplica a personas ni a obligaciones de nómina"}',55),
('CUMPLIMIENTO_FISCAL','OBLIGACIONES_PATRONALES','Opinión de cumplimiento, declaración o acuse (SAT, IMSS, INFONAVIT, SISUB, ICSOE, ISN)','{RAZON_SOCIAL,PERIODO}',false,'Expediente de cumplimiento · Contratistas / REPSE','EXISTENTE',
 'Opinión del cumplimiento, acuse SISUB o ICSOE, o declaración del impuesto sobre nómina, con RFC de la empresa.',
 '{rfc_emisor,folio,fecha,sentido,periodo_inicio,periodo_fin}',
 '{"RFC = razón social propia; si es de un contratista, no se mezcla con el cumplimiento propio","Nunca se asocia a una persona"}',115),
('SIROC_OBRA','OBRA_ADMINISTRACION','Registro de obra SIROC (alta, reporte bimestral o vinculación de trabajadores)','{OBRA,RAZON_SOCIAL}',false,'Contratistas / REPSE · Avisos de alta SIROC','EXISTENTE',
 'Acuse del SIROC o listado con registro de obra (C seguido de 7 dígitos), registro patronal y fechas de la obra.',
 '{registro_obra,registros_obra,registro_patronal,rfc_emisor,folio,fecha,obra_inicio,obra_termino,monto_ejercido,periodo_inicio,periodo_fin}',
 '{"El registro de obra existe en un centro de la razón social","Si lo comparten varios centros, se vincula a la razón social y se listan los centros"}',182),
('POLIZA_CONTABLE','OBRA_ADMINISTRACION','Póliza contable (egresos, diario o ingresos)','{RAZON_SOCIAL,PERIODO}',false,'Fiscal y costos','EXISTENTE',
 'Documento «Póliza de egresos/diario/ingresos» con cuentas, debe y haber.',
 '{folio,fecha,importe_total,descripcion,folio_documento}','{"Consulta: no crea pagos ni recibos; el comprobante de origen se lee por separado"}',192),
('BALANZA_COMPROBACION','OBRA_ADMINISTRACION','Balanza de comprobación','{RAZON_SOCIAL,PERIODO}',false,'Fiscal y costos','EXISTENTE',
 'Documento «Balanza de comprobación» con saldos inicial y final por cuenta.',
 '{rfc_emisor,periodo_inicio,periodo_fin}','{"RFC = razón social propia"}',194)
on conflict (categoria) do update set area=excluded.area,nombre=excluded.nombre,niveles=excluded.niveles,nivel_persona=excluded.nivel_persona,
 modulo=excluded.modulo,modulo_estado=excluded.modulo_estado,reglas=excluded.reglas,extraibles=excluded.extraibles,validaciones=excluded.validaciones,orden=excluded.orden;
-- Categorías que ya existían: lo que ahora se extrae y cómo se vincula.
update platinum_internal.drive_taxonomia t set extraibles=x.extraibles,validaciones=x.validaciones,reglas=coalesce(x.reglas,t.reglas) from (values
 ('NOMINA_REPORTE','{periodo_inicio,periodo_fin,periodicidad,numero_nomina,personas,percepciones,deducciones,total_neto,registro_patronal,rfc_emisor,uuids}'::text[],
  '{"Periodo = semana o quincena del centro","Total = suma de CFDI del periodo","El reporte de un contratista no se mezcla con la nómina propia"}'::text[],null::text),
 ('COMPROBANTE_BANCARIO_INDIVIDUAL','{clave_rastreo,folio_banco,folio_lote,folio_unico,cuenta_ult4,importe,fecha_operacion,descripcion,estado_operacion,porcentaje_firmado}',
  '{"Huella = pagos.hash, o folio del banco + importe + fecha = un pago registrado","Cuenta destino = cuenta/CLABE de la ficha","Importe = obligación de la semana"}',null),
 ('COMPROBANTE_BANCARIO_GLOBAL','{folio_lote,operaciones,exitosas,rechazadas,importe_total,fecha_operacion,descripcion}',
  '{"Huella o folio de lote compartido por varios pagos","Operaciones e importe del banco = pagos registrados con ese folio","No duplicar con los comprobantes individuales de las mismas operaciones"}',null),
 ('SUA_ARCHIVO','{registro_patronal,rfc_emisor,periodo_inicio,periodo_fin,bimestre,folio_sua,importe_total,personas}',
  '{"Registro patronal existe en los centros de la razón social","Periodo mensual o bimestral válido","Nunca se asocia a una persona"}',null),
 ('CEDULA_CUOTAS_IMSS','{registro_patronal,rfc_emisor,emision,periodo_inicio,periodo_fin,importe_total,personas}',
  '{"Registro patronal existe","Periodo mensual (EMA) o bimestral (EBA) válido","Nunca se asocia a una persona"}',null),
 ('PAGO_CUOTAS','{registro_patronal,periodo_inicio,periodo_fin,linea_captura,folio_sua,importe_total,fecha_operacion,personas}',
  '{"Registro patronal existe","Importe = cédula/SUA del periodo","Nunca se asocia a una persona"}',null),
 ('FACTURA_CFDI','{cfdi_uuid,rfc_emisor,rfc_receptor,importe_total,fecha}','{"RFC emisor o receptor = razón social propia"}',
  'CFDI de tipo I, E o P: XML, o su representación impresa con folio fiscal, emisor y receptor.')) x(categoria,extraibles,validaciones,reglas)
 where t.categoria=x.categoria;

-- ───────────────────────── Razón social por contenido ─────────────────────────
create or replace function platinum_internal.drive_rfc(p text) returns text language sql immutable set search_path='' as $$
 select case when upper(regexp_replace(coalesce(p,''),'[[:space:].-]','','g')) ~ '^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$' then upper(regexp_replace(p,'[[:space:].-]','','g')) end $$;

-- Razón social propia por su RFC (Configuración → empresa_<código>).
create or replace function platinum_internal.drive_empresa_rfc(p_rfc text) returns text language sql stable security definer set search_path='' as $$
 select min(substr(k.clave,9)) from public.config k where k.clave like 'empresa\_%' and platinum_internal.drive_rfc(p_rfc) is not null
  and platinum_internal.drive_rfc(k.valor->>'rfc')=platinum_internal.drive_rfc(p_rfc) having count(*)=1 $$;

-- ───────────────────────── Permisos con varias razones sociales ─────────────────────────
-- Carpeta de una sola razón social: igual que antes. Con varias: un archivo cuya razón social se conoce lo ve quien tiene esa razón
-- social completa; las carpetas y lo que aún no se lee (o no se pudo atribuir) sólo quien tiene completas TODAS las de la carpeta.
-- Un contexto de varias razones sociales se guarda como «A+B»: lo ve sólo quien tiene completas todas.
create or replace function platinum_internal.drive_ve_contexto(c platinum_internal.drive_conexiones,p_obra uuid,p_empresa text,p_documento text,p_restringido boolean) returns boolean
language sql stable security definer set search_path='' as $$
 select case
  when p_obra is not null then platinum_internal.drive_ve(p_obra,null)
  when p_empresa is not null then (select bool_and(platinum_internal.drive_ve(null,x)) from unnest(string_to_array(p_empresa,'+')) x)
  when p_documento is not null and p_documento<>c.empresa_codigo then platinum_internal.drive_ve(null,p_documento)
  when cardinality(c.empresas_adicionales)=0 or p_documento is not null then platinum_internal.drive_ve(case when p_restringido then null else c.obra_id end,c.empresa_codigo)
  else (select bool_and(platinum_internal.drive_ve(null,x)) from unnest(c.empresas_adicionales||c.empresa_codigo) x)
 end $$;

create or replace function platinum_internal.drive_categoria_restringida(p_categoria text) returns boolean
language sql stable security definer set search_path='' as $$
 select p_categoria is null or p_categoria='PENDIENTE_CLASIFICACION' or coalesce((select t.nivel_persona or not (t.niveles && '{CENTRO,OBRA}'::text[])
  from platinum_internal.drive_taxonomia t where t.categoria=p_categoria),true) $$;

create or replace function platinum_internal.drive_ve_elemento(e platinum_internal.drive_elementos) returns boolean
language sql stable security definer set search_path='' as $$
 -- Sin vínculo vigente, un documento de persona (o aún sin leer o sin clasificar) puede ser de cualquier centro de la razón
 -- social, y uno de toda la razón social (póliza, balanza, relación del SAT, cuotas) no es de un centro: sólo los ve quien tiene la
 -- razón social completa. Carpetas, atajos y documentos de centro u obra quedan en el centro de la conexión.
 select platinum_internal.drive_ve_contexto(c,e.ctx_obra,e.ctx_empresa,e.empresa_documento,
  e.tipo in ('ARCHIVO','WORKSPACE') and platinum_internal.drive_categoria_restringida(e.categoria))
 from platinum_internal.drive_conexiones c where c.id=e.conexion_id
$$;

create or replace function platinum_internal.drive_ve_conexion(c platinum_internal.drive_conexiones) returns boolean
language sql stable security definer set search_path='' as $$ select platinum_internal.drive_ve_contexto(c,null,null,null,false) $$;
alter policy drive_conexiones_lectura on platinum_internal.drive_conexiones using (platinum_internal.drive_ve_conexion(drive_conexiones));

-- El contexto del archivo sale de sus vínculos vigentes; con vínculos de varias razones sociales queda «A+B» (sólo quien tiene todas).
create or replace function platinum_internal.drive_recalcular_contexto(p_conexion uuid,p_file text) returns void
language plpgsql security definer set search_path='' as $$
declare v_obra uuid; v_emp text; v_rp text; v_todas text[]; v_nivel boolean;
begin
 select case when count(distinct a.obra_id) filter (where a.obra_id is not null)=1 then max(a.obra_id::text)::uuid end,max(a.registro_patronal),
  coalesce(bool_or(a.nivel in ('REGISTRO_PATRONAL','RAZON_SOCIAL')),false) or count(distinct a.obra_id) filter (where a.obra_id is not null)>1
 into v_obra,v_rp,v_nivel
 from platinum_internal.drive_asociaciones a where a.conexion_id=p_conexion and a.file_id=p_file and a.estado='VIGENTE';
 select array_agg(distinct x) into v_todas from platinum_internal.drive_asociaciones a,unnest(string_to_array(a.empresa_codigo,'+')) x
  where a.conexion_id=p_conexion and a.file_id=p_file and a.estado='VIGENTE';
 if v_nivel or cardinality(v_todas)>1 then v_obra:=null; v_emp:=array_to_string(v_todas,'+'); end if;
 update platinum_internal.drive_elementos set ctx_obra=v_obra,ctx_empresa=v_emp,ctx_registro_patronal=v_rp,
  empresa_documento=case when cardinality(v_todas)>1 then null else empresa_documento end,updated_at=now()
  where conexion_id=p_conexion and file_id=p_file;
end $$;

-- ───────────────────────── Vínculos y propuestas ─────────────────────────
-- ¿Sirve la propuesta q para no repetirla en la carpeta p_conexion? Sólo si quien consulta esta carpeta también puede ver aquélla (la misma
-- carpeta, o una cuyas razones sociales están todas en ésta y no es más amplia que el centro de ésta) y, mientras siga pendiente, si su archivo continúa en Drive.
create or replace function platinum_internal.drive_propuesta_vale(q platinum_internal.drive_propuestas,p_conexion uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select (q.conexion_id=p_conexion or exists(select 1 from platinum_internal.drive_conexiones o,platinum_internal.drive_conexiones c where o.id=q.conexion_id and c.id=p_conexion
   and (o.empresa_codigo||o.empresas_adicionales) <@ (c.empresa_codigo||c.empresas_adicionales) and (o.obra_id is not distinct from c.obra_id or c.obra_id is null or cardinality(c.empresas_adicionales)>0)))
  and (q.estado<>'PENDIENTE' or exists(select 1 from platinum_internal.drive_elementos k where k.conexion_id=q.conexion_id and k.file_id=q.file_id and k.situacion='VIGENTE')) $$;

-- La misma propuesta (mismo tipo, destino y dato) hecha por otra copia del archivo: no se repite. Una relación de CFDI cuyos folios ya
-- se revisaron o descartaron todos tampoco vuelve a proponerse cuando la lista se acorta. La razón social sin alta es propia de cada carpeta.
create or replace function platinum_internal.drive_ya_propuesto(p_conexion uuid,p_file text,p_tipo text,p_destino text,p_drive jsonb,p_trabajador uuid default null) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from platinum_internal.drive_propuestas q where q.tipo=p_tipo and q.destino=p_destino and q.estado<>'OBSOLETA'
  and (p_trabajador is null or q.trabajador_id=p_trabajador) and (p_destino<>'drive_conexiones.empresas' or q.conexion_id=p_conexion)
  and ((q.valor_drive=p_drive and (q.conexion_id,q.file_id) is distinct from (p_conexion,p_file))
   or (p_drive ? 'uuids' and q.estado in ('REVISADA','DESCARTADA') and q.valor_drive->'uuids' @> (p_drive->'uuids')))
  and platinum_internal.drive_propuesta_vale(q,p_conexion)) $$;

-- Un archivo que sale de Drive (papelera, fuera de la carpeta, sin acceso) ya no sostiene propuestas pendientes; si vuelve, se empareja otra vez.
create or replace function platinum_internal.drive_elementos_situacion() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.situacion='VIGENTE' then
  update platinum_internal.drive_propuestas set estado='OBSOLETA' where conexion_id=old.conexion_id and file_id=old.file_id and estado='PENDIENTE';
 elsif new.situacion='VIGENTE' then new.reemparejar_en:=null;
 end if;
 return new;
end $$;
drop trigger if exists drive_elementos_situacion on platinum_internal.drive_elementos;
create trigger drive_elementos_situacion before update of situacion on platinum_internal.drive_elementos for each row
 when (old.situacion is distinct from new.situacion) execute function platinum_internal.drive_elementos_situacion();

create or replace function platinum_internal.drive_asociar(p_conexion uuid,p_file text,p_sha text,p_nivel text,p_relacion text,p_criterio text,p_confianza numeric,
 p_estado text,p_trabajador uuid default null,p_obra uuid default null,p_empresa text default null,p_rp text default null,p_documento uuid default null,
 p_pagos uuid[] default null,p_obligacion uuid default null,p_desde date default null,p_hasta date default null,p_candidatos jsonb default null,p_nota text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_clave text; v_id uuid; v_empresa text; v_ant platinum_internal.drive_asociaciones;
begin
 -- Con centro conocido, la razón social es la del centro (la carpeta puede tener documentos de varias).
 v_empresa:=coalesce((select o.empresa_codigo from public.obras o where o.id=p_obra),p_empresa);
 v_clave:=md5(concat_ws('|',p_conexion,p_file,coalesce(p_sha,''),p_nivel,p_relacion,coalesce(p_trabajador::text,''),coalesce(p_obra::text,''),coalesce(p_rp,''),
  coalesce(p_documento::text,''),coalesce(array_to_string(p_pagos,','),''),coalesce(p_obligacion::text,''),coalesce(p_desde::text,''),
  p_criterio,v_empresa,case when p_criterio='SIROC' then substring(p_nota from 'C[0-9]{7}') end));
 select * into v_ant from platinum_internal.drive_asociaciones where clave=v_clave and estado in ('VIGENTE','PROPUESTA');
 if v_ant.id is not null then
  -- El mismo vínculo re-afirmado: si cambió su estado, sus candidatos o su nota (p. ej. una ficha candidata ya no existe) se actualiza
  -- y queda en la bitácora.
  if v_ant.estado<>p_estado or v_ant.candidatos is distinct from p_candidatos or v_ant.confianza<>p_confianza or v_ant.nota is distinct from platinum_internal.drive_texto(p_nota) then
   update platinum_internal.drive_asociaciones set estado=p_estado,confianza=p_confianza,candidatos=p_candidatos,nota=platinum_internal.drive_texto(p_nota) where id=v_ant.id;
   if v_ant.estado<>p_estado or v_ant.candidatos is distinct from p_candidatos then
    insert into platinum_internal.drive_reparaciones(conexion_id,file_id,asociacion_id,fuente,vinculo_anterior,vinculo_nuevo,motivo,actor,clave)
    values (p_conexion,p_file,v_ant.id,'EMPAREJAMIENTO',case when v_ant.estado=p_estado then jsonb_build_object('candidatos',v_ant.candidatos) end,
     jsonb_strip_nulls(jsonb_build_object('estado',p_estado,'candidatos',p_candidatos)),
     case when v_ant.estado<>p_estado then 'Vínculo recalculado: '||lower(p_estado) else 'Vínculo recalculado: cambiaron las candidatas' end,(select auth.uid()),
     'ESTADO:'||v_ant.id||':'||p_estado||':'||extract(epoch from clock_timestamp())::text)
    on conflict (clave) do nothing;
   end if;
  end if;
  return v_ant.id;
 end if;
 insert into platinum_internal.drive_asociaciones(conexion_id,file_id,sha256,nivel,trabajador_id,obra_id,empresa_codigo,registro_patronal,obligacion_id,documento_id,pago_ids,
  periodo_desde,periodo_hasta,relacion,criterio,confianza,estado,candidatos,nota,creado_por,clave)
 values (p_conexion,p_file,p_sha,p_nivel,p_trabajador,p_obra,v_empresa,p_rp,p_obligacion,p_documento,p_pagos,p_desde,p_hasta,p_relacion,p_criterio,p_confianza,p_estado,
  p_candidatos,platinum_internal.drive_texto(p_nota),(select auth.uid()),v_clave)
 returning id into v_id;
 insert into platinum_internal.drive_reparaciones(conexion_id,file_id,asociacion_id,fuente,vinculo_anterior,vinculo_nuevo,motivo,actor,clave)
 values (p_conexion,p_file,v_id,'EMPAREJAMIENTO',null,jsonb_strip_nulls(jsonb_build_object('nivel',p_nivel,'relacion',p_relacion,'criterio',p_criterio,'estado',p_estado,
   'trabajador_id',p_trabajador,'obra_id',p_obra,'registro_patronal',p_rp,'documento_id',p_documento,'pago_ids',p_pagos,'obligacion_id',p_obligacion)),
  case when p_estado='PROPUESTA' then 'Vínculo propuesto: coincidencia no única' else 'Vínculo histórico por '||p_criterio end,(select auth.uid()),'NUEVO:'||v_id)
 on conflict (clave) do nothing;
 return v_id;
end $$;

create or replace function platinum_internal.drive_proponer(p_conexion uuid,p_file text,p_version bigint,p_tipo text,p_destino text,p_trabajador uuid,p_obra uuid,
 p_platinum jsonb,p_drive jsonb,p_evidencia bigint[],p_detalle text) returns void language sql security definer set search_path='' as $$
 insert into platinum_internal.drive_propuestas(conexion_id,file_id,version,tipo,destino,trabajador_id,obra_id,valor_platinum,valor_drive,evidencia,detalle,clave)
 values (p_conexion,p_file,p_version,p_tipo,p_destino,p_trabajador,p_obra,p_platinum,p_drive,coalesce(p_evidencia,'{}'),platinum_internal.drive_texto(p_detalle),
  -- La clave es el contenido (huella), no la versión: renombrar o mover el archivo no revive lo que ya se revisó o descartó.
  md5(concat_ws('|',p_conexion,p_file,coalesce((select coalesce(k.sha256_leido,k.sha256) from platinum_internal.drive_elementos k where k.conexion_id=p_conexion and k.file_id=p_file),
   'v'||p_version),p_tipo,p_destino,coalesce(p_trabajador::text,''),coalesce(p_drive::text,''))))
 on conflict (clave) do update set vista_en=clock_timestamp(),version=excluded.version,evidencia=excluded.evidencia,
  -- Lo que PLATINUM tiene hoy (puede haber cambiado desde que se propuso); lo ya revisado conserva lo que se vio al decidir.
  valor_platinum=case when platinum_internal.drive_propuestas.estado in ('PENDIENTE','OBSOLETA') then excluded.valor_platinum else platinum_internal.drive_propuestas.valor_platinum end,
  detalle=case when platinum_internal.drive_propuestas.estado in ('PENDIENTE','OBSOLETA') then excluded.detalle else platinum_internal.drive_propuestas.detalle end,
  estado=case when platinum_internal.drive_propuestas.estado='OBSOLETA' then 'PENDIENTE' else platinum_internal.drive_propuestas.estado end $$;

-- Emparejamiento: mismo recálculo completo por lectura; ahora con razón social por contenido, folio del banco, SIROC y relación de CFDI.
create or replace function platinum_internal.drive_emparejar(p_conexion uuid,p_file text) returns jsonb
language plpgsql security definer set search_path='' as $$
-- Se recalcula todo el emparejamiento del archivo en cada lectura: los vínculos automáticos que ya no se sostienen se cierran
-- (con reparación) y los que cambian de estado quedan en la bitácora. Nada de esto toca datos de PLATINUM.
declare
 c platinum_internal.drive_conexiones; e platinum_internal.drive_elementos; t platinum_internal.drive_taxonomia; r record; m platinum_internal.drive_asociaciones;
 v_sha text; v_uuid text; v_rfc text; v_curp text; v_nss text; v_rp text; v_desde date; v_hasta date; v_neto numeric;
 v_docs uuid[]; v_trabs uuid[]; v_obras uuid[]; v_pagos uuid[]; v_trab uuid; v_obra uuid; v_doc uuid; v_ids int; v_conf int; v_n int;
 v_hecho text:='SIN_COINCIDENCIA'; v_persona boolean; v_patronal boolean; v_semana int; v_oblig uuid; tw record; v_emp text; v_t2 uuid[]; v_o2 uuid[];
 v_vistos uuid[]:='{}'; v_personas uuid[]:='{}'; v_cands uuid[]; v_varios boolean; v_global boolean;
 -- Lo que apunta a una persona, por criterio (se decide al final si coinciden).
 v_doc_trab uuid; v_doc_obra uuid; v_doc_id uuid; v_doc_lista uuid[]; v_doc_desde date; v_doc_hasta date; v_doc_sem int;
 v_pago_trab uuid; v_pago_obra uuid; v_pago_sem int;
 v_uuid_trab uuid; v_uuid_obra uuid; v_uuid_docs uuid[];
 v_txt text[]; v_nsss text[]; v_inicio timestamptz:=clock_timestamp();
 -- Razón social del documento (por contenido), razones sociales de la carpeta y dónde se buscan personas y registros patronales.
 v_emps text[]; v_e2 text[]; v_busca text[]; v_ajena boolean:=false; v_tercero text; v_emisor text; v_receptor text;
 v_folio text; v_imp numeric; v_fop date; v_ops int; v_exi int; v_crit_pago text:='SHA256'; v_dato jsonb; v_canc text[]; v_sum numeric; v_rech int; v_dif boolean:=false;
 -- Dónde ya está guardado este mismo original o pago (cualquier razón social propia) y razones sociales en las que se busca.
 v_e3 text[]; v_alc text[]; v_huella boolean; v_edo text; v_ok boolean:=true; v_nd int; v_sumd numeric; v_todos boolean;
begin
 select * into c from platinum_internal.drive_conexiones where id=p_conexion;
 select * into e from platinum_internal.drive_elementos where conexion_id=p_conexion and file_id=p_file for update;
 if not found or e.situacion<>'VIGENTE' then return jsonb_build_object('resultado','NO_VIGENTE'); end if;
 select * into t from platinum_internal.drive_taxonomia where categoria=e.categoria;
 v_sha:=coalesce(e.sha256_leido,e.sha256);
 v_emps:=c.empresa_codigo||c.empresas_adicionales;
 v_persona:=coalesce(t.nivel_persona,false);
 -- Documento patronal, de centro o de obra (categoría reconocida que no es de persona): nunca se vincula a una persona.
 v_patronal:=t.categoria is not null and t.categoria<>'PENDIENTE_CLASIFICACION' and not v_persona;
 -- Contenido reemplazado en Drive: se cierran TODOS los vínculos de la huella anterior, también las elecciones manuales
 -- (una elección hecha sobre otro contenido no sostiene el nuevo), y se registra la reparación.
 for r in select * from platinum_internal.drive_asociaciones a where a.conexion_id=p_conexion and a.file_id=p_file
   and a.estado in ('VIGENTE','PROPUESTA') and a.sha256 is distinct from v_sha loop
  update platinum_internal.drive_asociaciones set estado='REEMPLAZADA',cerrado_en=now(),
   motivo_cierre=case when r.criterio='MANUAL' then 'Nueva versión del archivo en Drive: la elección manual debe confirmarse de nuevo' else 'Nueva versión del archivo en Drive' end
  where id=r.id;
  insert into platinum_internal.drive_reparaciones(conexion_id,file_id,asociacion_id,fuente,vinculo_anterior,vinculo_nuevo,motivo,actor,clave)
  values (p_conexion,p_file,r.id,'DRIVE',jsonb_strip_nulls(to_jsonb(r)-'clave'),null,'Contenido reemplazado en Drive (versión '||e.version||')',null,'CIERRE:'||r.id)
  on conflict (clave) do nothing;
 end loop;
 update platinum_internal.drive_propuestas set estado='OBSOLETA' where conexion_id=p_conexion and file_id=p_file and estado='PENDIENTE' and version<e.version;
 update platinum_internal.drive_elementos set identidad_validada_en=null,periodo_validado_en=null,vinculado_ficha_en=null,vinculado_obligacion_en=null,
  pago_aplicado_en=null,cfdi_validado_en=null where conexion_id=p_conexion and file_id=p_file;

 v_uuid:=upper(platinum_internal.drive_campo(p_conexion,p_file,'cfdi_uuid'));
 if v_uuid !~ '^[A-F0-9]{8}(-[A-F0-9]{4}){3}-[A-F0-9]{12}$' then v_uuid:=null; end if;
 v_rfc:=nullif(regexp_replace(upper(coalesce(platinum_internal.drive_campo(p_conexion,p_file,'rfc'),'')),'[[:space:].-]','','g'),'');
 v_curp:=nullif(regexp_replace(upper(coalesce(platinum_internal.drive_campo(p_conexion,p_file,'curp'),'')),'[[:space:].-]','','g'),'');
 v_nss:=nullif(regexp_replace(coalesce(platinum_internal.drive_campo(p_conexion,p_file,'nss'),''),'\D','','g'),'');
 if v_nss is not null then v_nss:=lpad(v_nss,11,'0'); end if;
 v_rp:=nullif(regexp_replace(upper(coalesce(platinum_internal.drive_campo(p_conexion,p_file,'registro_patronal'),'')),'[^A-Z0-9]','','g'),'');
 begin v_desde:=platinum_internal.drive_campo(p_conexion,p_file,'periodo_inicio')::date; exception when others then v_desde:=null; end;
 begin v_hasta:=platinum_internal.drive_campo(p_conexion,p_file,'periodo_fin')::date; exception when others then v_hasta:=null; end;
 begin v_neto:=platinum_internal.drive_campo(p_conexion,p_file,'neto')::numeric; exception when others then v_neto:=null; end;

 -- Comprobantes del banco: folio, importe, fecha, operaciones y estado de la operación.
 if e.categoria in ('COMPROBANTE_BANCARIO_GLOBAL','COMPROBANTE_BANCARIO_INDIVIDUAL') then
  v_folio:=nullif(regexp_replace(upper(coalesce(platinum_internal.drive_campo(p_conexion,p_file,'folio_lote'),platinum_internal.drive_campo(p_conexion,p_file,'folio_banco'),'')),'[^A-Z0-9]','','g'),'');
  begin v_imp:=round(platinum_internal.drive_campo(p_conexion,p_file,case when v_patronal then 'importe_total' else 'importe' end)::numeric,2); exception when others then v_imp:=null; end;
  begin v_fop:=platinum_internal.drive_campo(p_conexion,p_file,'fecha_operacion')::date; exception when others then v_fop:=null; end;
  begin v_exi:=platinum_internal.drive_campo(p_conexion,p_file,'exitosas')::int; exception when others then v_exi:=null; end;
  begin v_ops:=coalesce(v_exi,platinum_internal.drive_campo(p_conexion,p_file,'operaciones')::int); exception when others then v_ops:=v_exi; end;
  begin v_rech:=coalesce(platinum_internal.drive_campo(p_conexion,p_file,'rechazadas'),'0')::int; exception when others then v_rech:=0; end;
  -- ¿La operación quedó hecha? Sin estado impreso, sí; con estado, sólo los que el banco da por concluidos. Una operación rechazada, cancelada,
  -- pendiente, en proceso o firmada a medias no es un pago.
  v_edo:=regexp_replace(upper(coalesce(platinum_internal.drive_campo(p_conexion,p_file,'estado_operacion'),'')),'[^A-Z]','','g');
  v_ok:=(v_edo='' or v_edo ~ '^(OPERAD|EXITOS|LIQUIDAD|APLICAD|AUTORIZAD|PROCESAD|COMPLETAD|ABONAD|PAGAD)[OA]S?$')
   and coalesce(platinum_internal.drive_campo(p_conexion,p_file,'porcentaje_firmado'),'100') ~ '^(100|1[0-9]{2})$';
 end if;

 -- 0) ¿De qué razón social es? RFC emisor (o receptor en una factura recibida); sin RFC, el registro patronal o la razón social en la que
 -- PLATINUM ya guarda ese mismo original, pago o CFDI. Nunca la carpeta: ésta sólo se usa cuando nada en el contenido la contradice.
 v_emisor:=platinum_internal.drive_rfc(platinum_internal.drive_campo(p_conexion,p_file,'rfc_emisor'));
 v_receptor:=platinum_internal.drive_rfc(platinum_internal.drive_campo(p_conexion,p_file,'rfc_receptor'));
 v_emp:=coalesce(case when e.categoria='FACTURA_CFDI' then platinum_internal.drive_empresa_rfc(v_receptor) end,platinum_internal.drive_empresa_rfc(v_emisor));
 if v_rp is not null then
  select array_agg(distinct o.empresa_codigo) into v_e2 from public.obras o where o.empresa_codigo is not null
   and regexp_replace(upper(coalesce(o.registro_patronal,'')),'[^A-Z0-9]','','g')=v_rp;
  -- El registro es de una razón social de la carpeta, o sólo de otra(s) razón(es) social(es) propia(s): entonces el documento es ajeno.
  if v_emp is null and cardinality(v_e2)>0 and (cardinality(v_e2)=1 or not (v_e2 && v_emps)) then v_emp:=v_e2[1]; end if;
 end if;
 select array_agg(distinct x.emp) into v_e3 from (
  select o.empresa_codigo emp from public.documentos d join public.obras o on o.id=d.obra_id where v_sha ~ '^[a-f0-9]{64}$' and d.hash=v_sha and not coalesce(d.anulado,false)
  union select o.empresa_codigo from public.pagos p join public.obras o on o.id=p.obra_id where v_sha ~ '^[a-f0-9]{64}$' and p.hash=v_sha
  union select o.empresa_codigo from public.pagos p join public.obras o on o.id=p.obra_id where p.folio_lote=v_folio and (v_patronal or (round(p.importe,2)=v_imp and (v_fop is null or p.fecha_pago=v_fop)))
  union select o.empresa_codigo from public.documentos d join public.obras o on o.id=d.obra_id where not v_patronal and v_uuid is not null and upper(d.cfdi_uuid)=v_uuid and not coalesce(d.anulado,false)
 ) x where x.emp is not null;
 if v_emp is null and cardinality(v_e3)>0 and not (v_e3 && v_emps) then v_emp:=v_e3[1]; end if;
 -- El mismo original o lote abarca una razón social de la carpeta y otra propia: se busca en todas y sólo lo ve quien las tiene completas.
 v_alc:=v_emps;
 if v_e3 && v_emps then select array_agg(distinct x) into v_alc from unnest(v_emps||v_e3) x; end if;
 -- Emisor que no es ninguna razón social propia: documento de un tercero (contratista). Sólo se afirma si la configuración tiene el
 -- RFC de todas las razones sociales de la carpeta y, en una factura, si tampoco el receptor es propio.
 if v_emp is null and v_emisor is not null and (e.categoria<>'FACTURA_CFDI' or v_receptor is not null)
   and not exists(select 1 from unnest(v_emps) x where not exists(select 1 from public.config k where k.clave='empresa_'||x and platinum_internal.drive_rfc(k.valor->>'rfc') is not null)) then
  v_tercero:=v_emisor;
 end if;
 v_ajena:=v_emp is not null and not (v_emp=any(v_emps));
 -- Personas y registros patronales: sólo en la razón social del documento; si no se conoce, en las de la carpeta.
 v_busca:=case when v_ajena or v_tercero is not null then '{}'::text[] when v_emp is not null then array[v_emp] else v_emps end;
 if v_emp is null and v_tercero is null and cardinality(v_emps)=1 then v_emp:=v_emps[1]; end if;
 update platinum_internal.drive_elementos set empresa_documento=v_emp,emisor_tercero=v_tercero,emparejado_en=now() where conexion_id=p_conexion and file_id=p_file;
 if v_ajena then
  v_dato:=to_jsonb(v_emp);
  if not platinum_internal.drive_ya_propuesto(p_conexion,p_file,'DISCREPANCIA','drive_conexiones.empresas',v_dato) then
   perform platinum_internal.drive_proponer(p_conexion,p_file,e.version,'DISCREPANCIA','drive_conexiones.empresas',null,null,to_jsonb(v_emps),v_dato,
    platinum_internal.drive_evidencia(p_conexion,p_file,'{rfc_emisor,rfc_receptor,registro_patronal,folio_lote,folio_banco,cfdi_uuid}'),'El documento es de otra razón social propia que no está dada de alta en esta carpeta: no se vincula');
  end if;
 end if;
 -- Documento de persona que menciona varios identificadores válidos de la misma clase (p. ej. representante y trabajador).
 v_varios:=v_persona and exists(select 1 from platinum_internal.drive_extracciones x where x.conexion_id=p_conexion and x.file_id=p_file and x.vigente
  and x.validacion='VALIDADO' and x.campo ~ '^(curp|rfc|nss)\[[0-9]+\]$');

 -- Elección manual vigente sobre este mismo contenido: prevalece; no se recalculan los vínculos de persona.
 select * into m from platinum_internal.drive_asociaciones a where a.conexion_id=p_conexion and a.file_id=p_file and a.estado='VIGENTE'
  and a.criterio='MANUAL' and a.nivel='TRABAJADOR' and a.sha256 is not distinct from v_sha order by a.created_at desc limit 1;
 if m.id is not null then v_vistos:=v_vistos||m.id; v_trab:=m.trabajador_id; v_obra:=m.obra_id; v_hecho:='MANUAL'; end if;

 -- 1) Mismo archivo ya guardado en PLATINUM (huella SHA-256 que Drive informa o que se calculó al leer).
 if v_sha ~ '^[a-f0-9]{64}$' then
  select array_agg(d.id order by d.created_at,d.id),array_agg(distinct d.trabajador_id) filter (where d.trabajador_id is not null),array_agg(distinct d.obra_id),
   array_agg(distinct o.empresa_codigo) into v_docs,v_trabs,v_obras,v_e2 from public.documentos d join public.obras o on o.id=d.obra_id
   where d.hash=v_sha and not coalesce(d.anulado,false) and o.empresa_codigo=any(v_alc);
  if coalesce(cardinality(v_docs),0)>0 then
   if v_patronal or coalesce(cardinality(v_trabs),0)<>1 then
    -- Documento patronal, o un mismo original para varias personas (p. ej. acuse por lote): centro o razón social, nunca una persona.
    v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,case when cardinality(v_obras)=1 then 'CENTRO' else 'RAZON_SOCIAL' end,'MISMO_ARCHIVO','SHA256',1,'VIGENTE',
     null,case when cardinality(v_obras)=1 then v_obras[1] end,array_to_string(v_e2,'+'),null,case when cardinality(v_docs)=1 then v_docs[1] end,null,null,null,null,
     case when cardinality(v_docs)>1 then to_jsonb(v_docs) end,
     case when v_patronal then 'Documento patronal o de centro: se vincula al centro, no a una persona' else 'Original compartido por '||coalesce(cardinality(v_trabs),0)||' personas' end);
    v_hecho:=case when v_hecho='SIN_COINCIDENCIA' then case when v_patronal then 'MISMO_ARCHIVO_CENTRO' else 'MISMO_ARCHIVO_VARIAS_PERSONAS' end else v_hecho end;
   else
    v_doc_trab:=v_trabs[1]; v_doc_lista:=v_docs;
    select d.id,d.obra_id,d.periodo_inicio,d.periodo_fin,public.norm_semana(d.semana::text) sem into r from public.documentos d
     where d.id=v_docs[1];
    v_doc_obra:=r.obra_id; v_doc_desde:=r.periodo_inicio; v_doc_hasta:=r.periodo_fin; v_doc_sem:=r.sem;
    v_doc_id:=case when cardinality(v_docs)=1 then v_docs[1] end;
    v_personas:=v_personas||v_doc_trab;
   end if;
  end if;
  -- Originales del Conciliador y del aguinaldo.
  for r in select a.obra_id from public.archivos_conciliacion_nomina a join public.obras o on o.id=a.obra_id where a.sha256=v_sha and o.empresa_codigo=any(v_emps)
   union select a.obra_id from public.control_aguinaldo_archivos a join public.obras o on o.id=a.obra_id where a.sha256=v_sha and o.empresa_codigo=any(v_emps) loop
   v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,'CENTRO','MISMO_ARCHIVO','SHA256',1,'VIGENTE',null,r.obra_id,v_emp);
   if v_hecho='SIN_COINCIDENCIA' then v_hecho:='MISMO_ARCHIVO_CENTRO'; end if;
  end loop;
 end if;

 -- 1b) Comprobantes bancarios. Global (centro, varios pagos u origen GLOBAL) o individual (un pago de una persona), por la huella del original o
 -- por el folio del banco que PLATINUM guarda en pagos.folio_lote: folio de lote en el global; folio interbancario, importe y fecha en el
 -- individual. El folio sirve cuando el PDF de Drive no es byte por byte el que se importó.
 v_huella:=v_sha ~ '^[a-f0-9]{64}$' and exists(select 1 from public.pagos p join public.obras o on o.id=p.obra_id where p.hash=v_sha and o.empresa_codigo=any(v_alc));
 select array_agg(p.id order by p.id),array_agg(distinct p.trabajador_id) filter (where p.trabajador_id is not null),array_agg(distinct p.obra_id),
  coalesce(bool_or(upper(coalesce(p.origen,''))='GLOBAL'),false),count(*) filter (where p.trabajador_id is null),array_agg(distinct o.empresa_codigo)
  into v_pagos,v_t2,v_o2,v_global,v_n,v_e2 from public.pagos p join public.obras o on o.id=p.obra_id
  where ((v_huella and p.hash=v_sha) or (v_patronal and p.folio_lote=v_folio)) and o.empresa_codigo=any(v_alc);
 if coalesce(cardinality(v_pagos),0)>0 then
  v_global:=v_global or cardinality(v_pagos)>1 or v_patronal or coalesce(cardinality(v_t2),0)<>1 or v_n>0;
  if v_global then
   -- Queda en el centro sólo si todos los pagos del lote están registrados y son de ese centro; si faltan, pueden ser de otro.
   v_todos:=v_ops is null or cardinality(v_pagos)>=v_ops;
   v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,case when cardinality(v_o2)=1 and v_todos then 'CENTRO' else 'RAZON_SOCIAL' end,'COMPROBANTE_GLOBAL',
    case when v_huella then 'SHA256' else 'FOLIO_BANCO' end,case when v_huella then 1 else 0.97 end,'VIGENTE',null,case when cardinality(v_o2)=1 then v_o2[1] end,array_to_string(v_e2,'+'),
    null,null,v_pagos,null,null,null,null,case when v_huella then 'Comprobante global de ' else 'Mismo folio de lote bancario: ' end||cardinality(v_pagos)||' pago(s)'
     ||case when v_todos then '' else ' registrados de '||v_ops||' operaciones' end);
   if v_hecho='SIN_COINCIDENCIA' then v_hecho:='COMPROBANTE_GLOBAL'; end if;
   if v_todos and v_ok and not exists(select 1 from public.pagos p where p.id=any(v_pagos) and p.estado is distinct from 'EXITOSO') then
    update platinum_internal.drive_elementos set pago_aplicado_en=now() where conexion_id=p_conexion and file_id=p_file;
   end if;
  else
   v_pago_trab:=v_t2[1]; v_pago_obra:=v_o2[1];
   select public.norm_semana(p.semana::text) into v_pago_sem from public.pagos p where p.id=v_pagos[1];
   v_personas:=v_personas||v_pago_trab;
  end if;
 end if;
 if v_folio is not null and coalesce(cardinality(v_pagos),0)=0 then
  if not v_patronal and v_imp is not null then
   select array_agg(p.id order by p.id),array_agg(distinct p.trabajador_id) filter (where p.trabajador_id is not null),array_agg(distinct p.obra_id) into v_pagos,v_t2,v_o2
    from public.pagos p join public.obras o on o.id=p.obra_id where p.folio_lote=v_folio and round(p.importe,2)=v_imp and (v_fop is null or p.fecha_pago=v_fop) and o.empresa_codigo=any(v_alc);
   if cardinality(v_pagos)=1 then
    v_crit_pago:='FOLIO_BANCO';
    if cardinality(v_t2)=1 then
     v_pago_trab:=v_t2[1]; v_pago_obra:=v_o2[1];
     select public.norm_semana(p.semana::text) into v_pago_sem from public.pagos p where p.id=v_pagos[1];
     v_personas:=v_personas||v_pago_trab;
    else
     v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,'CENTRO','COMPROBANTE_INDIVIDUAL','FOLIO_BANCO',0.97,'VIGENTE',null,v_o2[1],null,null,null,v_pagos,
      null,null,null,null,'El pago con este folio todavía no tiene ficha en PLATINUM');
     if v_hecho='SIN_COINCIDENCIA' then v_hecho:='COMPROBANTE_INDIVIDUAL'; end if;
    end if;
   elsif cardinality(v_pagos)>1 then v_pagos:=null;
   end if;
  end if;
  -- El banco lo pagó y ese folio no está en ningún pago: se propone importarlo (una vez, aunque haya varias copias del comprobante).
  -- Una operación que el banco no da por concluida no es un pago que falte.
  if coalesce(cardinality(v_pagos),0)=0 and coalesce(v_ops,1)>0 and v_hecho='SIN_COINCIDENCIA' and m.id is null and not v_ajena and v_tercero is null
    and v_ok
    and (v_patronal or platinum_internal.drive_campo(p_conexion,p_file,'descripcion') ~* '(nomina|n.mina|aguinaldo|finiquito|liquidacion)')
    and not exists(select 1 from public.pagos p where p.folio_lote=v_folio) then
   v_dato:=jsonb_strip_nulls(jsonb_build_object('folio',v_folio,'importe',v_imp,'fecha',v_fop,'operaciones',case when v_patronal then v_ops end));
   if not platinum_internal.drive_ya_propuesto(p_conexion,p_file,'ALTA_DOCUMENTO','pagos.folio_lote',v_dato) then
    perform platinum_internal.drive_proponer(p_conexion,p_file,e.version,'ALTA_DOCUMENTO','pagos.folio_lote',null,null,null,v_dato,
     platinum_internal.drive_evidencia(p_conexion,p_file,'{folio_lote,folio_banco,importe,importe_total,fecha_operacion,exitosas}'),
     'El folio de este comprobante del banco no está en los pagos de PLATINUM: se importa en «Importar pagos bancarios»');
   end if;
  end if;
 end if;
 -- Comprobante global contra lo registrado: operaciones e importe. Si el banco informa las exitosas se comparan sólo los pagos exitosos; si
 -- sólo informa el total, todos los registrados con ese folio. Un pago registrado dos veces (misma persona, importe y fecha) no es una
 -- diferencia, y el importe se compara sólo si no hubo rechazos.
 if v_folio is not null and v_patronal and coalesce(cardinality(v_pagos),0)>0 and v_ops is not null then
  select count(*),round(coalesce(sum(p.importe),0),2) into v_n,v_sum from public.pagos p where p.id=any(v_pagos) and (v_exi is null or p.estado='EXITOSO');
  select count(*),round(coalesce(sum(q.importe),0),2) into v_nd,v_sumd from (select distinct coalesce(p.trabajador_id,p.id),p.importe,p.fecha_pago from public.pagos p
   where p.id=any(v_pagos) and (v_exi is null or p.estado='EXITOSO')) q;
  if not (v_ops in (v_n,v_nd)) or (v_rech=0 and v_imp is not null and abs(v_imp-v_sum)>0.01 and abs(v_imp-v_sumd)>0.01) then
   v_dato:=jsonb_strip_nulls(jsonb_build_object('folio',v_folio,'operaciones',v_ops,'importe',case when v_rech=0 then v_imp end));
   if not platinum_internal.drive_ya_propuesto(p_conexion,p_file,'DISCREPANCIA','pagos.folio_lote',v_dato) then
    perform platinum_internal.drive_proponer(p_conexion,p_file,e.version,'DISCREPANCIA','pagos.folio_lote',null,case when cardinality(v_o2)=1 then v_o2[1] end,
     jsonb_build_object('pagos',v_n,'importe',v_sum),v_dato,platinum_internal.drive_evidencia(p_conexion,p_file,'{folio_lote,exitosas,operaciones,importe_total}'),
     'Las operaciones o el importe del comprobante del banco no coinciden con los pagos registrados con ese folio');
   end if;
  end if;
 end if;

 -- 2) Mismo CFDI (UUID) con otros bytes: no se duplica PDF/XML del mismo UUID.
 if v_uuid is not null and not v_patronal then
  select array_agg(x.doc order by x.doc),array_agg(distinct x.trab),array_agg(distinct x.obra) into v_uuid_docs,v_trabs,v_obras from (
   select d.id doc,d.trabajador_id trab,d.obra_id obra from public.documentos d where upper(d.cfdi_uuid)=v_uuid and not coalesce(d.anulado,false) and d.trabajador_id is not null
   union select v.documento_id,v.trabajador_id,v.obra_id from platinum_internal.cfdi_pdf_verificados v where upper(v.uuid)=v_uuid and v.trabajador_id is not null) x
   join public.obras o on o.id=x.obra where o.empresa_codigo=any(v_alc);
  if cardinality(v_trabs)=1 then
   v_uuid_trab:=v_trabs[1]; v_uuid_obra:=v_obras[1]; v_personas:=v_personas||v_uuid_trab;
  elsif cardinality(v_trabs)>1 and m.id is null then
   v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,'TRABAJADOR','MISMO_CFDI','UUID',0.5,'PROPUESTA',null,null,v_emp,null,null,null,null,v_desde,v_hasta,
    to_jsonb(v_trabs),'El UUID aparece con varias personas en PLATINUM');
   perform platinum_internal.drive_proponer(p_conexion,p_file,e.version,'VINCULO_AMBIGUO','drive_asociaciones',null,null,to_jsonb(v_trabs),to_jsonb(v_uuid),
    platinum_internal.drive_evidencia(p_conexion,p_file,'{cfdi_uuid}'),'UUID con varias personas en PLATINUM');
   v_hecho:='AMBIGUO';
  end if;
 end if;

 -- Decisión: huella, comprobante individual y UUID deben apuntar a la misma persona. Si no, ningún vínculo de persona queda
 -- vigente: un vínculo propuesto con todas las candidatas y una propuesta para que una persona autorizada elija.
 select array_agg(distinct x) into v_cands from unnest(v_personas) x where x is not null;
 if m.id is null and cardinality(v_cands)>1 then
  v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,'TRABAJADOR',
   case when v_doc_trab is not null then 'MISMO_ARCHIVO' when v_pago_trab is not null then 'COMPROBANTE_INDIVIDUAL' else 'MISMO_CFDI' end,
   case when v_doc_trab is not null then 'SHA256' when v_pago_trab is not null then v_crit_pago else 'UUID' end,0.5,'PROPUESTA',null,null,v_emp,null,
   v_doc_id,case when v_pago_trab is not null then v_pagos end,null,v_desde,v_hasta,to_jsonb(v_cands),'Los criterios (huella, pago y UUID) apuntan a personas distintas');
  perform platinum_internal.drive_proponer(p_conexion,p_file,e.version,'VINCULO_AMBIGUO','drive_asociaciones',null,null,to_jsonb(v_cands),
   jsonb_strip_nulls(jsonb_build_object('huella_documento',v_doc_trab,'huella_pago',v_pago_trab,'uuid',v_uuid_trab)),
   platinum_internal.drive_evidencia(p_conexion,p_file,'{cfdi_uuid,rfc,curp,nss}'),'La huella y el UUID apuntan a fichas distintas');
  v_hecho:='AMBIGUO';
 elsif m.id is null and cardinality(v_cands)=1 then
  v_trab:=v_cands[1];
  if v_doc_trab is not null then
   v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,'TRABAJADOR','MISMO_ARCHIVO','SHA256',1,'VIGENTE',v_doc_trab,v_doc_obra,v_emp,null,v_doc_id,null,null,
    v_doc_desde,v_doc_hasta,case when cardinality(v_doc_lista)>1 then to_jsonb(v_doc_lista) end,
    case when cardinality(v_doc_lista)>1 then 'El archivo está repetido en PLATINUM para la misma persona' end);
   v_obra:=v_doc_obra; v_doc:=v_doc_id; v_semana:=v_doc_sem; v_hecho:='MISMO_ARCHIVO';
  end if;
  if v_pago_trab is not null then
   v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,'TRABAJADOR','COMPROBANTE_INDIVIDUAL',v_crit_pago,case when v_crit_pago='SHA256' then 1 else 0.97 end,'VIGENTE',v_pago_trab,v_pago_obra,v_emp,null,null,v_pagos,null,null,null,null,
    case when not v_ok then 'El comprobante no muestra la operación como concluida'||case when v_edo<>'' then ' ('||lower(v_edo)||')' else '' end end);
   v_obra:=coalesce(v_obra,v_pago_obra); v_semana:=coalesce(v_semana,v_pago_sem);
   if v_hecho='SIN_COINCIDENCIA' then v_hecho:='COMPROBANTE_INDIVIDUAL'; end if;
   if v_ok and not exists(select 1 from public.pagos p where p.id=any(v_pagos) and p.estado is distinct from 'EXITOSO') then
    update platinum_internal.drive_elementos set pago_aplicado_en=now() where conexion_id=p_conexion and file_id=p_file;
   end if;
  end if;
  if v_uuid_trab is not null then
   if v_doc_trab is null then
    v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,'TRABAJADOR','MISMO_CFDI','UUID',1,'VIGENTE',v_uuid_trab,v_uuid_obra,v_emp,null,v_uuid_docs[1],null,null,v_desde,v_hasta,
     case when cardinality(v_uuid_docs)>1 then to_jsonb(v_uuid_docs) end);
   end if;
   v_obra:=coalesce(v_obra,v_uuid_obra); v_doc:=coalesce(v_doc,v_uuid_docs[1]);
   if v_hecho='SIN_COINCIDENCIA' then v_hecho:='MISMO_CFDI'; end if;
   update platinum_internal.drive_elementos set cfdi_validado_en=now() where conexion_id=p_conexion and file_id=p_file;
   select d.nomina_neto,d.semana into r from public.documentos d where d.id=v_uuid_docs[1];
   if v_semana is null then v_semana:=public.norm_semana(r.semana::text); end if;
   if v_neto is not null and r.nomina_neto is not null and round(r.nomina_neto,2)<>round(v_neto,2) then
    perform platinum_internal.drive_proponer(p_conexion,p_file,e.version,'DISCREPANCIA','documentos.nomina_neto',v_trab,v_obra,to_jsonb(r.nomina_neto),to_jsonb(v_neto),
     platinum_internal.drive_evidencia(p_conexion,p_file,'{neto,cfdi_uuid}'),'El neto del original en Drive no coincide con el registrado para el mismo UUID');
   end if;
  end if;
 end if;

 -- 3) Identidad (RFC/CURP/NSS) para documentos de persona sin coincidencia de archivo ni de UUID.
 if v_trab is null and v_hecho<>'AMBIGUO' and m.id is null and v_persona and (v_varios or coalesce(v_rfc,v_curp,v_nss) is not null) then
  if v_varios then
   -- Varias personas mencionadas: todas las fichas que coinciden con alguno de los identificadores son candidatas; nadie queda vigente.
   select array_agg(distinct regexp_replace(upper(x.valor#>>'{}'),'[[:space:].-]','','g')) filter (where split_part(x.campo,'[',1) in ('curp','rfc')),
    array_agg(distinct lpad(regexp_replace(x.valor#>>'{}','\D','','g'),11,'0')) filter (where split_part(x.campo,'[',1)='nss')
    into v_txt,v_nsss from platinum_internal.drive_extracciones x where x.conexion_id=p_conexion and x.file_id=p_file and x.vigente
     and x.validacion='VALIDADO' and x.campo ~ '^(curp|rfc|nss)(\[[0-9]+\])?$';
   select array_agg(distinct w.id) into v_trabs from public.trabajadores w join public.obras o on o.id=w.obra_id
    where o.empresa_codigo=any(v_busca) and not coalesce(w.eliminado,false) and (
     regexp_replace(upper(coalesce(w.curp,'')),'[[:space:].-]','','g')=any(coalesce(v_txt,'{}')) or regexp_replace(upper(coalesce(w.rfc,'')),'[[:space:].-]','','g')=any(coalesce(v_txt,'{}'))
     or (coalesce(w.nss,'')<>'' and lpad(regexp_replace(w.nss,'[[:space:].-]','','g'),11,'0')=any(coalesce(v_nsss,'{}'))));
   if cardinality(v_trabs)>0 then
    v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,'TRABAJADOR','IDENTIDAD','IDENTIDAD_Y_PERIODO',0.5,'PROPUESTA',null,null,v_emp,null,null,null,null,v_desde,v_hasta,
     to_jsonb(v_trabs),'El documento menciona a varias personas');
    perform platinum_internal.drive_proponer(p_conexion,p_file,e.version,'VINCULO_AMBIGUO','drive_asociaciones',null,null,to_jsonb(v_trabs),
     jsonb_strip_nulls(jsonb_build_object('identificadores',to_jsonb(v_txt),'nss',to_jsonb(v_nsss))),platinum_internal.drive_evidencia(p_conexion,p_file,'{rfc,curp,nss}'),
     'El documento menciona a varias personas: elige la ficha');
    v_hecho:='AMBIGUO';
   end if;
  else
  select array_agg(distinct w.id),array_agg(distinct w.obra_id) into v_trabs,v_obras from public.trabajadores w join public.obras o on o.id=w.obra_id
   where o.empresa_codigo=any(v_busca) and not coalesce(w.eliminado,false) and (
    (v_rfc is not null and regexp_replace(upper(w.rfc),'[[:space:].-]','','g')=v_rfc) or
    (v_curp is not null and regexp_replace(upper(w.curp),'[[:space:].-]','','g')=v_curp) or
    (v_nss is not null and lpad(regexp_replace(w.nss,'[[:space:].-]','','g'),11,'0')=v_nss));
  if cardinality(v_trabs)>1 and c.obra_id is not null then
   select array_agg(w.id),array_agg(distinct w.obra_id) into v_t2,v_o2 from public.trabajadores w where w.id=any(v_trabs) and w.obra_id=c.obra_id;
   if cardinality(v_t2)>=1 then v_trabs:=v_t2; v_obras:=v_o2; end if;
  end if;
  if cardinality(v_trabs)=1 then
   select w.* into tw from public.trabajadores w where w.id=v_trabs[1];
   -- Ningún identificador extraído puede contradecir la ficha.
   v_conf:=(case when v_rfc is not null and regexp_replace(upper(coalesce(tw.rfc,'')),'[[:space:].-]','','g') not in ('',v_rfc) then 1 else 0 end)
         +(case when v_curp is not null and regexp_replace(upper(coalesce(tw.curp,'')),'[[:space:].-]','','g') not in ('',v_curp) then 1 else 0 end)
         +(case when v_nss is not null and coalesce(tw.nss,'')<>'' and lpad(regexp_replace(tw.nss,'[[:space:].-]','','g'),11,'0')<>v_nss then 1 else 0 end);
   v_ids:=(case when v_rfc is not null and regexp_replace(upper(coalesce(tw.rfc,'')),'[[:space:].-]','','g')=v_rfc then 1 else 0 end)
         +(case when v_curp is not null and regexp_replace(upper(coalesce(tw.curp,'')),'[[:space:].-]','','g')=v_curp then 1 else 0 end)
         +(case when v_nss is not null and lpad(regexp_replace(coalesce(tw.nss,''),'[[:space:].-]','','g'),11,'0')=v_nss then 1 else 0 end);
   if v_conf=0 then
    v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,'TRABAJADOR','IDENTIDAD','IDENTIDAD_Y_PERIODO',case when v_ids>=2 then 0.95 else 0.85 end,'VIGENTE',
     tw.id,tw.obra_id,v_emp,null,null,null,null,v_desde,v_hasta);
    v_trab:=tw.id; v_obra:=tw.obra_id; v_hecho:='IDENTIDAD';
    -- Original que no está en PLATINUM: se propone darlo de alta por el flujo de importación existente. Una sola propuesta por
    -- persona y UUID (o huella): el XML, el PDF y las copias idénticas del mismo comprobante no generan altas repetidas.
    if not exists(select 1 from platinum_internal.drive_propuestas q where q.tipo='ALTA_DOCUMENTO' and q.trabajador_id=tw.id
      and q.estado in ('PENDIENTE','REVISADA','DESCARTADA') and (q.conexion_id,q.file_id) is distinct from (p_conexion,p_file) and ((v_uuid is not null and q.valor_drive->>'cfdi_uuid'=v_uuid) or q.valor_drive->>'sha256'=v_sha)
      and platinum_internal.drive_propuesta_vale(q,p_conexion)) then
     perform platinum_internal.drive_proponer(p_conexion,p_file,e.version,'ALTA_DOCUMENTO',t.modulo,tw.id,tw.obra_id,null,
      jsonb_strip_nulls(jsonb_build_object('categoria',e.categoria,'cfdi_uuid',v_uuid,'sha256',v_sha,'periodo_inicio',v_desde,'periodo_fin',v_hasta,'neto',v_neto)),
      platinum_internal.drive_evidencia(p_conexion,p_file,'{cfdi_uuid,rfc,curp,nss,periodo_inicio,periodo_fin,neto}'),'El original de Drive no está registrado en PLATINUM');
    end if;
   elsif not platinum_internal.drive_ya_propuesto(p_conexion,p_file,'DISCREPANCIA','trabajadores.identidad',jsonb_strip_nulls(jsonb_build_object('rfc',v_rfc,'curp',v_curp,'nss',v_nss)),tw.id) then
    perform platinum_internal.drive_proponer(p_conexion,p_file,e.version,'DISCREPANCIA','trabajadores.identidad',tw.id,tw.obra_id,
     jsonb_strip_nulls(jsonb_build_object('rfc',tw.rfc,'curp',tw.curp,'nss',tw.nss)),jsonb_strip_nulls(jsonb_build_object('rfc',v_rfc,'curp',v_curp,'nss',v_nss)),
     platinum_internal.drive_evidencia(p_conexion,p_file,'{rfc,curp,nss}'),'Los identificadores del documento contradicen la ficha');
   end if;
  elsif cardinality(v_trabs)>1 then
   v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,'TRABAJADOR','IDENTIDAD','IDENTIDAD_Y_PERIODO',0.5,'PROPUESTA',null,null,v_emp,null,null,null,null,v_desde,v_hasta,
    to_jsonb(v_trabs),'Varias fichas coinciden con los identificadores');
   perform platinum_internal.drive_proponer(p_conexion,p_file,e.version,'VINCULO_AMBIGUO','drive_asociaciones',null,null,to_jsonb(v_trabs),
    jsonb_strip_nulls(jsonb_build_object('rfc',v_rfc,'curp',v_curp,'nss',v_nss)),platinum_internal.drive_evidencia(p_conexion,p_file,'{rfc,curp,nss}'),'Varias fichas coinciden');
   v_hecho:='AMBIGUO';
  end if;
  end if;
 end if;

 -- 4) Datos faltantes o discrepantes en la ficha (sólo propuesta; la ficha no se toca).
 if v_trab is not null then
  select w.* into tw from public.trabajadores w where w.id=v_trab;
  for r in select * from (values ('rfc',v_rfc,nullif(regexp_replace(upper(coalesce(tw.rfc,'')),'[[:space:].-]','','g'),'')),
    ('curp',v_curp,nullif(regexp_replace(upper(coalesce(tw.curp,'')),'[[:space:].-]','','g'),'')),
    ('nss',v_nss,case when coalesce(tw.nss,'')<>'' then lpad(regexp_replace(tw.nss,'[[:space:].-]','','g'),11,'0') end)) x(campo,drive,ficha)
   where x.drive is not null and x.drive is distinct from x.ficha loop
   v_dif:=v_dif or r.ficha is not null;
   continue when platinum_internal.drive_ya_propuesto(p_conexion,p_file,case when r.ficha is null then 'DATO_FALTANTE' else 'DISCREPANCIA' end,'trabajadores.'||r.campo,to_jsonb(r.drive),v_trab);
   perform platinum_internal.drive_proponer(p_conexion,p_file,e.version,case when r.ficha is null then 'DATO_FALTANTE' else 'DISCREPANCIA' end,'trabajadores.'||r.campo,
    v_trab,tw.obra_id,to_jsonb(r.ficha),to_jsonb(r.drive),platinum_internal.drive_evidencia(p_conexion,p_file,array[r.campo]),
    case when r.ficha is null then 'La ficha no tiene '||upper(r.campo)||'; el documento sí' else upper(r.campo)||' distinto entre la ficha y el documento' end);
  end loop;
  update platinum_internal.drive_elementos set vinculado_ficha_en=now(),
   identidad_validada_en=case when exists(select 1 from platinum_internal.drive_asociaciones a where a.conexion_id=p_conexion and a.file_id=p_file and a.estado='VIGENTE'
     and a.nivel='TRABAJADOR' and a.trabajador_id=v_trab) and not v_dif and not exists(select 1 from platinum_internal.drive_propuestas q where q.conexion_id=p_conexion and q.file_id=p_file
     and q.estado='PENDIENTE' and q.tipo='DISCREPANCIA' and q.destino like 'trabajadores.%') then now() end
  where conexion_id=p_conexion and file_id=p_file;
  -- Obligación de pago de la semana del centro (contexto; no se modifica la obligación). La semana es la numeración propia del centro.
  if v_semana is not null and v_obra is not null then
   select o.id into v_oblig from public.control_obligaciones_pago o where o.obra_id=v_obra and o.trabajador_id=v_trab and o.semana=v_semana and o.vigente
    order by o.created_at desc limit 1;
   if v_oblig is not null then
    v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,'OBLIGACION','CONTEXTO','OBLIGACION_SEMANA',0.9,'VIGENTE',v_trab,v_obra,v_emp,null,null,null,v_oblig);
    update platinum_internal.drive_elementos set vinculado_obligacion_en=now() where conexion_id=p_conexion and file_id=p_file;
   end if;
  end if;
 end if;

 -- 5) Documentos patronales: registro patronal y periodo; nunca a una persona.
 if v_rp is not null and t.categoria is not null and not v_persona then
  select array_agg(o.id),array_agg(distinct o.empresa_codigo) into v_obras,v_e2 from public.obras o where o.empresa_codigo=any(v_busca) and regexp_replace(upper(coalesce(o.registro_patronal,'')),'[^A-Z0-9]','','g')=v_rp;
  if cardinality(v_obras)>0 then
   v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,'REGISTRO_PATRONAL','CONTEXTO','REGISTRO_PATRONAL',0.95,'VIGENTE',null,null,array_to_string(v_e2,'+'),v_rp,null,null,null,v_desde,v_hasta);
   if v_hecho='SIN_COINCIDENCIA' then v_hecho:='REGISTRO_PATRONAL'; end if;
  -- Uno solo por registro patronal, aunque lo traigan cientos de archivos; el de un contratista identificado no se propone.
  elsif v_tercero is null and not v_ajena and not platinum_internal.drive_ya_propuesto(p_conexion,p_file,'DISCREPANCIA','obras.registro_patronal',to_jsonb(v_rp)) then
   perform platinum_internal.drive_proponer(p_conexion,p_file,e.version,'DISCREPANCIA','obras.registro_patronal',null,null,null,to_jsonb(v_rp),
    platinum_internal.drive_evidencia(p_conexion,p_file,'{registro_patronal}'),'El registro patronal del documento no está en ningún centro de la razón social (¿contratista o registro sin dar de alta?)');
  end if;
 end if;

 -- 5b) Acuse IDSE por lote: el archivo queda en el registro patronal; cada NSS único se vincula a su ficha como contexto.
 if e.categoria='ACUSE_IDSE' then
  for r in select n.nss,array_agg(w.id order by w.id) ids,array_agg(distinct w.obra_id) obras
    from (select distinct lpad(regexp_replace(x.valor#>>'{}','\D','','g'),11,'0') nss from platinum_internal.drive_extracciones x
     where x.conexion_id=p_conexion and x.file_id=p_file and x.vigente and x.campo ~ '^nss\[[0-9]+\]$') n
    join (select t0.id,t0.obra_id,lpad(regexp_replace(t0.nss,'[[:space:].-]','','g'),11,'0') nss from public.trabajadores t0 join public.obras o on o.id=t0.obra_id
     where o.empresa_codigo=any(v_busca) and not coalesce(t0.eliminado,false) and coalesce(t0.nss,'')<>'') w on w.nss=n.nss group by n.nss loop
   if cardinality(r.ids)=1 then
    v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,'TRABAJADOR','CONTEXTO','IDENTIDAD_Y_PERIODO',0.9,'VIGENTE',r.ids[1],r.obras[1],v_emp);
   else
    perform platinum_internal.drive_proponer(p_conexion,p_file,e.version,'VINCULO_AMBIGUO','drive_asociaciones',null,null,to_jsonb(r.ids),to_jsonb(r.nss),
     platinum_internal.drive_evidencia(p_conexion,p_file,array['nss']),'NSS del acuse con varias fichas');
   end if;
  end loop;
 end if;

 -- 5c) Registro de obra SIROC: al centro que lo tiene; si lo comparten varios, a la razón social con la lista de centros.
 if v_patronal and v_tercero is null and not v_ajena then
  for r in select distinct upper(x.r) registro from (select platinum_internal.drive_campo(p_conexion,p_file,'registro_obra') r
    union all select jsonb_array_elements_text(case when jsonb_typeof(y.valor)='array' then y.valor else '[]'::jsonb end) from platinum_internal.drive_extracciones y
     where y.conexion_id=p_conexion and y.file_id=p_file and y.vigente and y.campo='registros_obra') x where upper(x.r) ~ '^C[0-9]{7}$' loop
   select array_agg(o.id order by o.id),array_agg(distinct o.empresa_codigo) into v_o2,v_e2 from public.obras o where o.empresa_codigo=any(v_busca)
    and (upper(regexp_replace(coalesce(o.registro_siroc,''),'[^A-Za-z0-9]','','g'))=r.registro or exists(select 1 from jsonb_array_elements(case when jsonb_typeof(o.sirocs)='array' then o.sirocs else '[]'::jsonb end) k
     where upper(regexp_replace(coalesce(k->>'registro',''),'[^A-Za-z0-9]','','g'))=r.registro));
   if cardinality(v_o2)=1 then
    v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,'OBRA','CONTEXTO','SIROC',0.95,'VIGENTE',null,v_o2[1],null,null,null,null,null,null,null,null,'Registro de obra '||r.registro);
    if v_hecho in ('SIN_COINCIDENCIA','REGISTRO_PATRONAL') then v_hecho:='SIROC'; end if;
   elsif cardinality(v_o2)>1 then
    v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,'RAZON_SOCIAL','CONTEXTO','SIROC',0.9,'VIGENTE',null,null,array_to_string(v_e2,'+'),null,null,null,null,null,null,
     to_jsonb(v_o2),'Registro de obra '||r.registro||' compartido por '||cardinality(v_o2)||' centros');
    if v_hecho in ('SIN_COINCIDENCIA','REGISTRO_PATRONAL') then v_hecho:='SIROC'; end if;
   elsif not platinum_internal.drive_ya_propuesto(p_conexion,p_file,'DISCREPANCIA','obras.registro_siroc',to_jsonb(r.registro)) then
    perform platinum_internal.drive_proponer(p_conexion,p_file,e.version,'DISCREPANCIA','obras.registro_siroc',null,null,null,to_jsonb(r.registro),
     platinum_internal.drive_evidencia(p_conexion,p_file,'{registro_obra,registros_obra}'),'El registro de obra SIROC del documento no está en ningún centro de la razón social');
   end if;
  end loop;
 end if;

 -- 5d) Relación de CFDI (SAT) o recibos en un solo archivo: qué folios fiscales faltan en PLATINUM y cuáles, cancelados, siguen activos.
 if v_patronal and v_tercero is null and not v_ajena then
  select array_agg(distinct upper(u)) into v_txt from platinum_internal.drive_extracciones x,jsonb_array_elements_text(case when jsonb_typeof(x.valor)='array' then x.valor else '[]'::jsonb end) u
   where x.conexion_id=p_conexion and x.file_id=p_file and x.vigente and x.campo='uuids' and upper(u) ~ '^[A-F0-9]{8}(-[A-F0-9]{4}){3}-[A-F0-9]{12}$';
  select array_agg(distinct upper(u)) into v_canc from platinum_internal.drive_extracciones x,jsonb_array_elements_text(case when jsonb_typeof(x.valor)='array' then x.valor else '[]'::jsonb end) u
   where x.conexion_id=p_conexion and x.file_id=p_file and x.vigente and x.campo='uuids_cancelados' and upper(u) ~ '^[A-F0-9]{8}(-[A-F0-9]{4}){3}-[A-F0-9]{12}$';
  if cardinality(v_txt)>0 then
   select count(*),array_agg(u order by u) filter (where not k) into v_n,v_nsss from (select u,exists(select 1 from public.documentos d where d.cfdi_uuid is not null and upper(d.cfdi_uuid)=u and not coalesce(d.anulado,false))
     or exists(select 1 from platinum_internal.cfdi_pdf_verificados v where v.uuid is not null and upper(v.uuid)=u) k from unnest(v_txt) u where not (u=any(coalesce(v_canc,'{}')))) z;
   if cardinality(v_nsss)>0 then
    v_dato:=jsonb_build_object('faltan',cardinality(v_nsss),'uuids',to_jsonb(v_nsss[1:2000]),'periodo_inicio',v_desde,'periodo_fin',v_hasta);
    if not platinum_internal.drive_ya_propuesto(p_conexion,p_file,'ALTA_DOCUMENTO','documentos.cfdi_uuid',v_dato) then
     perform platinum_internal.drive_proponer(p_conexion,p_file,e.version,'ALTA_DOCUMENTO','documentos.cfdi_uuid',null,null,jsonb_build_object('registrados',v_n-cardinality(v_nsss),'de',v_n),v_dato,
      platinum_internal.drive_evidencia(p_conexion,p_file,'{uuids}'),cardinality(v_nsss)||' de '||v_n||' CFDI de esta relación no están en PLATINUM');
    end if;
   end if;
  end if;
  if cardinality(v_canc)>0 then
   select array_agg(upper(d.cfdi_uuid) order by upper(d.cfdi_uuid)) into v_nsss from public.documentos d join public.obras o on o.id=d.obra_id
    where d.cfdi_uuid is not null and upper(d.cfdi_uuid)=any(v_canc) and not coalesce(d.anulado,false) and o.empresa_codigo=any(v_busca);
   if cardinality(v_nsss)>0 then
    v_dato:=jsonb_build_object('cancelados_activos',cardinality(v_nsss),'uuids',to_jsonb(v_nsss[1:2000]));
    if not platinum_internal.drive_ya_propuesto(p_conexion,p_file,'DISCREPANCIA','documentos.anulado',v_dato) then
     perform platinum_internal.drive_proponer(p_conexion,p_file,e.version,'DISCREPANCIA','documentos.anulado',null,null,null,v_dato,
      platinum_internal.drive_evidencia(p_conexion,p_file,'{uuids_cancelados}'),'CFDI cancelados ante el SAT que siguen activos en PLATINUM');
    end if;
   end if;
  end if;
 end if;

 -- 5e) Documento patronal sin otro vínculo, con el RFC de una razón social propia: queda en esa razón social.
 if v_patronal and v_hecho='SIN_COINCIDENCIA' and v_tercero is null and not v_ajena
   and (platinum_internal.drive_empresa_rfc(v_emisor)=v_emp or platinum_internal.drive_empresa_rfc(v_receptor)=v_emp) then
  v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,'RAZON_SOCIAL','CONTEXTO','RFC_EMPRESA',0.95,'VIGENTE',null,null,v_emp,null,null,null,null,v_desde,v_hasta);
  v_hecho:='RAZON_SOCIAL';
 end if;
 if v_hecho='SIN_COINCIDENCIA' and v_tercero is not null then v_hecho:='TERCERO'; end if;

 -- 6) Periodo validado: coincide con el documento de PLATINUM o, sin él, es un rango válido.
 if v_desde is not null and v_hasta is not null and v_desde<=v_hasta and v_hasta-v_desde<=62 then
  if v_doc is null or exists(select 1 from public.documentos d where d.id=v_doc and (d.periodo_inicio is null or (d.periodo_inicio=v_desde and d.periodo_fin=v_hasta))) then
   update platinum_internal.drive_elementos set periodo_validado_en=now() where conexion_id=p_conexion and file_id=p_file;
  else
   perform platinum_internal.drive_proponer(p_conexion,p_file,e.version,'DISCREPANCIA','documentos.periodo',v_trab,v_obra,
    (select jsonb_build_object('inicio',d.periodo_inicio,'fin',d.periodo_fin) from public.documentos d where d.id=v_doc),
    jsonb_build_object('inicio',v_desde,'fin',v_hasta),platinum_internal.drive_evidencia(p_conexion,p_file,'{periodo_inicio,periodo_fin}'),'Periodo distinto al registrado');
  end if;
 end if;

 -- Lo escaneado o ilegible ya aparece por su estado de lectura; sólo lo que sí se leyó y no se reconoció pide revisión.
 if e.categoria='PENDIENTE_CLASIFICACION' and e.lectura='LEIDO' then
  perform platinum_internal.drive_proponer(p_conexion,p_file,e.version,'REVISION_CLASIFICACION','drive_elementos.categoria',null,null,null,e.clasificacion,'{}','Sin señales suficientes en el contenido');
 end if;

 -- Recalculado: los vínculos automáticos de este mismo contenido que ya no se sostienen (cambió la información en PLATINUM,
 -- o ahora son ambiguos) se cierran con su reparación. Las elecciones manuales sólo se cierran cuando cambia el contenido.
 for r in select * from platinum_internal.drive_asociaciones a where a.conexion_id=p_conexion and a.file_id=p_file and a.estado in ('VIGENTE','PROPUESTA')
   and a.criterio<>'MANUAL' and not (a.id=any(v_vistos)) loop
  update platinum_internal.drive_asociaciones set estado='REEMPLAZADA',cerrado_en=now(),motivo_cierre='El emparejamiento ya no sostiene este vínculo' where id=r.id;
  insert into platinum_internal.drive_reparaciones(conexion_id,file_id,asociacion_id,fuente,vinculo_anterior,vinculo_nuevo,motivo,actor,clave)
  values (p_conexion,p_file,r.id,'EMPAREJAMIENTO',jsonb_strip_nulls(to_jsonb(r)-'clave'),null,'Vínculo recalculado: ya no se sostiene',null,'RECALCULO:'||r.id)
  on conflict (clave) do nothing;
 end loop;

 -- Releer la misma versión: las propuestas pendientes que esta lectura ya no produce dejan de estar vigentes.
 update platinum_internal.drive_propuestas set estado='OBSOLETA' where conexion_id=p_conexion and file_id=p_file and estado='PENDIENTE' and vista_en<v_inicio;
 perform platinum_internal.drive_recalcular_contexto(p_conexion,p_file);
 -- PLATINUM puede importar después el documento, el pago, la ficha o el registro: lo que quedó sin resolver (con propuesta pendiente, sin vínculo,
 -- comprobante sin pago aplicado, documento de persona sin ficha o sin documento) se empareja otra vez en 12 horas; todo lo demás, en 7 días.
 update platinum_internal.drive_elementos k set reemparejar_en=now()+case when k.categoria<>'PENDIENTE_CLASIFICACION' and (
   exists(select 1 from platinum_internal.drive_propuestas p where p.conexion_id=p_conexion and p.file_id=p_file and p.estado='PENDIENTE')
   or (v_tercero is null and not exists(select 1 from platinum_internal.drive_asociaciones a where a.conexion_id=p_conexion and a.file_id=p_file and a.estado='VIGENTE'))
   -- Ligado sólo a la razón social por su RFC, con un registro patronal o de obra que todavía no está en ningún centro.
   or (v_patronal and v_tercero is null and ((v_rp is not null and not exists(select 1 from platinum_internal.drive_asociaciones a where a.conexion_id=p_conexion and a.file_id=p_file
      and a.estado='VIGENTE' and a.criterio='REGISTRO_PATRONAL')) or (e.categoria='SIROC_OBRA' and not exists(select 1 from platinum_internal.drive_asociaciones a where a.conexion_id=p_conexion
      and a.file_id=p_file and a.estado='VIGENTE' and a.criterio='SIROC'))))
   or (k.categoria in ('COMPROBANTE_BANCARIO_GLOBAL','COMPROBANTE_BANCARIO_INDIVIDUAL') and k.pago_aplicado_en is null)
   or (v_persona and (k.vinculado_ficha_en is null or not exists(select 1 from platinum_internal.drive_asociaciones a where a.conexion_id=p_conexion and a.file_id=p_file
     and a.estado='VIGENTE' and a.documento_id is not null)))) then interval '12 hours' else interval '7 days' end
  where k.conexion_id=p_conexion and k.file_id=p_file;
 return jsonb_build_object('resultado',v_hecho,'trabajador',v_trab is not null);
end $$;

-- Lecturas que el servidor cortó: vuelven a la cola contando la interrupción.
create or replace function platinum_internal.drive_recuperar_plazos(p_conexion uuid) returns int
language plpgsql security definer set search_path='' as $$
declare v_n int;
begin
 with v as (update platinum_internal.drive_cola q set intentos=q.intentos+1,interrupciones=q.interrupciones+1,estado=case when q.intentos+1>=5 then 'ERROR' else 'PENDIENTE' end,
   proximo_intento=now(),error='La lectura se interrumpió antes de terminar (tiempo o memoria del servidor)',lote=null,tomado_hasta=null,updated_at=now()
  where q.conexion_id=p_conexion and q.estado='TOMADO' and q.tomado_hasta<now() returning q.file_id,q.estado),
 m as (update platinum_internal.drive_elementos k set lectura='ERROR',lectura_motivo='La lectura se interrumpió 5 veces (tiempo o memoria del servidor)',
   intentos=k.intentos+1,updated_at=now() from v where v.estado='ERROR' and k.conexion_id=p_conexion and k.file_id=v.file_id returning 1)
 select count(*) into v_n from v;
 return v_n;
end $$;


-- ───────────────────────── Servicio, panel y lista: cambios puntuales sobre la versión vigente ─────────────────────────
-- Grupo de una propuesta para contar y filtrar en la pantalla.
create or replace function platinum_internal.drive_grupo_propuesta(p_tipo text,p_destino text) returns text language sql immutable set search_path='' as $$
 select case when p_destino='pagos.folio_lote' then case when p_tipo='ALTA_DOCUMENTO' then 'PAGO_SIN_REGISTRAR' else 'PAGO_DISTINTO' end
  when p_destino='documentos.cfdi_uuid' then 'CFDI_FALTANTES' when p_destino='documentos.anulado' then 'CFDI_CANCELADO'
  when p_destino in ('obras.registro_patronal','obras.registro_siroc','drive_conexiones.empresas') then 'REGISTRO_SIN_CENTRO' else p_tipo end $$;

do $cambio$
declare d text; f text; v_n int;
begin
 -- drive_servicio: DEVOLVER (lo que no cupo en la pasada regresa a la cola sin contar intento) y REEMPAREJAR (vínculos al día).
 d:=pg_get_functiondef('public.drive_servicio(text,jsonb)'::regprocedure);
 if position('DEVOLVER' in d)=0 then
  f:=E' elsif p_accion=''DESCARTAR'' then\n';
  v_n:=(length(d)-length(replace(d,f,'')))/length(f);
  if v_n<>1 then raise exception 'drive_servicio no es la versión esperada (DESCARTAR: %)',v_n; end if;
  d:=replace(d,f,E' elsif p_accion=''DEVOLVER'' then\n  -- No cupo en el procesador de esta pasada: vuelve a la cola tal como estaba (sin intento ni espera) y es de lo primero de la siguiente.\n'
   ||E'  update platinum_internal.drive_cola set estado=''PENDIENTE'',lote=null,tomado_hasta=null,updated_at=now()\n'
   ||E'   where conexion_id=c.id and file_id=p_datos->>''file_id'' and version=(p_datos->>''version'')::bigint and lote=nullif(p_datos->>''lote'','''')::uuid and estado=''TOMADO'';\n'
   ||E'  get diagnostics v_n=row_count;\n  return jsonb_build_object(''ok'',v_n=1);\n\n'||f);
  f:=E' elsif p_accion=''TOMAR'' then\n';
  v_n:=(length(d)-length(replace(d,f,'')))/length(f);
  if v_n<>1 then raise exception 'drive_servicio no es la versión esperada (TOMAR: %)',v_n; end if;
  d:=replace(d,f,E' elsif p_accion=''REEMPAREJAR'' then\n'
   ||E'  -- Vínculos al día sin volver a descargar, en dos llamadas: la primera aparta los que tocan (si la segunda agota su tiempo, se reintentan en 12 horas\n'
   ||E'  -- y no detienen a los demás) y la segunda los empareja durante unos 2 segundos; los que no alcanzan quedan para la siguiente pasada.\n'
   ||E'  if p_datos->''archivos'' is null then\n'
   ||E'   with t as (select k.file_id from platinum_internal.drive_elementos k where k.conexion_id=c.id and k.situacion=''VIGENTE'' and k.lectura in (''LEIDO'',''REQUIERE_VLM'')\n'
   ||E'     and k.version_leida=k.version and k.categoria is not null and (k.reemparejar_en is null or k.reemparejar_en<=now()) order by k.reemparejar_en nulls first limit 40),\n'
   ||E'    u as (update platinum_internal.drive_elementos k set reemparejar_en=now()+interval ''12 hours'' from t where k.conexion_id=c.id and k.file_id=t.file_id returning k.file_id)\n'
   ||E'   select coalesce(jsonb_agg(u.file_id),''[]''::jsonb) into v_out from u;\n'
   ||E'   return jsonb_build_object(''ok'',true,''archivos'',v_out);\n  end if;\n'
   ||E'  for v_file in select jsonb_array_elements_text(p_datos->''archivos'') limit 40 loop\n'
   ||E'   if clock_timestamp()-now()>interval ''2 seconds'' then\n'
   ||E'    update platinum_internal.drive_elementos set reemparejar_en=now() where conexion_id=c.id and file_id=v_file and reemparejar_en>now();\n'
   ||E'    continue;\n   end if;\n'
   ||E'   begin\n    perform platinum_internal.drive_emparejar(c.id,v_file); v_m:=v_m+1;\n'
   ||E'   exception when others then\n    perform platinum_internal.drive_auditar(''SERVICIO'',''EMPAREJAMIENTO_FALLIDO'',c.id,v_file,jsonb_build_object(''sqlstate'',sqlstate,''origen'',''CONCILIACION''));\n   end;\n  end loop;\n'
   ||E'  return jsonb_build_object(''ok'',true,''emparejados'',v_m);\n\n'||f);
  f:=E'''intentos'',q.intentos)';
  v_n:=(length(d)-length(replace(d,f,'')))/length(f);
  if v_n<>1 then raise exception 'drive_servicio no es la versión esperada (intentos: %)',v_n; end if;
  d:=replace(d,f,E'''intentos'',q.intentos,''interrumpido'',q.interrupciones>0)');
  execute d;
 end if;

 -- drive_panel: permisos por contexto (una comprobación por combinación, no por archivo: hay carpetas de más de 20,000 archivos),
 -- razones sociales de la carpeta y propuestas pendientes por grupo.
 d:=pg_get_functiondef('public.drive_panel(uuid)'::regprocedure);
 if position('drive_ve_contexto' in d)=0 then
  f:=E'with el as (select e.* from platinum_internal.drive_elementos e where e.conexion_id=c.id and platinum_internal.drive_ve_elemento(e)),';
  v_n:=(length(d)-length(replace(d,f,'')))/length(f);
  if v_n<>1 then raise exception 'drive_panel no es la versión esperada (el: %)',v_n; end if;
  d:=replace(d,f,E'with todo as (select e.file_id,e.nombre,e.mime,e.extension,e.tamano,e.tipo,e.situacion,e.lectura,e.categoria,e.sha256,e.md5,e.leido_en,e.clasificado_en,e.identidad_validada_en,\n'
   ||E'     e.periodo_validado_en,e.vinculado_ficha_en,e.vinculado_obligacion_en,e.pago_aplicado_en,e.cfdi_validado_en,coalesce(e.ctx_obra::text,'''')||''|''||coalesce(e.ctx_empresa,'''')||''|''||coalesce(e.empresa_documento,'''')||''|''\n'
   ||E'     ||case when e.tipo in (''ARCHIVO'',''WORKSPACE'') and (e.categoria is null or e.categoria=''PENDIENTE_CLASIFICACION'' or coalesce(t.nivel_persona or not (t.niveles && ''{CENTRO,OBRA}''::text[]),true)) then ''1'' else '''' end cx\n'
   ||E'     from platinum_internal.drive_elementos e left join platinum_internal.drive_taxonomia t on t.categoria=e.categoria where e.conexion_id=c.id),\n'
   ||E'   permiso as materialized (select k.cx from (select distinct cx from todo) k where platinum_internal.drive_ve_contexto(c,nullif(split_part(k.cx,''|'',1),'''')::uuid,nullif(split_part(k.cx,''|'',2),''''),\n'
   ||E'     nullif(split_part(k.cx,''|'',3),''''),split_part(k.cx,''|'',4)=''1'')),\n'
   ||E'   el as materialized (select x.* from todo x join permiso p on p.cx=x.cx),');
  f:=E'''empresa'',c.empresa_codigo,';
  v_n:=(length(d)-length(replace(d,f,'')))/length(f);
  if v_n<>1 then raise exception 'drive_panel no es la versión esperada (empresa: %)',v_n; end if;
  d:=replace(d,f,f||E'''empresas'',to_jsonb(c.empresa_codigo||c.empresas_adicionales),');
  f:=E'    ''vinculos'',(select coalesce(jsonb_object_agg(relacion,n)';
  v_n:=(length(d)-length(replace(d,f,'')))/length(f);
  if v_n<>1 then raise exception 'drive_panel no es la versión esperada (vinculos: %)',v_n; end if;
  d:=replace(d,f,E'    ''propuestas_por_grupo'',(select coalesce(jsonb_object_agg(g,n),''{}'') from (select platinum_internal.drive_grupo_propuesta(p.tipo,p.destino) g,count(*) n from platinum_internal.drive_propuestas p\n'
   ||E'       join el on el.file_id=p.file_id where p.conexion_id=c.id and p.estado=''PENDIENTE'' group by 1) z),\n'||f);
  -- La cola cuenta sólo archivos que la persona puede ver.
  f:=E'from platinum_internal.drive_cola q where q.conexion_id=c.id\n';
  v_n:=(length(d)-length(replace(d,f,'')))/length(f);
  if v_n<>1 then raise exception 'drive_panel no es la versión esperada (cola: %)',v_n; end if;
  d:=replace(d,f,E'from platinum_internal.drive_cola q join el on el.file_id=q.file_id where q.conexion_id=c.id\n');
  execute d;
 end if;

 -- drive_elementos_listar: filtro por grupo de propuesta pendiente.
 d:=pg_get_functiondef('public.drive_elementos_listar(uuid,jsonb,int,text)'::regprocedure);
 if position('drive_grupo_propuesta' in d)=0 then
  f:=E'   and (v_q is null or e.nombre ilike';
  v_n:=(length(d)-length(replace(d,f,'')))/length(f);
  if v_n<>1 then raise exception 'drive_elementos_listar no es la versión esperada (texto: %)',v_n; end if;
  d:=replace(d,f,E'   and (p_filtros->>''propuesta'' is null or exists(select 1 from platinum_internal.drive_propuestas p where p.conexion_id=e.conexion_id and p.file_id=e.file_id and p.estado=''PENDIENTE''\n'
   ||E'    and platinum_internal.drive_grupo_propuesta(p.tipo,p.destino)=p_filtros->>''propuesta''))\n'||f);
  f:=E'''con_propuestas'',p_filtros->''con_propuestas'')';
  v_n:=(length(d)-length(replace(d,f,'')))/length(f);
  if v_n<>1 then raise exception 'drive_elementos_listar no es la versión esperada (auditoría: %)',v_n; end if;
  d:=replace(d,f,E'''con_propuestas'',p_filtros->''con_propuestas'',''propuesta'',left(p_filtros->>''propuesta'',40))');
  execute d;
 end if;

 -- drive_elemento_detalle: asunto de cada propuesta (el mismo que en el resumen) y centros que comparten un registro de obra.
 d:=pg_get_functiondef('public.drive_elemento_detalle(uuid,text)'::regprocedure);
 if position('drive_grupo_propuesta' in d)=0 then
  f:=E'jsonb_build_object(''id'',p.id,''tipo'',p.tipo,''destino'',p.destino,';
  v_n:=(length(d)-length(replace(d,f,'')))/length(f);
  if v_n<>1 then raise exception 'drive_elemento_detalle no es la versión esperada (propuestas: %)',v_n; end if;
  d:=replace(d,f,f||E'''grupo'',platinum_internal.drive_grupo_propuesta(p.tipo,p.destino),');
  f:=E'where coalesce(public.app_ve_obra(w2.obra_id),false)) end,\n    ''nota''';
  v_n:=(length(d)-length(replace(d,f,'')))/length(f);
  if v_n<>1 then raise exception 'drive_elemento_detalle no es la versión esperada (candidatas: %)',v_n; end if;
  d:=replace(d,f,E'where coalesce(public.app_ve_obra(w2.obra_id),false) and not coalesce(w2.eliminado,false)) end,\n    ''nota''');
  f:=E'    ''nota'',a.nota,';
  v_n:=(length(d)-length(replace(d,f,'')))/length(f);
  if v_n<>1 then raise exception 'drive_elemento_detalle no es la versión esperada (nota: %)',v_n; end if;
  d:=replace(d,f,E'    ''centros'',case when a.criterio=''SIROC'' and a.candidatos is not null then (select coalesce(jsonb_agg(o3.nombre order by o3.nombre),''[]'') from jsonb_array_elements_text(a.candidatos) k3\n'
   ||E'      join public.obras o3 on o3.id::text=k3.value where coalesce(public.app_ve_obra(o3.id),false)) end,\n'||f);
  execute d;
 end if;

 -- drive_operar: no se elige una ficha que ya se eliminó.
 d:=pg_get_functiondef('public.drive_operar(uuid,text,jsonb)'::regprocedure);
 if position('La ficha elegida' in d)=0 then
  f:=E'from public.trabajadores w0 where w0.id=v_trab;\n';
  v_n:=(length(d)-length(replace(d,f,'')))/length(f);
  if v_n<>1 then raise exception 'drive_operar no es la versión esperada (ficha: %)',v_n; end if;
  d:=replace(d,f,E'from public.trabajadores w0 where w0.id=v_trab and not coalesce(w0.eliminado,false);\n  if w.id is null then raise exception ''La ficha elegida ya no existe: se volverá a calcular el vínculo'' using errcode=''22023''; end if;\n');
  execute d;
 end if;
end $cambio$;

revoke all on function platinum_internal.drive_rfc(text),platinum_internal.drive_empresa_rfc(text),
 platinum_internal.drive_ve_contexto(platinum_internal.drive_conexiones,uuid,text,text,boolean),
 platinum_internal.drive_ya_propuesto(uuid,text,text,text,jsonb,uuid),platinum_internal.drive_grupo_propuesta(text,text),
 platinum_internal.drive_propuesta_vale(platinum_internal.drive_propuestas,uuid),platinum_internal.drive_categoria_restringida(text),platinum_internal.drive_elementos_situacion()
 from public,anon,authenticated;
