-- Drive documental de SÓLO LECTURA (17/12/2026).
-- PLATINUM consulta una carpeta de Google Drive sin modificar su origen: aquí sólo viven referencias, metadatos,
-- extracciones con procedencia, clasificaciones, asociaciones, estados de sincronización y auditoría.
-- No hay copia permanente del archivo en Storage. Nada de este esquema cambia sueldos, pagos, cuentas, incidencias,
-- motores, cierres, créditos ni estados legales: los datos faltantes o discrepantes quedan como PROPUESTAS que se
-- resuelven en el flujo autorizado de cada módulo.
-- Seguridad: tablas en platinum_internal con RLS y sin privilegios para anon/authenticated; lectura por RPC con
-- permisos por rol, razón social y centro; la función de servidor usa drive_servicio (sólo service_role).
-- La carpeta raíz y la identidad se configuran como datos (no en este archivo); las credenciales viven sólo en los
-- secretos de la función de servidor.

create schema if not exists platinum_internal;

-- ───────────────────────── Taxonomía (matriz de clasificación) ─────────────────────────
create table if not exists platinum_internal.drive_taxonomia(
 categoria text primary key check (categoria ~ '^[A-Z0-9_]{3,40}$'),
 area text not null check (area in ('NOMINA_CFDI','PAGOS_CONCILIACION','OBLIGACIONES_PATRONALES','MOVIMIENTOS_PERSONAL','EXPEDIENTES_CONTRATOS','OBRA_ADMINISTRACION','PENDIENTES')),
 nombre text not null,
 niveles text[] not null check (niveles <@ array['TRABAJADOR','CENTRO','OBRA','RAZON_SOCIAL','REGISTRO_PATRONAL','OBLIGACION','PERIODO']),
 nivel_persona boolean not null,
 modulo text not null,
 modulo_estado text not null check (modulo_estado in ('EXISTENTE','NUEVO')),
 reglas text not null,
 extraibles text[] not null,
 validaciones text[] not null,
 orden int not null unique
);

insert into platinum_internal.drive_taxonomia(categoria,area,nombre,niveles,nivel_persona,modulo,modulo_estado,reglas,extraibles,validaciones,orden) values
('CFDI_NOMINA_XML','NOMINA_CFDI','CFDI de nómina (XML timbrado)','{TRABAJADOR,PERIODO}',true,'Recibos de nómina: Importar recibos PDF y XML · Archivo de recibos · Conciliador','EXISTENTE',
 'XML cuyo contenido declara http://www.sat.gob.mx/nomina12, Comprobante TipoDeComprobante=N y TimbreFiscalDigital; se rechaza DOCTYPE/ENTITY. Lector: PLATINUM_RESPALDO_RECIBO.extraerXML.',
 '{cfdi_uuid,rfc,curp,nss,rfc_emisor,registro_patronal,neto,percepciones,deducciones,otros_pagos,periodo_inicio,periodo_fin,fecha_pago,tipo_nomina,concepto}',
 '{"UUID y sello SAT del timbre","Percepciones + otros pagos − deducciones = Total","RFC emisor = razón social de la conexión","Persona única por RFC/CURP/NSS","UUID único en PLATINUM (documentos y CFDI verificados)"}',10),
('RECIBO_NOMINA_PDF','NOMINA_CFDI','Recibo de nómina (representación impresa del CFDI)','{TRABAJADOR,PERIODO}',true,'Recibos de nómina: Importar recibos PDF y XML · Verificación de recibos','EXISTENTE',
 'PDF con capa de texto que contiene folio fiscal (UUID) con sello digital del SAT y neto del recibo. Lector: PLATINUM_CAMPOS_RECIBO.leer (regiones con página y coordenadas) sobre PLATINUM_RESPALDO_RECIBO.parsear.',
 '{cfdi_uuid,rfc,curp,nss,rfc_emisor,neto,periodo_inicio,periodo_fin,concepto}',
 '{"UUID con sello SAT en el texto","Neto = XML del mismo UUID","Persona única por RFC/CURP/NSS","No duplicar PDF y XML del mismo UUID"}',20),
('NOMINA_REPORTE','NOMINA_CFDI','Reporte de nómina NOI / lista de raya (varias personas)','{CENTRO,PERIODO}',false,'Conciliador NOI · Periodos NOI · Conciliador General','EXISTENTE',
 'Hoja de cálculo o PDF con encabezados de nómina (código/número de empleado, nombre, percepciones, deducciones, neto) y varias personas.',
 '{periodo_inicio,periodo_fin,personas,total_neto}',
 '{"Periodo = semana o quincena del centro","Total = suma de CFDI del periodo"}',30),
('COMPROBANTE_BANCARIO_INDIVIDUAL','PAGOS_CONCILIACION','Comprobante bancario individual (una transferencia)','{TRABAJADOR,PERIODO}',true,'Importar pagos bancarios · Faltan comprobantes bancarios','EXISTENTE',
 'PDF o imagen de una sola operación: clave de rastreo o referencia, cuenta destino, importe y fecha.',
 '{clave_rastreo,cuenta_ult4,importe,fecha_operacion,beneficiario}',
 '{"Huella = pagos.hash","Cuenta destino = cuenta/CLABE de la ficha","Importe = obligación de la semana"}',40),
('COMPROBANTE_BANCARIO_GLOBAL','PAGOS_CONCILIACION','Comprobante o reporte bancario global (dispersión, layout, estado de cuenta)','{CENTRO,PERIODO}',false,'Importar pagos bancarios · Conciliación semanal','EXISTENTE',
 'Documento bancario con varias operaciones o beneficiarios (dispersión, respuesta del banco, estado de cuenta).',
 '{operaciones,importe_total,fecha_operacion}',
 '{"Huella compartida por varios pagos GLOBAL","No duplicar con los comprobantes individuales de las mismas operaciones"}',50),
('CHEQUE_EVIDENCIA','PAGOS_CONCILIACION','Cheque o póliza de cheque','{TRABAJADOR,OBLIGACION}',true,'Gestión de Cheques','EXISTENTE',
 'Imagen o PDF con número de cheque, beneficiario e importe.',
 '{numero_cheque,importe,beneficiario,fecha_operacion}',
 '{"Número y consecutivo existentes en Gestión de Cheques"}',60),
('SUA_ARCHIVO','OBLIGACIONES_PATRONALES','Archivo o reporte del SUA','{REGISTRO_PATRONAL,PERIODO}',false,'Expediente de cumplimiento (IMSS / INFONAVIT)','EXISTENTE',
 'Extensión .SUA o documento con «Sistema Único de Autodeterminación»/«Resumen de liquidación» y registro patronal.',
 '{registro_patronal,periodo,importe_total,personas}',
 '{"Registro patronal existe en los centros de la razón social","Periodo mensual o bimestral válido","Nunca se asocia a una persona"}',70),
('CEDULA_CUOTAS_IMSS','OBLIGACIONES_PATRONALES','Cédula de determinación de cuotas (EMA/EBA)','{REGISTRO_PATRONAL,PERIODO}',false,'Expediente de cumplimiento (IMSS / INFONAVIT)','EXISTENTE',
 'Documento con «Cédula de determinación de cuotas» o «Emisión mensual/bimestral anticipada» y registro patronal.',
 '{registro_patronal,periodo,importe_total,personas}',
 '{"Registro patronal existe","Periodo válido","Nunca se asocia a una persona"}',80),
('PAGO_CUOTAS','OBLIGACIONES_PATRONALES','Pago de cuotas IMSS/INFONAVIT (SIPARE o línea de captura)','{REGISTRO_PATRONAL,PERIODO,OBLIGACION}',false,'Expediente de cumplimiento (IMSS / INFONAVIT)','EXISTENTE',
 'Documento con «línea de captura» o «SIPARE», importe pagado y registro patronal.',
 '{registro_patronal,periodo,linea_captura,importe_total,fecha_operacion}',
 '{"Registro patronal existe","Importe = cédula/SUA del periodo","Nunca se asocia a una persona"}',90),
('INFONAVIT_AVISO','OBLIGACIONES_PATRONALES','Aviso INFONAVIT (retención, suspensión o modificación)','{TRABAJADOR,REGISTRO_PATRONAL}',true,'Avisos INFONAVIT · por RP','EXISTENTE',
 'Documento con «Aviso para retención de descuentos» o «Aviso de suspensión», NSS, número de crédito y registro patronal.',
 '{nss,numero_credito,registro_patronal,fecha_aviso}',
 '{"NSS existe en el padrón de la razón social","Registro patronal existe","El crédito se actualiza sólo en Avisos INFONAVIT"}',100),
('FONACOT_CEDULA','OBLIGACIONES_PATRONALES','Cédula FONACOT','{RAZON_SOCIAL,PERIODO}',false,'Retenciones e incidencias · Créditos','EXISTENTE',
 'Documento con «FONACOT» y cédula o pago del periodo con créditos por persona.',
 '{periodo,importe_total,personas}',
 '{"Razón social de la conexión","Créditos se actualizan sólo en Retenciones"}',110),
('ACUSE_IDSE','MOVIMIENTOS_PERSONAL','Acuse de movimientos afiliatorios IDSE','{REGISTRO_PATRONAL,TRABAJADOR}',false,'Altas y bajas para IDSE · Importar acuses IMSS · Movimientos afiliatorios','EXISTENTE',
 'Documento con «IDSE»/«movimientos afiliatorios»/«acuse», lote, registro patronal y NSS por movimiento. El archivo se asocia al registro patronal; cada NSS se propone a su ficha.',
 '{registro_patronal,lote,fecha_movimiento,nss}',
 '{"NSS existe en el padrón","Tipo y fecha = historial de movimientos"}',120),
('INCAPACIDAD_ST','MOVIMIENTOS_PERSONAL','Incapacidad, ST-7 o ST-2','{TRABAJADOR,PERIODO}',true,'Incidentes, incapacidades y ST-7','EXISTENTE',
 'Documento con «incapacidad», «ST-7» o «ST-2», NSS y fechas.',
 '{nss,folio,periodo_inicio,periodo_fin}',
 '{"NSS = ficha","Fechas dentro del servicio"}',130),
('CONTRATO_LABORAL','EXPEDIENTES_CONTRATOS','Contrato individual de trabajo','{TRABAJADOR}',true,'Contratos · Expedientes','EXISTENTE',
 'Documento con «contrato individual de trabajo», partes, CURP/RFC y fechas.',
 '{curp,rfc,fecha_inicio}',
 '{"CURP/RFC = ficha"}',140),
('IDENTIFICACION_PERSONAL','EXPEDIENTES_CONTRATOS','Identificación y documentos personales','{TRABAJADOR}',true,'Expedientes y documentos (padrón)','EXISTENTE',
 'INE, CURP, acta de nacimiento, comprobante de domicilio, constancia de situación fiscal o NSS.',
 '{curp,rfc,nss}',
 '{"CURP/RFC/NSS = ficha"}',150),
('FINIQUITO_DOCUMENTO','EXPEDIENTES_CONTRATOS','Finiquito, renuncia o liquidación firmada','{TRABAJADOR,PERIODO}',true,'Finiquitos · Bajas','EXISTENTE',
 'Documento con «finiquito», «renuncia» o «liquidación» y datos de la persona.',
 '{curp,rfc,importe_total,fecha_baja}',
 '{"Persona y fecha de baja = ficha","El importe se aplica sólo en Finiquitos"}',160),
('ACTA_ADMINISTRATIVA','EXPEDIENTES_CONTRATOS','Acta administrativa o NOM-035','{TRABAJADOR}',true,'Actas · Acta por faltas · NOM-035','EXISTENTE',
 'Documento con «acta administrativa» o cuestionarios NOM-035.',
 '{fecha}',
 '{"Persona = ficha"}',170),
('CONTRATO_OBRA_REPSE','OBRA_ADMINISTRACION','Contrato de obra, REPSE, SIROC o documentos de contratistas','{OBRA,RAZON_SOCIAL}',false,'Contratistas / REPSE · Expediente de cumplimiento','EXISTENTE',
 'Documento con «REPSE», «SIROC», «contrato de obra» o datos de contratista.',
 '{registro_patronal,folio,fecha}',
 '{"Centro y razón social de la conexión"}',180),
('FACTURA_CFDI','OBRA_ADMINISTRACION','CFDI de ingreso, egreso o pago (factura)','{RAZON_SOCIAL,PERIODO}',false,'Fiscal y costos','EXISTENTE',
 'XML CFDI con TipoDeComprobante I, E o P.',
 '{cfdi_uuid,rfc_emisor,importe_total,fecha}',
 '{"RFC emisor o receptor = razón social"}',190),
('ADMIN_OBRA_OTRO','OBRA_ADMINISTRACION','Documentos técnicos y administrativos de obra','{OBRA}',false,'Documentos de Drive (consulta)','NUEVO',
 'Planos, presupuestos, bitácoras, oficios y documentos de obra sin datos de nómina.',
 '{}','{"Centro de la conexión"}',200),
('PENDIENTE_CLASIFICACION','PENDIENTES','Pendiente de clasificación','{}',false,'Documentos de Drive · Pendientes','NUEVO',
 'Sin señales suficientes en el contenido; el nombre o la ruta solos nunca bastan para clasificar.',
 '{}','{"Revisión de una persona autorizada"}',900)
on conflict (categoria) do update set area=excluded.area,nombre=excluded.nombre,niveles=excluded.niveles,nivel_persona=excluded.nivel_persona,
 modulo=excluded.modulo,modulo_estado=excluded.modulo_estado,reglas=excluded.reglas,extraibles=excluded.extraibles,validaciones=excluded.validaciones,orden=excluded.orden;

-- ───────────────────────── Conexiones ─────────────────────────
create table if not exists platinum_internal.drive_conexiones(
 id uuid primary key default gen_random_uuid(),
 nombre text not null,
 carpeta_raiz text not null unique check (carpeta_raiz ~ '^[A-Za-z0-9_-]{10,128}$'),
 empresa_codigo text not null,
 obra_id uuid references public.obras(id),
 -- Único alcance admitido. drive.readonly no permite crear, editar, mover, borrar ni compartir.
 alcance text not null default 'https://www.googleapis.com/auth/drive.readonly' check (alcance='https://www.googleapis.com/auth/drive.readonly'),
 identidad text check (identidad is null or identidad ~ '^[^@\s]+@[^@\s]+$'),
 unidad_tipo text check (unidad_tipo in ('MI_UNIDAD','UNIDAD_COMPARTIDA')),
 unidad_id text check (unidad_id is null or unidad_id ~ '^[A-Za-z0-9_-]{5,128}$'),
 estado text not null default 'SIN_AUTORIZACION' check (estado in ('SIN_AUTORIZACION','SIN_ACCESO','LISTA','INVENTARIANDO','SINCRONIZADA','ERROR')),
 pausada boolean not null default false,
 cursor_cambios text,
 inventario jsonb not null default '{"pendientes":[]}'::jsonb,
 canal jsonb,
 latencia_objetivo_seg int not null default 900 check (latencia_objetivo_seg between 60 and 86400),
 tick_secreto text not null default replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''),
 ultima_verificacion timestamptz, ultimo_cambio timestamptz, ultima_conciliacion timestamptz, ultimo_inventario timestamptz,
 ultimo_error text check (ultimo_error is null or length(ultimo_error)<=300),
 bloqueo_hasta timestamptz, bloqueo_id uuid,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

-- ───────────────────────── Inventario (referencias y metadatos) ─────────────────────────
create table if not exists platinum_internal.drive_elementos(
 conexion_id uuid not null references platinum_internal.drive_conexiones(id),
 file_id text not null check (file_id ~ '^[A-Za-z0-9_-]{10,200}$'),
 unidad_id text,
 padres text[] not null default '{}',
 padre_arbol text not null,
 ruta text not null,
 profundidad int not null check (profundidad between 1 and 60),
 nombre text not null,
 mime text not null,
 extension text,
 tamano bigint,
 version bigint not null default 0,
 md5 text, sha256 text,
 modificado timestamptz, creado timestamptz,
 enlace text check (enlace is null or enlace ~ '^https://(drive|docs)\.google\.com/'),
 tipo text not null check (tipo in ('CARPETA','ARCHIVO','ACCESO_DIRECTO','WORKSPACE')),
 acceso_directo_destino text, acceso_directo_mime text, acceso_directo_en_arbol boolean,
 exportar_como text,
 situacion text not null default 'VIGENTE' check (situacion in ('VIGENTE','FUERA_DE_ARBOL','EN_PAPELERA','SIN_ACCESO')),
 situacion_desde timestamptz not null default now(),
 lectura text not null default 'PENDIENTE' check (lectura in ('PENDIENTE','EN_COLA','LEIDO','NO_REQUIERE','NO_LEIBLE','REQUIERE_VLM','ERROR','FUERA_DE_ALCANCE')),
 lectura_motivo text check (lectura_motivo is null or length(lectura_motivo)<=300),
 version_leida bigint, sha256_leido text,
 categoria text references platinum_internal.drive_taxonomia(categoria),
 clasificacion jsonb,
 encontrado_en timestamptz not null default now(),
 leido_en timestamptz, clasificado_en timestamptz, identidad_validada_en timestamptz, periodo_validado_en timestamptz,
 vinculado_ficha_en timestamptz, vinculado_obligacion_en timestamptz, pago_aplicado_en timestamptz, cfdi_validado_en timestamptz,
 visto_en timestamptz not null default now(),
 intentos int not null default 0,
 ctx_obra uuid, ctx_empresa text, ctx_registro_patronal text,
 updated_at timestamptz not null default now(),
 primary key(conexion_id,file_id)
);
create index if not exists drive_elementos_ruta on platinum_internal.drive_elementos(conexion_id,ruta,file_id);
create index if not exists drive_elementos_padre on platinum_internal.drive_elementos(conexion_id,padre_arbol);
create index if not exists drive_elementos_sha on platinum_internal.drive_elementos(sha256) where sha256 is not null;
create index if not exists drive_elementos_md5 on platinum_internal.drive_elementos(conexion_id,md5) where md5 is not null;
create index if not exists drive_elementos_lectura on platinum_internal.drive_elementos(conexion_id,lectura,situacion);
create index if not exists drive_elementos_categoria on platinum_internal.drive_elementos(conexion_id,categoria);
create index if not exists drive_elementos_atajo on platinum_internal.drive_elementos(conexion_id,acceso_directo_destino) where tipo='ACCESO_DIRECTO';

-- ───────────────────────── Cola acotada e idempotente ─────────────────────────
create table if not exists platinum_internal.drive_cola(
 id bigint generated always as identity primary key,
 conexion_id uuid not null, file_id text not null, version bigint not null,
 motivo text not null check (motivo in ('INVENTARIO','CAMBIO','CONCILIACION','REINTENTO_MANUAL')),
 estado text not null default 'PENDIENTE' check (estado in ('PENDIENTE','TOMADO','HECHO','ERROR','DESCARTADO')),
 intentos int not null default 0,
 proximo_intento timestamptz not null default now(),
 tomado_hasta timestamptz, lote uuid,
 error text check (error is null or length(error)<=300),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(conexion_id,file_id,version),
 foreign key(conexion_id,file_id) references platinum_internal.drive_elementos(conexion_id,file_id)
);
create index if not exists drive_cola_activa on platinum_internal.drive_cola(conexion_id,estado,proximo_intento) where estado in ('PENDIENTE','TOMADO');

-- ───────────────────────── Extracciones con procedencia ─────────────────────────
create table if not exists platinum_internal.drive_extracciones(
 id bigint generated always as identity primary key,
 conexion_id uuid not null, file_id text not null,
 version bigint not null, sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
 campo text not null check (campo ~ '^[a-z][a-z0-9_]{1,39}(\[[0-9]{1,4}\])?$'),
 valor jsonb not null,
 pagina int, seccion text check (seccion is null or length(seccion)<=120),
 fragmento text check (fragmento is null or length(fragmento)<=400),
 coordenadas jsonb,
 metodo text not null check (metodo in ('XML_CFDI','PDF_TEXTO','HOJA','TEXTO_EXPORTADO','METADATOS','VLM','RAG','GEMINI')),
 lector text not null check (length(lector)<=80),
 confianza numeric(4,3) not null check (confianza between 0 and 1),
 validacion text not null default 'SIN_VALIDAR' check (validacion in ('VALIDADO','DISCREPANCIA','SIN_VALIDAR','NO_APLICA')),
 validacion_detalle text check (validacion_detalle is null or length(validacion_detalle)<=300),
 vigente boolean not null default true,
 created_at timestamptz not null default now(),
 unique(conexion_id,file_id,version,campo,metodo),
 foreign key(conexion_id,file_id) references platinum_internal.drive_elementos(conexion_id,file_id)
);
create index if not exists drive_extracciones_vigentes on platinum_internal.drive_extracciones(conexion_id,file_id) where vigente;

-- ───────────────────────── Asociaciones ─────────────────────────
create table if not exists platinum_internal.drive_asociaciones(
 id uuid primary key default gen_random_uuid(),
 conexion_id uuid not null, file_id text not null, sha256 text,
 nivel text not null check (nivel in ('TRABAJADOR','CENTRO','OBRA','RAZON_SOCIAL','REGISTRO_PATRONAL','OBLIGACION','PERIODO')),
 trabajador_id uuid, obra_id uuid, empresa_codigo text, registro_patronal text, obligacion_id uuid, documento_id uuid, pago_ids uuid[],
 periodo_desde date, periodo_hasta date,
 relacion text not null check (relacion in ('MISMO_ARCHIVO','MISMO_CFDI','COMPROBANTE_GLOBAL','COMPROBANTE_INDIVIDUAL','IDENTIDAD','CONTEXTO')),
 criterio text not null check (criterio in ('DRIVE_ID','SHA256','UUID','IDENTIDAD_Y_PERIODO','REGISTRO_PATRONAL','OBLIGACION_SEMANA','MANUAL')),
 confianza numeric(4,3) not null check (confianza between 0 and 1),
 estado text not null default 'VIGENTE' check (estado in ('VIGENTE','PROPUESTA','REEMPLAZADA','DESCARTADA')),
 candidatos jsonb,
 nota text check (nota is null or length(nota)<=300),
 creado_por uuid, created_at timestamptz not null default now(), cerrado_en timestamptz, motivo_cierre text,
 clave text not null,
 foreign key(conexion_id,file_id) references platinum_internal.drive_elementos(conexion_id,file_id),
 check ((nivel<>'TRABAJADOR' or trabajador_id is not null or estado<>'VIGENTE') and (nivel<>'REGISTRO_PATRONAL' or registro_patronal is not null))
);
create unique index if not exists drive_asociaciones_clave on platinum_internal.drive_asociaciones(clave) where estado in ('VIGENTE','PROPUESTA');
create index if not exists drive_asociaciones_archivo on platinum_internal.drive_asociaciones(conexion_id,file_id);
create index if not exists drive_asociaciones_trabajador on platinum_internal.drive_asociaciones(trabajador_id) where trabajador_id is not null;
create index if not exists drive_asociaciones_documento on platinum_internal.drive_asociaciones(documento_id) where documento_id is not null;

-- ───────────────────────── Propuestas (nunca se aplican solas) ─────────────────────────
create table if not exists platinum_internal.drive_propuestas(
 id uuid primary key default gen_random_uuid(),
 conexion_id uuid not null, file_id text not null, version bigint not null,
 tipo text not null check (tipo in ('DATO_FALTANTE','DISCREPANCIA','ALTA_DOCUMENTO','VINCULO_AMBIGUO','REVISION_CLASIFICACION')),
 destino text not null check (length(destino)<=80),
 trabajador_id uuid, obra_id uuid,
 valor_platinum jsonb, valor_drive jsonb,
 evidencia bigint[] not null default '{}',
 detalle text check (detalle is null or length(detalle)<=300),
 estado text not null default 'PENDIENTE' check (estado in ('PENDIENTE','REVISADA','DESCARTADA','OBSOLETA')),
 revisada_por uuid, revisada_en timestamptz, nota text check (nota is null or length(nota)<=300),
 created_at timestamptz not null default now(),
 -- Última lectura que volvió a sostener la propuesta (al releer, las que ya no se producen pasan a OBSOLETA).
 vista_en timestamptz not null default clock_timestamp(),
 clave text not null unique,
 foreign key(conexion_id,file_id) references platinum_internal.drive_elementos(conexion_id,file_id)
);
create index if not exists drive_propuestas_pendientes on platinum_internal.drive_propuestas(conexion_id,estado);

-- ───────────────────────── Historial de reparaciones de vínculos ─────────────────────────
create table if not exists platinum_internal.drive_reparaciones(
 id bigint generated always as identity primary key,
 conexion_id uuid not null, file_id text not null, asociacion_id uuid,
 fuente text not null check (fuente in ('DRIVE','EMPAREJAMIENTO','USUARIO')),
 vinculo_anterior jsonb, vinculo_nuevo jsonb,
 motivo text not null check (length(motivo)<=300),
 actor uuid,
 created_at timestamptz not null default now(),
 clave text not null unique
);
create index if not exists drive_reparaciones_archivo on platinum_internal.drive_reparaciones(conexion_id,file_id);

-- ───────────────────────── Auditoría (sólo inserción) y registro de llamadas ─────────────────────────
create table if not exists platinum_internal.drive_auditoria(
 id bigint generated always as identity primary key,
 actor uuid,
 actor_tipo text not null check (actor_tipo in ('USUARIO','SERVICIO','CRON','WEBHOOK')),
 accion text not null check (accion ~ '^[A-Z_]{3,40}$'),
 conexion_id uuid, file_id text,
 detalle jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create index if not exists drive_auditoria_fecha on platinum_internal.drive_auditoria(created_at desc);
create index if not exists drive_auditoria_archivo on platinum_internal.drive_auditoria(conexion_id,file_id,created_at desc);

-- Cada llamada del conector a Google, y cada intento que la lista cerrada bloqueó antes de la red (bloqueada=true).
-- La tabla acepta cualquier método para que el contador «operaciones de escritura en Drive» mida lo que de verdad ocurrió:
-- sólo changes.watch y channels.stop (canal de avisos, no tocan archivos) y oauth.token (token de lectura) usan POST.
create table if not exists platinum_internal.drive_llamadas(
 id bigint generated always as identity primary key,
 conexion_id uuid,
 corrida text check (corrida is null or length(corrida)<=60),
 operacion text not null check (operacion ~ '^[A-Za-z._]{3,40}$'),
 metodo text not null check (metodo in ('GET','POST','PUT','PATCH','DELETE','OTRO')),
 estado_http int,
 ms int,
 bloqueada boolean not null default false,
 motivo text check (motivo is null or motivo ~ '^[A-Z_]{3,40}$'),
 created_at timestamptz not null default now()
);
create index if not exists drive_llamadas_fecha on platinum_internal.drive_llamadas(created_at desc);

create or replace function platinum_internal.drive_auditoria_inmutable() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'La auditoría de Drive sólo admite inserciones' using errcode='42501'; end $$;
drop trigger if exists drive_auditoria_inmutable on platinum_internal.drive_auditoria;
create trigger drive_auditoria_inmutable before update or delete on platinum_internal.drive_auditoria
 for each row execute function platinum_internal.drive_auditoria_inmutable();
drop trigger if exists drive_reparaciones_inmutable on platinum_internal.drive_reparaciones;
create trigger drive_reparaciones_inmutable before update or delete on platinum_internal.drive_reparaciones
 for each row execute function platinum_internal.drive_auditoria_inmutable();

create index if not exists drive_cfdi_pdf_uuid on platinum_internal.cfdi_pdf_verificados(upper(uuid)) where uuid is not null;
create index if not exists drive_cfdi_pdf_hash on platinum_internal.cfdi_pdf_verificados(hash) where hash is not null;

-- ───────────────────────── Permisos ─────────────────────────
-- Visibilidad: VIP todo; contexto de centro → app_ve_obra; contexto de razón social o registro patronal (sin centro)
-- → sólo quien tiene la razón social completa (sin restricción de centros), como infonavit_puede_ver_registro.
create or replace function platinum_internal.drive_ve(p_obra uuid, p_empresa text) returns boolean
language sql stable security definer set search_path='' as $$
 select case
  when (select auth.uid()) is null then false
  -- Como app_ve_obra: «sólo contratos» no ve documentos aunque tenga acceso completo.
  when not coalesce(public.app_registrado(),false) then false
  when coalesce(public.app_es_vip(),false) then true
  when p_obra is not null then coalesce(public.app_ve_obra(p_obra),false)
  else exists(select 1 from public.app_usuarios u where u.user_id=(select auth.uid()) and u.activo
   and not coalesce(u.solo_contratos,false) and cardinality(u.obras_permitidas)=0 and upper(coalesce(p_empresa,''))=any(u.empresas_permitidas))
 end
$$;

create or replace function platinum_internal.drive_ve_elemento(e platinum_internal.drive_elementos) returns boolean
language sql stable security definer set search_path='' as $$
 select platinum_internal.drive_ve(
  case when e.ctx_obra is not null then e.ctx_obra
   when e.ctx_empresa is not null then null
   -- Sin vínculo vigente, un documento de persona (o aún sin leer o sin clasificar) puede ser de cualquier centro de la razón
   -- social: sólo lo ve quien tiene la razón social completa. Carpetas, atajos y documentos de obra quedan en el centro de la conexión.
   when e.tipo in ('ARCHIVO','WORKSPACE') and (e.categoria is null or e.categoria='PENDIENTE_CLASIFICACION'
    or coalesce((select t.nivel_persona from platinum_internal.drive_taxonomia t where t.categoria=e.categoria),true)) then null
   else c.obra_id end,
  coalesce(e.ctx_empresa,c.empresa_codigo))
 from platinum_internal.drive_conexiones c where c.id=e.conexion_id
$$;

create or replace function platinum_internal.drive_ve_conexion(c platinum_internal.drive_conexiones) returns boolean
language sql stable security definer set search_path='' as $$ select platinum_internal.drive_ve(c.obra_id,c.empresa_codigo) $$;

alter table platinum_internal.drive_taxonomia enable row level security;
alter table platinum_internal.drive_conexiones enable row level security;
alter table platinum_internal.drive_elementos enable row level security;
alter table platinum_internal.drive_cola enable row level security;
alter table platinum_internal.drive_extracciones enable row level security;
alter table platinum_internal.drive_asociaciones enable row level security;
alter table platinum_internal.drive_propuestas enable row level security;
alter table platinum_internal.drive_reparaciones enable row level security;
alter table platinum_internal.drive_auditoria enable row level security;
alter table platinum_internal.drive_llamadas enable row level security;

drop policy if exists drive_taxonomia_lectura on platinum_internal.drive_taxonomia;
create policy drive_taxonomia_lectura on platinum_internal.drive_taxonomia for select to authenticated using (coalesce(public.app_registrado(),false));
drop policy if exists drive_conexiones_lectura on platinum_internal.drive_conexiones;
create policy drive_conexiones_lectura on platinum_internal.drive_conexiones for select to authenticated using (platinum_internal.drive_ve(obra_id,empresa_codigo));
drop policy if exists drive_elementos_lectura on platinum_internal.drive_elementos;
create policy drive_elementos_lectura on platinum_internal.drive_elementos for select to authenticated using (platinum_internal.drive_ve_elemento(drive_elementos));
drop policy if exists drive_extracciones_lectura on platinum_internal.drive_extracciones;
create policy drive_extracciones_lectura on platinum_internal.drive_extracciones for select to authenticated using (exists(
 select 1 from platinum_internal.drive_elementos e where e.conexion_id=drive_extracciones.conexion_id and e.file_id=drive_extracciones.file_id and platinum_internal.drive_ve_elemento(e)));
drop policy if exists drive_asociaciones_lectura on platinum_internal.drive_asociaciones;
create policy drive_asociaciones_lectura on platinum_internal.drive_asociaciones for select to authenticated using (exists(
 select 1 from platinum_internal.drive_elementos e where e.conexion_id=drive_asociaciones.conexion_id and e.file_id=drive_asociaciones.file_id and platinum_internal.drive_ve_elemento(e))
 and (drive_asociaciones.obra_id is null or coalesce(public.app_ve_obra(drive_asociaciones.obra_id),false) or coalesce(public.app_es_vip(),false)));
drop policy if exists drive_propuestas_lectura on platinum_internal.drive_propuestas;
create policy drive_propuestas_lectura on platinum_internal.drive_propuestas for select to authenticated using (exists(
 select 1 from platinum_internal.drive_elementos e where e.conexion_id=drive_propuestas.conexion_id and e.file_id=drive_propuestas.file_id and platinum_internal.drive_ve_elemento(e)));
drop policy if exists drive_reparaciones_lectura on platinum_internal.drive_reparaciones;
create policy drive_reparaciones_lectura on platinum_internal.drive_reparaciones for select to authenticated using (exists(
 select 1 from platinum_internal.drive_elementos e where e.conexion_id=drive_reparaciones.conexion_id and e.file_id=drive_reparaciones.file_id and platinum_internal.drive_ve_elemento(e)));
drop policy if exists drive_auditoria_lectura on platinum_internal.drive_auditoria;
create policy drive_auditoria_lectura on platinum_internal.drive_auditoria for select to authenticated using (coalesce(public.app_es_vip(),false));
-- drive_cola y drive_llamadas: sin políticas (sólo servidor).

revoke all on platinum_internal.drive_taxonomia,platinum_internal.drive_conexiones,platinum_internal.drive_elementos,platinum_internal.drive_cola,
 platinum_internal.drive_extracciones,platinum_internal.drive_asociaciones,platinum_internal.drive_propuestas,platinum_internal.drive_reparaciones,
 platinum_internal.drive_auditoria,platinum_internal.drive_llamadas from public,anon,authenticated;

-- ───────────────────────── Utilidades ─────────────────────────
create or replace function platinum_internal.drive_texto(p text,n int default 300) returns text language sql immutable set search_path='' as $$
 select nullif(left(regexp_replace(coalesce(p,''),'[\r\n\t]+',' ','g'),n),'') $$;

create or replace function platinum_internal.drive_auditar(p_tipo text,p_accion text,p_conexion uuid,p_file text,p_detalle jsonb default '{}'::jsonb)
returns void language sql security definer set search_path='' as $$
 insert into platinum_internal.drive_auditoria(actor,actor_tipo,accion,conexion_id,file_id,detalle)
 values ((select auth.uid()),p_tipo,p_accion,p_conexion,p_file,coalesce(p_detalle,'{}'::jsonb)) $$;

-- Valor vigente y validable de un campo extraído (el de mayor confianza).
create or replace function platinum_internal.drive_campo(p_conexion uuid,p_file text,p_campo text) returns text
language sql stable security definer set search_path='' as $$
 select x.valor#>>'{}' from platinum_internal.drive_extracciones x
  where x.conexion_id=p_conexion and x.file_id=p_file and x.campo=p_campo and x.vigente and x.validacion<>'DISCREPANCIA'
  order by x.confianza desc,x.id limit 1 $$;

create or replace function platinum_internal.drive_evidencia(p_conexion uuid,p_file text,p_campos text[]) returns bigint[]
language sql stable security definer set search_path='' as $$
 select coalesce(array_agg(x.id order by x.id),'{}') from platinum_internal.drive_extracciones x
  where x.conexion_id=p_conexion and x.file_id=p_file and x.vigente and split_part(x.campo,'[',1)=any(p_campos) $$;

-- Cola acotada: como máximo 2000 elementos activos por conexión; los excedentes se toman en la conciliación.
-- Una fila de la misma versión que quedó DESCARTADA (salió del árbol) o HECHA se reabre: un archivo restaurado o
-- reencolado nunca queda «En cola» sin una fila activa. Los ERROR sólo se reabren con «Reintentar».
create or replace function platinum_internal.drive_encolar(p_conexion uuid,p_file text,p_version bigint,p_motivo text) returns boolean
language plpgsql security definer set search_path='' as $$
declare n int;
begin
 select count(*) into n from platinum_internal.drive_cola where conexion_id=p_conexion and estado in ('PENDIENTE','TOMADO');
 if n>=2000 then return false; end if;
 insert into platinum_internal.drive_cola(conexion_id,file_id,version,motivo) values (p_conexion,p_file,p_version,p_motivo)
  on conflict (conexion_id,file_id,version) do update set estado='PENDIENTE',intentos=0,proximo_intento=now(),error=null,lote=null,tomado_hasta=null,
   motivo=excluded.motivo,updated_at=now()
  where platinum_internal.drive_cola.estado in ('DESCARTADO','HECHO');
 if exists(select 1 from platinum_internal.drive_cola q where q.conexion_id=p_conexion and q.file_id=p_file and q.version=p_version and q.estado in ('PENDIENTE','TOMADO')) then
  update platinum_internal.drive_elementos set lectura='EN_COLA',updated_at=now()
   where conexion_id=p_conexion and file_id=p_file and lectura in ('PENDIENTE','LEIDO','ERROR');
 end if;
 return true;
end $$;

-- Frontera del inventario sin carpetas que ya no están vigentes en el árbol (movidas fuera, en papelera o revocadas).
create or replace function platinum_internal.drive_podar_frontera(p_conexion uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare c platinum_internal.drive_conexiones; v jsonb;
begin
 select * into c from platinum_internal.drive_conexiones where id=p_conexion;
 select coalesce(jsonb_agg(x.v order by x.o),'[]'::jsonb) into v from jsonb_array_elements(coalesce(c.inventario->'pendientes','[]'::jsonb)) with ordinality x(v,o)
  where x.v->>'carpeta'=c.carpeta_raiz or exists(select 1 from platinum_internal.drive_elementos f where f.conexion_id=p_conexion
   and f.file_id=x.v->>'carpeta' and f.tipo='CARPETA' and f.situacion='VIGENTE');
 if v is distinct from coalesce(c.inventario->'pendientes','[]'::jsonb) then
  update platinum_internal.drive_conexiones set inventario=jsonb_set(coalesce(inventario,'{}'::jsonb),'{pendientes}',v),updated_at=now() where id=p_conexion;
 end if;
 return v;
end $$;

-- Marca un subárbol (descendientes por padre_arbol) con la misma situación que su carpeta.
create or replace function platinum_internal.drive_marcar_subarbol(p_conexion uuid,p_carpeta text,p_situacion text) returns int
language plpgsql security definer set search_path='' as $$
declare n int;
begin
 with recursive sub as (
  select e.file_id from platinum_internal.drive_elementos e where e.conexion_id=p_conexion and e.padre_arbol=p_carpeta
  union select e.file_id from platinum_internal.drive_elementos e join sub s on e.padre_arbol=s.file_id where e.conexion_id=p_conexion)
 update platinum_internal.drive_elementos e set situacion=p_situacion,situacion_desde=now(),updated_at=now()
  from sub where e.conexion_id=p_conexion and e.file_id=sub.file_id and e.situacion='VIGENTE';
 get diagnostics n=row_count;
 update platinum_internal.drive_cola q set estado='DESCARTADO',error='Fuera del árbol autorizado',lote=null,tomado_hasta=null,updated_at=now()
  from platinum_internal.drive_elementos e where q.conexion_id=p_conexion and e.conexion_id=q.conexion_id and e.file_id=q.file_id
   and e.situacion<>'VIGENTE' and q.estado in ('PENDIENTE','TOMADO');
 -- Sin fila activa ya no está «En cola»: queda pendiente y se vuelve a encolar si regresa al árbol.
 update platinum_internal.drive_elementos e set lectura='PENDIENTE',updated_at=now()
  where e.conexion_id=p_conexion and e.situacion<>'VIGENTE' and e.lectura='EN_COLA';
 return n;
end $$;

-- ───────────────────────── Accesos directos: alcance según el inventario (sin consultar el destino en Drive) ─────────────────────────
create or replace function platinum_internal.drive_atajos_refrescar(p_conexion uuid,p_destino text default null) returns integer
language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 with x as (select s.file_id,(s.acceso_directo_destino is not null and s.acceso_directo_destino<>s.file_id and (s.acceso_directo_destino=k.carpeta_raiz
   or exists(select 1 from platinum_internal.drive_elementos t where t.conexion_id=s.conexion_id and t.file_id=s.acceso_directo_destino
    and t.situacion='VIGENTE' and t.tipo<>'ACCESO_DIRECTO'))) as en
  from platinum_internal.drive_elementos s join platinum_internal.drive_conexiones k on k.id=s.conexion_id
  where s.conexion_id=p_conexion and s.tipo='ACCESO_DIRECTO' and (p_destino is null or s.acceso_directo_destino=p_destino))
 update platinum_internal.drive_elementos s set acceso_directo_en_arbol=x.en,
   lectura=case when x.en then 'NO_REQUIERE' else 'FUERA_DE_ALCANCE' end,
   lectura_motivo=case when x.en then 'Acceso directo a un elemento que ya está en el inventario'
    else 'Acceso directo cuyo destino no está en el inventario de la carpeta autorizada: no se sigue ni se lee' end,updated_at=now()
 from x where s.conexion_id=p_conexion and s.file_id=x.file_id and s.acceso_directo_en_arbol is distinct from x.en;
 get diagnostics n=row_count; return n;
end $$;

-- ───────────────────────── Guardar un elemento (con lista permitida por árbol) ─────────────────────────
-- p jsonb: file_id, padre_arbol, ruta, profundidad, nombre, mime, extension, tamano, version, md5, sha256, modificado,
-- creado, enlace, unidad_id, padres[], tipo, acceso_directo_destino, acceso_directo_mime, exportar_como
-- (acceso_directo_en_arbol lo decide PLATINUM con su inventario: el destino de un acceso directo nunca se consulta en Drive).
create or replace function platinum_internal.drive_guardar_elemento(c platinum_internal.drive_conexiones,p jsonb,p_motivo text) returns text
language plpgsql security definer set search_path='' as $$
declare
 v_file text:=p->>'file_id'; v_padre text:=p->>'padre_arbol'; v_tipo text:=p->>'tipo'; v_version bigint:=coalesce((p->>'version')::bigint,0);
 v_tamano bigint:=(p->>'tamano')::bigint; v_lectura text; v_motivo text; a platinum_internal.drive_elementos; v_res text; v_igual boolean:=false;
 v_ya_leido boolean:=false; v_destino text:=nullif(p->>'acceso_directo_destino',''); v_en boolean:=null;
 -- Sólo enlaces de visualización de Drive/Docs; otros (p. ej. Apps Script en script.google.com) se guardan sin enlace.
 v_enlace text:=case when p->>'enlace' ~ '^https://(drive|docs)\.google\.com/' then p->>'enlace' end;
begin
 if v_file is null or v_file !~ '^[A-Za-z0-9_-]{10,200}$' or v_file=c.carpeta_raiz then return 'RECHAZADO'; end if;
 -- Segunda línea de la lista permitida: el padre debe ser la raíz o una carpeta vigente del árbol.
 if v_padre is distinct from c.carpeta_raiz and not exists(select 1 from platinum_internal.drive_elementos f
   where f.conexion_id=c.id and f.file_id=v_padre and f.tipo='CARPETA' and f.situacion='VIGENTE') then return 'RECHAZADO'; end if;
 if v_tipo not in ('CARPETA','ARCHIVO','ACCESO_DIRECTO','WORKSPACE') then return 'RECHAZADO'; end if;
 if v_tipo='ACCESO_DIRECTO' then
  v_en:=v_destino is not null and v_destino<>v_file and (v_destino=c.carpeta_raiz or exists(select 1 from platinum_internal.drive_elementos t
   where t.conexion_id=c.id and t.file_id=v_destino and t.situacion='VIGENTE' and t.tipo<>'ACCESO_DIRECTO'));
 end if;
 v_lectura:=case
  when v_tipo='CARPETA' then 'NO_REQUIERE'
  when v_tipo='ACCESO_DIRECTO' then case when v_en then 'NO_REQUIERE' else 'FUERA_DE_ALCANCE' end
  when v_tipo='WORKSPACE' and p->>'exportar_como' is null then 'FUERA_DE_ALCANCE'
  when v_tipo='ARCHIVO' and coalesce(v_tamano,0)=0 then 'NO_LEIBLE'
  when v_tipo='ARCHIVO' and v_tamano>25000000 then 'NO_LEIBLE'
  else 'PENDIENTE' end;
 v_motivo:=case
  when v_tipo='ACCESO_DIRECTO' and v_lectura='FUERA_DE_ALCANCE' then 'Acceso directo cuyo destino no está en el inventario de la carpeta autorizada: no se sigue ni se lee'
  when v_tipo='ACCESO_DIRECTO' then 'Acceso directo a un elemento que ya está en el inventario'
  when v_tipo='WORKSPACE' and v_lectura='FUERA_DE_ALCANCE' then 'Tipo de Google Workspace sin exportación de lectura'
  when v_lectura='NO_LEIBLE' and coalesce(v_tamano,0)=0 then 'Archivo vacío (0 bytes)'
  when v_lectura='NO_LEIBLE' then 'Excede el tamaño de lectura (25 MB)'
  else null end;
 select * into a from platinum_internal.drive_elementos where conexion_id=c.id and file_id=v_file for update;
 if not found then
  insert into platinum_internal.drive_elementos(conexion_id,file_id,unidad_id,padres,padre_arbol,ruta,profundidad,nombre,mime,extension,tamano,version,md5,sha256,
   modificado,creado,enlace,tipo,acceso_directo_destino,acceso_directo_mime,acceso_directo_en_arbol,exportar_como,lectura,lectura_motivo)
  values (c.id,v_file,p->>'unidad_id',coalesce(array(select jsonb_array_elements_text(p->'padres')),'{}'),v_padre,
   platinum_internal.drive_texto(p->>'ruta',2000),greatest(1,least(60,coalesce((p->>'profundidad')::int,1))),
   coalesce(platinum_internal.drive_texto(p->>'nombre',500),'(sin nombre)'),coalesce(p->>'mime','application/octet-stream'),
   platinum_internal.drive_texto(lower(p->>'extension'),20),v_tamano,v_version,p->>'md5',lower(p->>'sha256'),
   (p->>'modificado')::timestamptz,(p->>'creado')::timestamptz,v_enlace,v_tipo,p->>'acceso_directo_destino',p->>'acceso_directo_mime',
   v_en,p->>'exportar_como',v_lectura,v_motivo);
  v_res:='NUEVO';
 else
  if a.version=v_version and a.padre_arbol=v_padre and a.nombre=coalesce(platinum_internal.drive_texto(p->>'nombre',500),'(sin nombre)')
     and a.situacion='VIGENTE' and a.ruta=platinum_internal.drive_texto(p->>'ruta',2000) then
   update platinum_internal.drive_elementos set visto_en=now() where conexion_id=c.id and file_id=v_file;
   return 'SIN_CAMBIO';
  end if;
  -- Drive sube la versión también por cambios de metadatos (renombrar, mover): con la misma huella no se vuelve a descargar.
  v_igual:=a.version<>v_version and v_tipo='ARCHIVO' and a.situacion='VIGENTE' and a.version_leida=a.version and a.lectura in ('LEIDO','REQUIERE_VLM') and (
   (nullif(lower(p->>'sha256'),'') is not null and lower(p->>'sha256')=a.sha256_leido) or (nullif(p->>'md5','') is not null and p->>'md5'=a.md5));
  -- Restaurado (papelera, acceso devuelto o de vuelta al árbol) con la misma versión ya leída: se conserva la lectura.
  v_ya_leido:=a.situacion<>'VIGENTE' and a.version=v_version and a.version_leida=v_version and v_lectura='PENDIENTE'
   and a.lectura in ('LEIDO','REQUIERE_VLM','NO_LEIBLE');
  update platinum_internal.drive_elementos set unidad_id=p->>'unidad_id',padres=coalesce(array(select jsonb_array_elements_text(p->'padres')),'{}'),
   padre_arbol=v_padre,ruta=platinum_internal.drive_texto(p->>'ruta',2000),profundidad=greatest(1,least(60,coalesce((p->>'profundidad')::int,1))),
   nombre=coalesce(platinum_internal.drive_texto(p->>'nombre',500),'(sin nombre)'),mime=coalesce(p->>'mime',a.mime),
   extension=platinum_internal.drive_texto(lower(p->>'extension'),20),tamano=v_tamano,version=v_version,md5=p->>'md5',sha256=lower(p->>'sha256'),
   modificado=(p->>'modificado')::timestamptz,creado=(p->>'creado')::timestamptz,enlace=v_enlace,tipo=v_tipo,
   acceso_directo_destino=p->>'acceso_directo_destino',acceso_directo_mime=p->>'acceso_directo_mime',acceso_directo_en_arbol=v_en,
   exportar_como=p->>'exportar_como',
   situacion='VIGENTE',situacion_desde=case when a.situacion<>'VIGENTE' then now() else a.situacion_desde end,
   lectura=case when v_igual or v_ya_leido then a.lectura when a.version<>v_version or a.situacion<>'VIGENTE' or v_lectura<>'PENDIENTE' then v_lectura else a.lectura end,
   lectura_motivo=case when v_igual or v_ya_leido then a.lectura_motivo when a.version<>v_version or v_lectura<>'PENDIENTE' then v_motivo else a.lectura_motivo end,
   version_leida=case when v_igual then v_version else a.version_leida end,
   visto_en=now(),updated_at=now()
  where conexion_id=c.id and file_id=v_file;
  if a.situacion<>'VIGENTE' then
   perform platinum_internal.drive_auditar('SERVICIO','RESTAURADO',c.id,v_file,jsonb_build_object('situacion_anterior',a.situacion));
  end if;
  v_res:=case when v_igual then 'MISMO_CONTENIDO' when a.version<>v_version then 'NUEVA_VERSION' else 'ACTUALIZADO' end;
 end if;
 if v_lectura='PENDIENTE' and not v_ya_leido and (v_res in ('NUEVO','NUEVA_VERSION') or a.situacion<>'VIGENTE') then
  perform platinum_internal.drive_encolar(c.id,v_file,v_version,p_motivo);
 end if;
 -- Los accesos directos que apuntan a este elemento quedan dentro del alcance (sólo como referencia; nunca se siguen).
 if v_tipo<>'ACCESO_DIRECTO' then perform platinum_internal.drive_atajos_refrescar(c.id,v_file); end if;
 return v_res;
end $$;

-- Un elemento que no se puede guardar (dato inesperado de Drive) se rechaza solo: la página del inventario y el feed de
-- cambios siguen, y queda en la bitácora sin datos del archivo.
create or replace function platinum_internal.drive_guardar_seguro(c platinum_internal.drive_conexiones,p jsonb,p_motivo text) returns text
language plpgsql security definer set search_path='' as $$
begin
 return platinum_internal.drive_guardar_elemento(c,p,p_motivo);
exception when others then
 perform platinum_internal.drive_auditar('SERVICIO','ELEMENTO_RECHAZADO',c.id,
  case when p->>'file_id' ~ '^[A-Za-z0-9_-]{10,200}$' then p->>'file_id' end,jsonb_build_object('sqlstate',sqlstate,'origen',p_motivo));
 return 'RECHAZADO';
end $$;

-- ───────────────────────── Emparejamiento con documentos de PLATINUM ─────────────────────────
create or replace function platinum_internal.drive_asociar(p_conexion uuid,p_file text,p_sha text,p_nivel text,p_relacion text,p_criterio text,p_confianza numeric,
 p_estado text,p_trabajador uuid default null,p_obra uuid default null,p_empresa text default null,p_rp text default null,p_documento uuid default null,
 p_pagos uuid[] default null,p_obligacion uuid default null,p_desde date default null,p_hasta date default null,p_candidatos jsonb default null,p_nota text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_clave text; v_id uuid;
begin
 v_clave:=md5(concat_ws('|',p_conexion,p_file,coalesce(p_sha,''),p_nivel,p_relacion,coalesce(p_trabajador::text,''),coalesce(p_obra::text,''),coalesce(p_rp,''),
  coalesce(p_documento::text,''),coalesce(array_to_string(p_pagos,','),''),coalesce(p_obligacion::text,''),coalesce(p_desde::text,'')));
 select id into v_id from platinum_internal.drive_asociaciones where clave=v_clave and estado in ('VIGENTE','PROPUESTA');
 if v_id is not null then
  -- El mismo vínculo re-afirmado con otro estado (p. ej. de vigente a propuesto) se actualiza y queda en la bitácora.
  update platinum_internal.drive_asociaciones set estado=p_estado,confianza=p_confianza,candidatos=coalesce(p_candidatos,candidatos),
   nota=coalesce(platinum_internal.drive_texto(p_nota),nota) where id=v_id and estado<>p_estado;
  if found then
   insert into platinum_internal.drive_reparaciones(conexion_id,file_id,asociacion_id,fuente,vinculo_anterior,vinculo_nuevo,motivo,actor,clave)
   values (p_conexion,p_file,v_id,'EMPAREJAMIENTO',null,jsonb_build_object('estado',p_estado),'Vínculo recalculado: '||lower(p_estado),(select auth.uid()),
    'ESTADO:'||v_id||':'||p_estado||':'||extract(epoch from clock_timestamp())::text)
   on conflict (clave) do nothing;
  end if;
  return v_id;
 end if;
 insert into platinum_internal.drive_asociaciones(conexion_id,file_id,sha256,nivel,trabajador_id,obra_id,empresa_codigo,registro_patronal,obligacion_id,documento_id,pago_ids,
  periodo_desde,periodo_hasta,relacion,criterio,confianza,estado,candidatos,nota,creado_por,clave)
 values (p_conexion,p_file,p_sha,p_nivel,p_trabajador,p_obra,p_empresa,p_rp,p_obligacion,p_documento,p_pagos,p_desde,p_hasta,p_relacion,p_criterio,p_confianza,p_estado,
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
  md5(concat_ws('|',p_conexion,p_file,p_version,p_tipo,p_destino,coalesce(p_trabajador::text,''),coalesce(p_drive::text,''))))
 on conflict (clave) do update set vista_en=clock_timestamp(),
  estado=case when platinum_internal.drive_propuestas.estado='OBSOLETA' then 'PENDIENTE' else platinum_internal.drive_propuestas.estado end $$;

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
begin
 select * into c from platinum_internal.drive_conexiones where id=p_conexion;
 select * into e from platinum_internal.drive_elementos where conexion_id=p_conexion and file_id=p_file for update;
 if not found or e.situacion<>'VIGENTE' then return jsonb_build_object('resultado','NO_VIGENTE'); end if;
 select * into t from platinum_internal.drive_taxonomia where categoria=e.categoria;
 v_sha:=coalesce(e.sha256_leido,e.sha256);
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
 -- Documento de persona que menciona varios identificadores válidos de la misma clase (p. ej. representante y trabajador).
 v_varios:=v_persona and exists(select 1 from platinum_internal.drive_extracciones x where x.conexion_id=p_conexion and x.file_id=p_file and x.vigente
  and x.validacion='VALIDADO' and x.campo ~ '^(curp|rfc|nss)\[[0-9]+\]$');

 -- Elección manual vigente sobre este mismo contenido: prevalece; no se recalculan los vínculos de persona.
 select * into m from platinum_internal.drive_asociaciones a where a.conexion_id=p_conexion and a.file_id=p_file and a.estado='VIGENTE'
  and a.criterio='MANUAL' and a.nivel='TRABAJADOR' and a.sha256 is not distinct from v_sha order by a.created_at desc limit 1;
 if m.id is not null then v_vistos:=v_vistos||m.id; v_trab:=m.trabajador_id; v_obra:=m.obra_id; v_hecho:='MANUAL'; end if;

 -- 1) Mismo archivo ya guardado en PLATINUM (huella SHA-256 que Drive informa o que se calculó al leer).
 if v_sha ~ '^[a-f0-9]{64}$' then
  select array_agg(d.id order by d.created_at,d.id),array_agg(distinct d.trabajador_id) filter (where d.trabajador_id is not null),array_agg(distinct d.obra_id)
   into v_docs,v_trabs,v_obras from public.documentos d join public.obras o on o.id=d.obra_id
   where d.hash=v_sha and not coalesce(d.anulado,false) and o.empresa_codigo=c.empresa_codigo;
  if coalesce(cardinality(v_docs),0)>0 then
   if v_patronal or coalesce(cardinality(v_trabs),0)<>1 then
    -- Documento patronal, o un mismo original para varias personas (p. ej. acuse por lote): centro o razón social, nunca una persona.
    v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,case when cardinality(v_obras)=1 then 'CENTRO' else 'RAZON_SOCIAL' end,'MISMO_ARCHIVO','SHA256',1,'VIGENTE',
     null,case when cardinality(v_obras)=1 then v_obras[1] end,c.empresa_codigo,null,case when cardinality(v_docs)=1 then v_docs[1] end,null,null,null,null,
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
  -- Comprobantes bancarios: global (centro, varios pagos u origen GLOBAL) o individual (un pago de una persona).
  select array_agg(p.id order by p.id),array_agg(distinct p.trabajador_id) filter (where p.trabajador_id is not null),array_agg(distinct p.obra_id),
   coalesce(bool_or(upper(coalesce(p.origen,''))='GLOBAL'),false),count(*) filter (where p.trabajador_id is null)
   into v_pagos,v_t2,v_o2,v_global,v_n from public.pagos p join public.obras o on o.id=p.obra_id where p.hash=v_sha and o.empresa_codigo=c.empresa_codigo;
  if coalesce(cardinality(v_pagos),0)>0 then
   v_global:=v_global or cardinality(v_pagos)>1 or v_patronal or coalesce(cardinality(v_t2),0)<>1 or v_n>0;
   if v_global then
    v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,case when cardinality(v_o2)=1 then 'CENTRO' else 'RAZON_SOCIAL' end,'COMPROBANTE_GLOBAL','SHA256',1,'VIGENTE',
     null,case when cardinality(v_o2)=1 then v_o2[1] end,c.empresa_codigo,null,null,v_pagos,null,null,null,null,'Comprobante global de '||cardinality(v_pagos)||' pago(s)');
    if v_hecho='SIN_COINCIDENCIA' then v_hecho:='COMPROBANTE_GLOBAL'; end if;
    if not exists(select 1 from public.pagos p where p.id=any(v_pagos) and p.estado is distinct from 'EXITOSO') then
     update platinum_internal.drive_elementos set pago_aplicado_en=now() where conexion_id=p_conexion and file_id=p_file;
    end if;
   else
    v_pago_trab:=v_t2[1]; v_pago_obra:=v_o2[1];
    select public.norm_semana(p.semana::text) into v_pago_sem from public.pagos p where p.id=v_pagos[1];
    v_personas:=v_personas||v_pago_trab;
   end if;
  end if;
  -- Originales del Conciliador y del aguinaldo.
  for r in select a.obra_id from public.archivos_conciliacion_nomina a join public.obras o on o.id=a.obra_id where a.sha256=v_sha and o.empresa_codigo=c.empresa_codigo
   union select a.obra_id from public.control_aguinaldo_archivos a join public.obras o on o.id=a.obra_id where a.sha256=v_sha and o.empresa_codigo=c.empresa_codigo loop
   v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,'CENTRO','MISMO_ARCHIVO','SHA256',1,'VIGENTE',null,r.obra_id,c.empresa_codigo);
   if v_hecho='SIN_COINCIDENCIA' then v_hecho:='MISMO_ARCHIVO_CENTRO'; end if;
  end loop;
 end if;

 -- 2) Mismo CFDI (UUID) con otros bytes: no se duplica PDF/XML del mismo UUID.
 if v_uuid is not null and not v_patronal then
  select array_agg(x.doc order by x.doc),array_agg(distinct x.trab),array_agg(distinct x.obra) into v_uuid_docs,v_trabs,v_obras from (
   select d.id doc,d.trabajador_id trab,d.obra_id obra from public.documentos d where upper(d.cfdi_uuid)=v_uuid and not coalesce(d.anulado,false) and d.trabajador_id is not null
   union select v.documento_id,v.trabajador_id,v.obra_id from platinum_internal.cfdi_pdf_verificados v where upper(v.uuid)=v_uuid and v.trabajador_id is not null) x
   join public.obras o on o.id=x.obra where o.empresa_codigo=c.empresa_codigo;
  if cardinality(v_trabs)=1 then
   v_uuid_trab:=v_trabs[1]; v_uuid_obra:=v_obras[1]; v_personas:=v_personas||v_uuid_trab;
  elsif cardinality(v_trabs)>1 and m.id is null then
   v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,'TRABAJADOR','MISMO_CFDI','UUID',0.5,'PROPUESTA',null,null,c.empresa_codigo,null,null,null,null,v_desde,v_hasta,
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
   case when v_doc_trab is not null or v_pago_trab is not null then 'SHA256' else 'UUID' end,0.5,'PROPUESTA',null,null,c.empresa_codigo,null,
   v_doc_id,case when v_pago_trab is not null then v_pagos end,null,v_desde,v_hasta,to_jsonb(v_cands),'Los criterios (huella, pago y UUID) apuntan a personas distintas');
  perform platinum_internal.drive_proponer(p_conexion,p_file,e.version,'VINCULO_AMBIGUO','drive_asociaciones',null,null,to_jsonb(v_cands),
   jsonb_strip_nulls(jsonb_build_object('huella_documento',v_doc_trab,'huella_pago',v_pago_trab,'uuid',v_uuid_trab)),
   platinum_internal.drive_evidencia(p_conexion,p_file,'{cfdi_uuid,rfc,curp,nss}'),'La huella y el UUID apuntan a fichas distintas');
  v_hecho:='AMBIGUO';
 elsif m.id is null and cardinality(v_cands)=1 then
  v_trab:=v_cands[1];
  if v_doc_trab is not null then
   v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,'TRABAJADOR','MISMO_ARCHIVO','SHA256',1,'VIGENTE',v_doc_trab,v_doc_obra,c.empresa_codigo,null,v_doc_id,null,null,
    v_doc_desde,v_doc_hasta,case when cardinality(v_doc_lista)>1 then to_jsonb(v_doc_lista) end,
    case when cardinality(v_doc_lista)>1 then 'El archivo está repetido en PLATINUM para la misma persona' end);
   v_obra:=v_doc_obra; v_doc:=v_doc_id; v_semana:=v_doc_sem; v_hecho:='MISMO_ARCHIVO';
  end if;
  if v_pago_trab is not null then
   v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,'TRABAJADOR','COMPROBANTE_INDIVIDUAL','SHA256',1,'VIGENTE',v_pago_trab,v_pago_obra,c.empresa_codigo,null,null,v_pagos,null,null,null);
   v_obra:=coalesce(v_obra,v_pago_obra); v_semana:=coalesce(v_semana,v_pago_sem);
   if v_hecho='SIN_COINCIDENCIA' then v_hecho:='COMPROBANTE_INDIVIDUAL'; end if;
   if not exists(select 1 from public.pagos p where p.id=any(v_pagos) and p.estado is distinct from 'EXITOSO') then
    update platinum_internal.drive_elementos set pago_aplicado_en=now() where conexion_id=p_conexion and file_id=p_file;
   end if;
  end if;
  if v_uuid_trab is not null then
   if v_doc_trab is null then
    v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,'TRABAJADOR','MISMO_CFDI','UUID',1,'VIGENTE',v_uuid_trab,v_uuid_obra,c.empresa_codigo,null,v_uuid_docs[1],null,null,v_desde,v_hasta,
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
    where o.empresa_codigo=c.empresa_codigo and not coalesce(w.eliminado,false) and (
     regexp_replace(upper(coalesce(w.curp,'')),'[[:space:].-]','','g')=any(coalesce(v_txt,'{}')) or regexp_replace(upper(coalesce(w.rfc,'')),'[[:space:].-]','','g')=any(coalesce(v_txt,'{}'))
     or (coalesce(w.nss,'')<>'' and lpad(regexp_replace(w.nss,'[[:space:].-]','','g'),11,'0')=any(coalesce(v_nsss,'{}'))));
   if cardinality(v_trabs)>0 then
    v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,'TRABAJADOR','IDENTIDAD','IDENTIDAD_Y_PERIODO',0.5,'PROPUESTA',null,null,c.empresa_codigo,null,null,null,null,v_desde,v_hasta,
     to_jsonb(v_trabs),'El documento menciona a varias personas');
    perform platinum_internal.drive_proponer(p_conexion,p_file,e.version,'VINCULO_AMBIGUO','drive_asociaciones',null,null,to_jsonb(v_trabs),
     jsonb_strip_nulls(jsonb_build_object('identificadores',to_jsonb(v_txt),'nss',to_jsonb(v_nsss))),platinum_internal.drive_evidencia(p_conexion,p_file,'{rfc,curp,nss}'),
     'El documento menciona a varias personas: elige la ficha');
    v_hecho:='AMBIGUO';
   end if;
  else
  select array_agg(distinct w.id),array_agg(distinct w.obra_id) into v_trabs,v_obras from public.trabajadores w join public.obras o on o.id=w.obra_id
   where o.empresa_codigo=c.empresa_codigo and not coalesce(w.eliminado,false) and (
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
     tw.id,tw.obra_id,c.empresa_codigo,null,null,null,null,v_desde,v_hasta);
    v_trab:=tw.id; v_obra:=tw.obra_id; v_hecho:='IDENTIDAD';
    -- Original que no está en PLATINUM: se propone darlo de alta por el flujo de importación existente. Una sola propuesta por
    -- persona y UUID (o huella): el XML, el PDF y las copias idénticas del mismo comprobante no generan altas repetidas.
    if not exists(select 1 from platinum_internal.drive_propuestas q where q.conexion_id=p_conexion and q.tipo='ALTA_DOCUMENTO' and q.trabajador_id=tw.id
      and q.estado in ('PENDIENTE','REVISADA') and q.file_id<>p_file and ((v_uuid is not null and q.valor_drive->>'cfdi_uuid'=v_uuid) or q.valor_drive->>'sha256'=v_sha)) then
     perform platinum_internal.drive_proponer(p_conexion,p_file,e.version,'ALTA_DOCUMENTO',t.modulo,tw.id,tw.obra_id,null,
      jsonb_strip_nulls(jsonb_build_object('categoria',e.categoria,'cfdi_uuid',v_uuid,'sha256',v_sha,'periodo_inicio',v_desde,'periodo_fin',v_hasta,'neto',v_neto)),
      platinum_internal.drive_evidencia(p_conexion,p_file,'{cfdi_uuid,rfc,curp,nss,periodo_inicio,periodo_fin,neto}'),'El original de Drive no está registrado en PLATINUM');
    end if;
   else
    perform platinum_internal.drive_proponer(p_conexion,p_file,e.version,'DISCREPANCIA','trabajadores.identidad',tw.id,tw.obra_id,
     jsonb_strip_nulls(jsonb_build_object('rfc',tw.rfc,'curp',tw.curp,'nss',tw.nss)),jsonb_strip_nulls(jsonb_build_object('rfc',v_rfc,'curp',v_curp,'nss',v_nss)),
     platinum_internal.drive_evidencia(p_conexion,p_file,'{rfc,curp,nss}'),'Los identificadores del documento contradicen la ficha');
   end if;
  elsif cardinality(v_trabs)>1 then
   v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,'TRABAJADOR','IDENTIDAD','IDENTIDAD_Y_PERIODO',0.5,'PROPUESTA',null,null,c.empresa_codigo,null,null,null,null,v_desde,v_hasta,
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
   perform platinum_internal.drive_proponer(p_conexion,p_file,e.version,case when r.ficha is null then 'DATO_FALTANTE' else 'DISCREPANCIA' end,'trabajadores.'||r.campo,
    v_trab,tw.obra_id,to_jsonb(r.ficha),to_jsonb(r.drive),platinum_internal.drive_evidencia(p_conexion,p_file,array[r.campo]),
    case when r.ficha is null then 'La ficha no tiene '||upper(r.campo)||'; el documento sí' else upper(r.campo)||' distinto entre la ficha y el documento' end);
  end loop;
  update platinum_internal.drive_elementos set vinculado_ficha_en=now(),
   identidad_validada_en=case when exists(select 1 from platinum_internal.drive_asociaciones a where a.conexion_id=p_conexion and a.file_id=p_file and a.estado='VIGENTE'
     and a.nivel='TRABAJADOR' and a.trabajador_id=v_trab) and not exists(select 1 from platinum_internal.drive_propuestas q where q.conexion_id=p_conexion and q.file_id=p_file
     and q.estado='PENDIENTE' and q.tipo='DISCREPANCIA' and q.destino like 'trabajadores.%') then now() end
  where conexion_id=p_conexion and file_id=p_file;
  -- Obligación de pago de la semana del centro (contexto; no se modifica la obligación). La semana es la numeración propia del centro.
  if v_semana is not null and v_obra is not null then
   select o.id into v_oblig from public.control_obligaciones_pago o where o.obra_id=v_obra and o.trabajador_id=v_trab and o.semana=v_semana and o.vigente
    order by o.created_at desc limit 1;
   if v_oblig is not null then
    v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,'OBLIGACION','CONTEXTO','OBLIGACION_SEMANA',0.9,'VIGENTE',v_trab,v_obra,c.empresa_codigo,null,null,null,v_oblig);
    update platinum_internal.drive_elementos set vinculado_obligacion_en=now() where conexion_id=p_conexion and file_id=p_file;
   end if;
  end if;
 end if;

 -- 5) Documentos patronales: registro patronal y periodo; nunca a una persona.
 if v_rp is not null and t.categoria is not null and not v_persona then
  select array_agg(o.id) into v_obras from public.obras o where o.empresa_codigo=c.empresa_codigo and regexp_replace(upper(coalesce(o.registro_patronal,'')),'[^A-Z0-9]','','g')=v_rp;
  if cardinality(v_obras)>0 then
   v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,'REGISTRO_PATRONAL','CONTEXTO','REGISTRO_PATRONAL',0.95,'VIGENTE',null,null,c.empresa_codigo,v_rp,null,null,null,v_desde,v_hasta);
   if v_hecho='SIN_COINCIDENCIA' then v_hecho:='REGISTRO_PATRONAL'; end if;
  else
   perform platinum_internal.drive_proponer(p_conexion,p_file,e.version,'DISCREPANCIA','obras.registro_patronal',null,null,null,to_jsonb(v_rp),
    platinum_internal.drive_evidencia(p_conexion,p_file,'{registro_patronal}'),'El registro patronal del documento no pertenece a la razón social de la conexión');
  end if;
 end if;

 -- 5b) Acuse IDSE por lote: el archivo queda en el registro patronal; cada NSS único se vincula a su ficha como contexto.
 if e.categoria='ACUSE_IDSE' then
  for r in select distinct lpad(regexp_replace(x.valor#>>'{}','\D','','g'),11,'0') nss from platinum_internal.drive_extracciones x
    where x.conexion_id=p_conexion and x.file_id=p_file and x.vigente and x.campo ~ '^nss\[[0-9]+\]$' loop
   select array_agg(w.id),array_agg(distinct w.obra_id) into v_t2,v_o2 from public.trabajadores w join public.obras o on o.id=w.obra_id
    where o.empresa_codigo=c.empresa_codigo and not coalesce(w.eliminado,false) and lpad(regexp_replace(coalesce(w.nss,''),'[[:space:].-]','','g'),11,'0')=r.nss;
   if cardinality(v_t2)=1 then
    v_vistos:=v_vistos||platinum_internal.drive_asociar(p_conexion,p_file,v_sha,'TRABAJADOR','CONTEXTO','IDENTIDAD_Y_PERIODO',0.9,'VIGENTE',v_t2[1],v_o2[1],c.empresa_codigo);
   elsif cardinality(v_t2)>1 then
    perform platinum_internal.drive_proponer(p_conexion,p_file,e.version,'VINCULO_AMBIGUO','drive_asociaciones',null,null,to_jsonb(v_t2),to_jsonb(r.nss),
     platinum_internal.drive_evidencia(p_conexion,p_file,array['nss']),'NSS del acuse con varias fichas');
   end if;
  end loop;
 end if;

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

 if e.categoria='PENDIENTE_CLASIFICACION' then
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
 return jsonb_build_object('resultado',v_hecho,'trabajador',v_trab is not null);
end $$;

-- Contexto de permisos derivado de los vínculos vigentes (una sola regla para el emparejamiento y la elección manual):
-- un solo centro → ese centro; registro patronal, razón social o varios centros → la razón social; sin vínculos → la conexión.
create or replace function platinum_internal.drive_recalcular_contexto(p_conexion uuid,p_file text) returns void
language plpgsql security definer set search_path='' as $$
declare v_obra uuid; v_emp text; v_rp text;
begin
 select case when count(distinct a.obra_id) filter (where a.obra_id is not null)=1 and count(*) filter (where a.nivel in ('REGISTRO_PATRONAL','RAZON_SOCIAL'))=0
   then max(a.obra_id::text)::uuid end,
  case when count(*) filter (where a.nivel in ('REGISTRO_PATRONAL','RAZON_SOCIAL'))>0 or count(distinct a.obra_id) filter (where a.obra_id is not null)>1
   then (select k.empresa_codigo from platinum_internal.drive_conexiones k where k.id=p_conexion) end,
  max(a.registro_patronal)
 into v_obra,v_emp,v_rp
 from platinum_internal.drive_asociaciones a where a.conexion_id=p_conexion and a.file_id=p_file and a.estado='VIGENTE';
 update platinum_internal.drive_elementos set ctx_obra=v_obra,ctx_empresa=v_emp,ctx_registro_patronal=v_rp,updated_at=now()
  where conexion_id=p_conexion and file_id=p_file;
end $$;

-- Lecturas interrumpidas (el servidor agotó tiempo o memoria y no informó): el plazo vencido cuenta como intento.
-- Al quinto intento el archivo queda en ERROR para no reintentar sin fin un archivo que tumba la lectura.
create or replace function platinum_internal.drive_recuperar_plazos(p_conexion uuid) returns int
language plpgsql security definer set search_path='' as $$
declare v_n int;
begin
 with v as (update platinum_internal.drive_cola q set intentos=q.intentos+1,estado=case when q.intentos+1>=5 then 'ERROR' else 'PENDIENTE' end,
   proximo_intento=now(),error='La lectura se interrumpió antes de terminar (tiempo o memoria del servidor)',lote=null,tomado_hasta=null,updated_at=now()
  where q.conexion_id=p_conexion and q.estado='TOMADO' and q.tomado_hasta<now() returning q.file_id,q.estado),
 m as (update platinum_internal.drive_elementos k set lectura='ERROR',lectura_motivo='La lectura se interrumpió 5 veces (tiempo o memoria del servidor)',
   intentos=k.intentos+1,updated_at=now() from v where v.estado='ERROR' and k.conexion_id=p_conexion and k.file_id=v.file_id returning 1)
 select count(*) into v_n from v;
 return v_n;
end $$;

-- ───────────────────────── Servicio (sólo la función de servidor, con service_role) ─────────────────────────
create or replace function public.drive_servicio(p_accion text,p_datos jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 c platinum_internal.drive_conexiones; v_con uuid:=nullif(p_datos->>'conexion','')::uuid; x jsonb; v_res text; v_n int:=0; v_m int:=0; v_lote uuid;
 v_out jsonb; v_file text; v_version bigint; e platinum_internal.drive_elementos; v_pend jsonb; v_cat text;
begin
 -- El privilegio EXECUTE sólo lo tiene service_role; además, una sesión con JWT debe ser de servicio.
 if coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role','service_role')<>'service_role' then
  raise exception 'Sólo el servicio de Drive puede usar esta operación' using errcode='42501';
 end if;
 if v_con is not null then
  select * into c from platinum_internal.drive_conexiones where id=v_con for update;
  if not found then raise exception 'Conexión de Drive inexistente' using errcode='22023'; end if;
 end if;

 if p_accion='CONEXIONES' then
  return coalesce((select jsonb_agg(jsonb_build_object('id',k.id,'carpeta_raiz',k.carpeta_raiz,'unidad_id',k.unidad_id,'unidad_tipo',k.unidad_tipo,'estado',k.estado,
   'pausada',k.pausada,'cursor',k.cursor_cambios,'inventario',k.inventario,'canal',k.canal-'token_hash','ultimo_inventario',k.ultimo_inventario,
   'ultima_conciliacion',k.ultima_conciliacion) order by k.created_at) from platinum_internal.drive_conexiones k
   where (v_con is null or k.id=v_con)),'[]'::jsonb);

 elsif p_accion='TICK_VALIDO' then
  -- Firma de pg_cron: sha256(secreto||':'||segundos) con un minuto de vigencia.
  if (p_datos->>'ts') !~ '^[0-9]{10}$' or abs(extract(epoch from now())-(p_datos->>'ts')::bigint)>120 then return jsonb_build_object('ok',false); end if;
  return jsonb_build_object('ok',exists(select 1 from platinum_internal.drive_conexiones k where k.id=v_con
   and encode(sha256(convert_to(k.tick_secreto||':'||(p_datos->>'ts'),'UTF8')),'hex')=p_datos->>'firma'));

 elsif p_accion='CANAL_VALIDO' then
  select * into c from platinum_internal.drive_conexiones k where k.canal->>'id'=p_datos->>'canal'
   and k.canal->>'token_hash'=encode(sha256(convert_to(coalesce(p_datos->>'token',''),'UTF8')),'hex');
  return jsonb_build_object('conexion',c.id);

 elsif p_accion='BLOQUEAR' then
  if c.bloqueo_hasta is not null and c.bloqueo_hasta>now() and c.bloqueo_id is distinct from nullif(p_datos->>'bloqueo','')::uuid then
   return jsonb_build_object('ok',false,'ocupado',true);
  end if;
  v_lote:=coalesce(nullif(p_datos->>'bloqueo','')::uuid,gen_random_uuid());
  update platinum_internal.drive_conexiones set bloqueo_id=v_lote,bloqueo_hasta=now()+make_interval(secs=>least(300,greatest(10,coalesce((p_datos->>'segundos')::int,120))))
   where id=c.id;
  return jsonb_build_object('ok',true,'bloqueo',v_lote,'pausada',c.pausada,'estado',c.estado);

 elsif p_accion='LIBERAR' then
  update platinum_internal.drive_conexiones set bloqueo_id=null,bloqueo_hasta=null where id=c.id and bloqueo_id=nullif(p_datos->>'bloqueo','')::uuid;
  return jsonb_build_object('ok',true);

 elsif p_accion='VERIFICADA' then
  update platinum_internal.drive_conexiones set identidad=p_datos->>'identidad',unidad_tipo=p_datos->>'unidad_tipo',unidad_id=p_datos->>'unidad_id',
   estado=case when estado in ('SIN_AUTORIZACION','SIN_ACCESO','ERROR') then 'LISTA' else estado end,ultima_verificacion=now(),ultimo_error=null,updated_at=now()
  where id=c.id;
  perform platinum_internal.drive_auditar('SERVICIO','VERIFICACION',c.id,null,jsonb_build_object('unidad_tipo',p_datos->>'unidad_tipo','resultado','LECTURA_CONFIRMADA'));
  return jsonb_build_object('ok',true);

 elsif p_accion='SIN_ACCESO' then
  update platinum_internal.drive_conexiones set estado=case when p_datos->>'motivo'='SIN_CREDENCIALES' then 'SIN_AUTORIZACION' else 'SIN_ACCESO' end,
   ultima_verificacion=now(),ultimo_error=platinum_internal.drive_texto(p_datos->>'detalle'),updated_at=now() where id=c.id;
  perform platinum_internal.drive_auditar('SERVICIO','VERIFICACION',c.id,null,jsonb_build_object('resultado',p_datos->>'motivo'));
  return jsonb_build_object('ok',true);

 elsif p_accion='ERROR_CONEXION' then
  update platinum_internal.drive_conexiones set ultimo_error=platinum_internal.drive_texto(p_datos->>'detalle'),updated_at=now() where id=c.id;
  return jsonb_build_object('ok',true);

 elsif p_accion='INVENTARIO_INICIO' then
  -- El cursor de cambios se toma ANTES de enumerar: lo que cambie durante el inventario se recupera después.
  if jsonb_array_length(coalesce(c.inventario->'pendientes','[]'))>0 and c.inventario->>'corrida' is not null then
   return jsonb_build_object('ok',true,'corrida',c.inventario->>'corrida','reanudado',true,'frente',c.inventario->'pendientes'->0);
  end if;
  update platinum_internal.drive_conexiones set
   inventario=jsonb_build_object('corrida',p_datos->>'corrida','completo',true,'inicio',now(),'paginas',0,'elementos',0,
    'pendientes',jsonb_build_array(jsonb_build_object('carpeta',carpeta_raiz,'ruta','','profundidad',0,'token',null))),
   cursor_cambios=coalesce(cursor_cambios,p_datos->>'cursor'),estado=case when estado in ('LISTA','SINCRONIZADA') then 'INVENTARIANDO' else estado end,updated_at=now()
  where id=c.id;
  perform platinum_internal.drive_auditar('SERVICIO','INVENTARIO_INICIO',c.id,null,jsonb_build_object('corrida',p_datos->>'corrida'));
  return jsonb_build_object('ok',true,'corrida',p_datos->>'corrida','reanudado',false,
   'frente',(select inventario->'pendientes'->0 from platinum_internal.drive_conexiones where id=c.id));

 elsif p_accion='INVENTARIO_PAGINA' then
  -- Punto de control: se guarda la página y se avanza la frontera en la misma transacción.
  v_pend:=coalesce(c.inventario->'pendientes','[]');
  if jsonb_array_length(v_pend)=0 or v_pend->0->>'carpeta'<>p_datos->>'carpeta' or coalesce(v_pend->0->>'token','')<>coalesce(p_datos->>'token','') then
   return jsonb_build_object('ok',false,'motivo','PUNTO_DE_CONTROL_DISTINTO','pendiente',v_pend->0);
  end if;
  for x in select * from jsonb_array_elements(coalesce(p_datos->'elementos','[]')) loop
   v_res:=platinum_internal.drive_guardar_seguro(c,x,'INVENTARIO');
   if v_res='RECHAZADO' then v_m:=v_m+1; else v_n:=v_n+1; end if;
   if v_res<>'RECHAZADO' and x->>'tipo'='CARPETA' then
    v_pend:=v_pend||jsonb_build_array(jsonb_build_object('carpeta',x->>'file_id','ruta',x->>'ruta','profundidad',(x->>'profundidad')::int,'token',null));
   end if;
  end loop;
  if nullif(p_datos->>'siguiente','') is not null then
   v_pend:=jsonb_set(v_pend,'{0,token}',to_jsonb(p_datos->>'siguiente'));
  else
   v_pend:=v_pend-0;
  end if;
  update platinum_internal.drive_conexiones set inventario=jsonb_set(jsonb_set(jsonb_set(inventario,'{pendientes}',v_pend),'{paginas}',
    to_jsonb(coalesce((inventario->>'paginas')::int,0)+1)),'{elementos}',to_jsonb(coalesce((inventario->>'elementos')::int,0)+v_n)),updated_at=now() where id=c.id;
  return jsonb_build_object('ok',true,'guardados',v_n,'rechazados',v_m,'pendientes',jsonb_array_length(v_pend),'frente',v_pend->0);

 elsif p_accion='INVENTARIO_FIN' then
  if jsonb_array_length(coalesce(c.inventario->'pendientes','[]'))>0 then return jsonb_build_object('ok',false,'motivo','INVENTARIO_INCOMPLETO'); end if;
  -- Idempotente: sin corrida abierta no hay nada que cerrar (ni bitácora, ni anidar el resumen anterior).
  if c.inventario->>'corrida' is null then return jsonb_build_object('ok',true,'ya_terminado',true); end if;
  if coalesce((c.inventario->>'completo')::boolean,false) then
   -- Conciliación: lo vigente que no apareció en un inventario completo ya no es accesible (sin borrar evidencia).
   update platinum_internal.drive_elementos set situacion='SIN_ACCESO',situacion_desde=now(),updated_at=now()
    where conexion_id=c.id and situacion='VIGENTE' and visto_en<(c.inventario->>'inicio')::timestamptz;
   get diagnostics v_n=row_count;
  end if;
  update platinum_internal.drive_conexiones set inventario=jsonb_build_object('pendientes','[]'::jsonb,'ultima',inventario-'pendientes'-'ultima'),
   estado=case when estado='INVENTARIANDO' then 'SINCRONIZADA' else estado end,
   ultimo_inventario=case when coalesce((inventario->>'completo')::boolean,false) then now() else ultimo_inventario end,updated_at=now() where id=c.id;
  perform platinum_internal.drive_auditar('SERVICIO','INVENTARIO_FIN',c.id,null,jsonb_build_object('no_encontrados',v_n));
  return jsonb_build_object('ok',true,'no_encontrados',v_n);

 elsif p_accion='CAMBIOS' then
  -- Cada cambio ya trae la verificación de pertenencia al árbol hecha por la función de servidor.
  for x in select * from jsonb_array_elements(coalesce(p_datos->'cambios','[]')) loop
   v_file:=x->>'file_id';
   if v_file is null or v_file !~ '^[A-Za-z0-9_-]{10,200}$' then continue; end if;
   select * into e from platinum_internal.drive_elementos where conexion_id=c.id and file_id=v_file;
   if x->>'tipo'='EN_ARBOL' then
    v_res:=platinum_internal.drive_guardar_seguro(c,x->'elemento','CAMBIO');
    if v_res='RECHAZADO' then v_m:=v_m+1; continue; end if;
    v_n:=v_n+1;
    if x->'elemento'->>'tipo'='CARPETA' and (e.file_id is null or e.situacion<>'VIGENTE') then
     -- Carpeta nueva o que entró al árbol: se enumera su subárbol (inventario parcial).
     update platinum_internal.drive_conexiones set inventario=jsonb_set(inventario,'{pendientes}',coalesce(inventario->'pendientes','[]')||
      jsonb_build_array(jsonb_build_object('carpeta',v_file,'ruta',x->'elemento'->>'ruta','profundidad',(x->'elemento'->>'profundidad')::int,'token',null))) where id=c.id;
     select * into c from platinum_internal.drive_conexiones where id=c.id;
    end if;
    if e.file_id is not null and e.tipo='CARPETA' and e.ruta is distinct from platinum_internal.drive_texto(x->'elemento'->>'ruta',2000) then
     -- Carpeta renombrada o movida dentro del árbol: se actualizan las rutas lógicas de sus descendientes.
     with recursive sub as (select f.file_id,f.nombre,platinum_internal.drive_texto(x->'elemento'->>'ruta',2000) ruta,(x->'elemento'->>'profundidad')::int prof
       from platinum_internal.drive_elementos f where f.conexion_id=c.id and f.file_id=v_file
      union all select h.file_id,h.nombre,s.ruta||'/'||h.nombre,s.prof+1 from platinum_internal.drive_elementos h join sub s on h.padre_arbol=s.file_id where h.conexion_id=c.id and s.prof<59)
     update platinum_internal.drive_elementos h set ruta=sub.ruta,profundidad=sub.prof,updated_at=now() from sub where h.conexion_id=c.id and h.file_id=sub.file_id and h.file_id<>v_file;
    end if;
   elsif e.file_id is not null and x->>'tipo' in ('SIN_ACCESO','EN_PAPELERA','FUERA_DE_ARBOL') then
    if e.situacion<>x->>'tipo' then
     update platinum_internal.drive_elementos set situacion=x->>'tipo',situacion_desde=now(),
      lectura=case when lectura='EN_COLA' then 'PENDIENTE' else lectura end,updated_at=now() where conexion_id=c.id and file_id=v_file;
     update platinum_internal.drive_cola set estado='DESCARTADO',error='Ya no está disponible en el árbol autorizado',lote=null,tomado_hasta=null,updated_at=now()
      where conexion_id=c.id and file_id=v_file and estado in ('PENDIENTE','TOMADO');
     if e.tipo='CARPETA' then perform platinum_internal.drive_marcar_subarbol(c.id,v_file,x->>'tipo'); end if;
     perform platinum_internal.drive_auditar('SERVICIO','CAMBIO_SITUACION',c.id,v_file,jsonb_build_object('de',e.situacion,'a',x->>'tipo'));
     v_n:=v_n+1;
    end if;
   end if;
   -- Un archivo desconocido fuera del árbol no se guarda.
  end loop;
  -- Las carpetas que salieron del árbol dejan la frontera del inventario (no se enumeran ni bloquean la conexión).
  perform platinum_internal.drive_podar_frontera(c.id);
  if nullif(p_datos->>'cursor','') is not null then
   update platinum_internal.drive_conexiones set cursor_cambios=p_datos->>'cursor',ultimo_cambio=case when v_n>0 then now() else ultimo_cambio end,updated_at=now() where id=c.id;
  end if;
  return jsonb_build_object('ok',true,'aplicados',v_n,'rechazados',v_m,
   'pendientes',jsonb_array_length(coalesce((select inventario->'pendientes' from platinum_internal.drive_conexiones where id=c.id),'[]')),
   'frente',(select inventario->'pendientes'->0 from platinum_internal.drive_conexiones where id=c.id));

 elsif p_accion='INVENTARIO_CARPETA_PERDIDA' then
  -- Una subcarpeta de la frontera ya no se puede enumerar (revocada, movida fuera o en papelera): se marca con su subárbol
  -- y sale de la frontera; la conexión y el resto del inventario siguen. La raíz no pasa por aquí.
  v_file:=p_datos->>'carpeta';
  if v_file is null or v_file=c.carpeta_raiz then raise exception 'La carpeta raíz no se marca como perdida' using errcode='22023'; end if;
  v_res:=case when p_datos->>'situacion' in ('SIN_ACCESO','FUERA_DE_ARBOL','EN_PAPELERA') then p_datos->>'situacion' else 'SIN_ACCESO' end;
  update platinum_internal.drive_elementos set situacion=v_res,situacion_desde=now(),updated_at=now() where conexion_id=c.id and file_id=v_file and situacion='VIGENTE';
  get diagnostics v_n=row_count;
  v_m:=platinum_internal.drive_marcar_subarbol(c.id,v_file,v_res);
  v_pend:=platinum_internal.drive_podar_frontera(c.id);
  perform platinum_internal.drive_auditar('SERVICIO','CARPETA_PERDIDA',c.id,v_file,jsonb_build_object('situacion',v_res,'descendientes',v_m));
  return jsonb_build_object('ok',true,'marcados',v_n+v_m,'pendientes',jsonb_array_length(v_pend),'frente',v_pend->0);

 elsif p_accion='CURSOR_REINICIAR' then
  -- El feed de cambios rechazó el cursor (inválido o vencido): cursor nuevo e inventario completo, que recupera lo perdido.
  if nullif(p_datos->>'cursor','') is null then raise exception 'Falta el cursor nuevo' using errcode='22023'; end if;
  update platinum_internal.drive_conexiones set cursor_cambios=p_datos->>'cursor',ultimo_inventario=null,
   inventario=jsonb_build_object('corrida',p_datos->>'corrida','completo',true,'inicio',now(),'paginas',0,'elementos',0,
    'pendientes',jsonb_build_array(jsonb_build_object('carpeta',carpeta_raiz,'ruta','','profundidad',0,'token',null))),
   estado=case when estado in ('LISTA','SINCRONIZADA') then 'INVENTARIANDO' else estado end,updated_at=now()
  where id=c.id;
  perform platinum_internal.drive_auditar('SERVICIO','CURSOR_REINICIADO',c.id,null,jsonb_build_object('corrida',p_datos->>'corrida'));
  return jsonb_build_object('ok',true,'frente',(select inventario->'pendientes'->0 from platinum_internal.drive_conexiones where id=c.id));

 elsif p_accion='ARBOL' then
  -- Carpetas conocidas del árbol entre las solicitadas (caché de pertenencia para el servidor).
  return jsonb_build_object('carpetas',coalesce((select jsonb_object_agg(f.file_id,jsonb_build_object('ruta',f.ruta,'profundidad',f.profundidad))
   from platinum_internal.drive_elementos f where f.conexion_id=c.id and f.tipo='CARPETA' and f.situacion='VIGENTE'
    and f.file_id in (select jsonb_array_elements_text(coalesce(p_datos->'ids','[]')))),'{}'::jsonb),'raiz',c.carpeta_raiz);

 elsif p_accion='CONCILIAR' then
  -- Recupera eventos perdidos: lo vigente sin lectura de su versión vuelve a la cola (acotada).
  for e in select * from platinum_internal.drive_elementos k where k.conexion_id=c.id and k.situacion='VIGENTE' and k.tipo in ('ARCHIVO','WORKSPACE')
    and k.lectura in ('PENDIENTE','EN_COLA','LEIDO') and (k.version_leida is distinct from k.version)
    and not exists(select 1 from platinum_internal.drive_cola q where q.conexion_id=k.conexion_id and q.file_id=k.file_id and q.version=k.version
     and q.estado in ('PENDIENTE','TOMADO','ERROR'))
    order by k.encontrado_en limit 500 loop
   if platinum_internal.drive_encolar(c.id,e.file_id,e.version,'CONCILIACION') then v_n:=v_n+1; else exit; end if;
  end loop;
  -- Tomados cuyo plazo venció vuelven a pendientes (cuentan como intento).
  perform platinum_internal.drive_recuperar_plazos(c.id);
  -- Destinos de accesos directos que entraron o salieron del inventario.
  perform platinum_internal.drive_atajos_refrescar(c.id);
  delete from platinum_internal.drive_llamadas where created_at<now()-interval '30 days';
  update platinum_internal.drive_conexiones set ultima_conciliacion=now() where id=c.id;
  return jsonb_build_object('ok',true,'encolados',v_n);

 elsif p_accion='TOMAR' then
  if c.pausada then return jsonb_build_object('ok',true,'pausada',true,'filas','[]'::jsonb); end if;
  v_lote:=gen_random_uuid();
  perform platinum_internal.drive_recuperar_plazos(c.id);
  with t as (select q.id from platinum_internal.drive_cola q where q.conexion_id=c.id
    and q.estado='PENDIENTE' and q.proximo_intento<=now()
    -- De uno en uno, sin importar lo pedido: si una lectura tumba la función, sólo ese archivo pierde un intento.
    order by q.proximo_intento,q.id limit 1 for update skip locked)
  update platinum_internal.drive_cola q set estado='TOMADO',lote=v_lote,tomado_hasta=now()+interval '5 minutes',updated_at=now() from t where q.id=t.id;
  return jsonb_build_object('ok',true,'lote',v_lote,'filas',coalesce((select jsonb_agg(jsonb_build_object('file_id',k.file_id,'version',q.version,'version_actual',k.version,
    'mime',k.mime,'nombre',k.nombre,'ruta',k.ruta,'tipo',k.tipo,'exportar_como',k.exportar_como,'tamano',k.tamano,'sha256',k.sha256,'md5',k.md5,
    'padre_arbol',k.padre_arbol,'extension',k.extension,'intentos',q.intentos) order by q.id)
   from platinum_internal.drive_cola q join platinum_internal.drive_elementos k on k.conexion_id=q.conexion_id and k.file_id=q.file_id
   where q.lote=v_lote),'[]'::jsonb));

 elsif p_accion='RESULTADO' then
  v_file:=p_datos->>'file_id'; v_version:=(p_datos->>'version')::bigint;
  if not exists(select 1 from platinum_internal.drive_cola q where q.conexion_id=c.id and q.file_id=v_file and q.version=v_version and q.estado='TOMADO'
    and q.lote=nullif(p_datos->>'lote','')::uuid) then
   return jsonb_build_object('ok',false,'motivo','LOTE_NO_VIGENTE');
  end if;
  select * into e from platinum_internal.drive_elementos where conexion_id=c.id and file_id=v_file for update;
  if e.situacion<>'VIGENTE' or e.version<>v_version then
   update platinum_internal.drive_cola set estado='DESCARTADO',error='Versión reemplazada o fuera del árbol',updated_at=now()
    where conexion_id=c.id and file_id=v_file and version=v_version;
   return jsonb_build_object('ok',true,'descartado',true);
  end if;
  if (p_datos->>'sha256') !~ '^[a-f0-9]{64}$' then raise exception 'Huella de lectura inválida' using errcode='22023'; end if;
  if e.sha256 is not null and e.sha256<>(p_datos->>'sha256') and e.tipo='ARCHIVO' then
   raise exception 'La huella leída no coincide con la informada por Drive' using errcode='22023';
  end if;
  v_cat:=coalesce(nullif(p_datos->>'categoria',''),'PENDIENTE_CLASIFICACION');
  if not exists(select 1 from platinum_internal.drive_taxonomia where categoria=v_cat) then v_cat:='PENDIENTE_CLASIFICACION'; end if;
  -- Sólo queda vigente lo que produjo ESTA lectura (también al releer la misma versión): el upsert vuelve a marcar vigente.
  update platinum_internal.drive_extracciones set vigente=false where conexion_id=c.id and file_id=v_file and vigente;
  for x in select * from jsonb_array_elements(coalesce(p_datos->'campos','[]')) limit 400 loop
   insert into platinum_internal.drive_extracciones(conexion_id,file_id,version,sha256,campo,valor,pagina,seccion,fragmento,coordenadas,metodo,lector,confianza,validacion,validacion_detalle)
   values (c.id,v_file,v_version,p_datos->>'sha256',x->>'campo',x->'valor',(x->>'pagina')::int,platinum_internal.drive_texto(x->>'seccion',120),
    platinum_internal.drive_texto(x->>'fragmento',400),x->'coordenadas',x->>'metodo',left(coalesce(x->>'lector','?'),80),
    least(1,greatest(0,coalesce((x->>'confianza')::numeric,0))),coalesce(x->>'validacion','SIN_VALIDAR'),platinum_internal.drive_texto(x->>'validacion_detalle'))
   on conflict (conexion_id,file_id,version,campo,metodo) do update set valor=excluded.valor,pagina=excluded.pagina,seccion=excluded.seccion,fragmento=excluded.fragmento,
    coordenadas=excluded.coordenadas,lector=excluded.lector,confianza=excluded.confianza,validacion=excluded.validacion,validacion_detalle=excluded.validacion_detalle,vigente=true;
  end loop;
  update platinum_internal.drive_elementos set lectura=coalesce(nullif(p_datos->>'lectura',''),'LEIDO'),lectura_motivo=platinum_internal.drive_texto(p_datos->>'motivo'),
   version_leida=v_version,sha256_leido=p_datos->>'sha256',leido_en=case when coalesce(p_datos->>'lectura','LEIDO') in ('LEIDO','REQUIERE_VLM') then now() end,
   categoria=v_cat,clasificacion=p_datos->'clasificacion',clasificado_en=case when v_cat<>'PENDIENTE_CLASIFICACION' then now() end,
   intentos=0,updated_at=now()
  where conexion_id=c.id and file_id=v_file;
  update platinum_internal.drive_cola set estado='HECHO',error=null,updated_at=now() where conexion_id=c.id and file_id=v_file and version=v_version;
  -- El emparejamiento nunca revierte la lectura: si falla, la lectura queda guardada sin vínculos y la falla se audita.
  begin
   v_out:=platinum_internal.drive_emparejar(c.id,v_file);
  exception when others then
   v_out:=jsonb_build_object('resultado','EMPAREJAMIENTO_FALLIDO');
   perform platinum_internal.drive_auditar('SERVICIO','EMPAREJAMIENTO_FALLIDO',c.id,v_file,jsonb_build_object('sqlstate',sqlstate,'version',v_version));
  end;
  perform platinum_internal.drive_auditar('SERVICIO','PROCESO',c.id,v_file,jsonb_build_object('version',v_version,'categoria',v_cat,'lectura',coalesce(p_datos->>'lectura','LEIDO'),
   'campos',jsonb_array_length(coalesce(p_datos->'campos','[]')),'emparejamiento',v_out->>'resultado'));
  return jsonb_build_object('ok',true,'emparejamiento',v_out);

 elsif p_accion='DESCARTAR' then
  update platinum_internal.drive_cola set estado='DESCARTADO',error=platinum_internal.drive_texto(p_datos->>'motivo'),lote=null,tomado_hasta=null,updated_at=now()
   where conexion_id=c.id and file_id=p_datos->>'file_id' and version=(p_datos->>'version')::bigint and lote=nullif(p_datos->>'lote','')::uuid and estado='TOMADO';
  get diagnostics v_n=row_count;
  return jsonb_build_object('ok',v_n=1);

 elsif p_accion='ERROR' then
  v_file:=p_datos->>'file_id'; v_version:=(p_datos->>'version')::bigint;
  update platinum_internal.drive_cola q set intentos=q.intentos+1,
   estado=case when coalesce((p_datos->>'definitivo')::boolean,false) or q.intentos+1>=5 then 'ERROR' else 'PENDIENTE' end,
   proximo_intento=now()+least(interval '6 hours',make_interval(mins=>power(2,q.intentos+1)::int)),
   error=platinum_internal.drive_texto(p_datos->>'error'),lote=null,tomado_hasta=null,updated_at=now()
  where q.conexion_id=c.id and q.file_id=v_file and q.version=v_version and q.lote=nullif(p_datos->>'lote','')::uuid and q.estado='TOMADO'
  returning q.estado into v_res;
  if v_res='ERROR' then
   update platinum_internal.drive_elementos set lectura=case when coalesce(p_datos->>'lectura','')<>'' then p_datos->>'lectura' else 'ERROR' end,
    lectura_motivo=platinum_internal.drive_texto(p_datos->>'error'),intentos=intentos+1,updated_at=now() where conexion_id=c.id and file_id=v_file;
  end if;
  return jsonb_build_object('ok',v_res is not null,'estado',v_res);

 elsif p_accion='CANAL' then
  if coalesce((p_datos->>'fallo')::boolean,false) then
   -- Google rechazó el canal: se anota la hora para no reintentar (ni auditar) en cada pasada; el feed programado cubre.
   update platinum_internal.drive_conexiones set canal=coalesce(canal,'{}'::jsonb)||jsonb_build_object('fallo_en',now()),updated_at=now() where id=c.id;
   return jsonb_build_object('ok',true);
  end if;
  update platinum_internal.drive_conexiones set canal=case when p_datos ? 'canal' and p_datos->'canal'<>'null'::jsonb then
   jsonb_build_object('id',p_datos->'canal'->>'id','recurso',p_datos->'canal'->>'recurso','expira',p_datos->'canal'->>'expira',
    'token_hash',encode(sha256(convert_to(p_datos->'canal'->>'token','UTF8')),'hex')) end,updated_at=now() where id=c.id;
  return jsonb_build_object('ok',true);

 elsif p_accion='LLAMADAS' then
  -- Una entrada mal formada no tira el lote completo: se normaliza (operación desconocida → «no_permitida», método → OTRO).
  insert into platinum_internal.drive_llamadas(conexion_id,corrida,operacion,metodo,estado_http,ms,bloqueada,motivo)
  select c.id,left(p_datos->>'corrida',60),
   case when l->>'operacion' ~ '^[A-Za-z._]{3,40}$' then l->>'operacion' else 'no_permitida' end,
   case when upper(l->>'metodo') in ('GET','POST','PUT','PATCH','DELETE') then upper(l->>'metodo') else 'OTRO' end,
   case when l->>'estado' ~ '^[0-9]{1,3}$' then (l->>'estado')::int end,case when l->>'ms' ~ '^[0-9]{1,9}$' then (l->>'ms')::int end,
   coalesce((l->>'bloqueada')::boolean,false),case when l->>'motivo' ~ '^[A-Z_]{3,40}$' then l->>'motivo' end
   from jsonb_array_elements(coalesce(p_datos->'llamadas','[]')) l limit 2000;
  return jsonb_build_object('ok',true);

 elsif p_accion='COLA' then
  return jsonb_build_object('pendientes',(select count(*) from platinum_internal.drive_cola q where q.conexion_id=c.id
   and ((q.estado='PENDIENTE' and q.proximo_intento<=now()) or (q.estado='TOMADO' and q.tomado_hasta<now()))),
   'inventario',jsonb_array_length(coalesce(c.inventario->'pendientes','[]')));

 elsif p_accion='AUDITAR' then
  perform platinum_internal.drive_auditar(coalesce(p_datos->>'actor_tipo','SERVICIO'),p_datos->>'accion',c.id,p_datos->>'file_id',coalesce(p_datos->'detalle','{}'));
  return jsonb_build_object('ok',true);
 end if;
 raise exception 'Acción de servicio no reconocida' using errcode='22023';
end $$;

-- ───────────────────────── Consultas para la interfaz (con permisos) ─────────────────────────
create or replace function public.drive_panel(p_conexion uuid default null) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare v jsonb:='[]'::jsonb; c platinum_internal.drive_conexiones; v_vip boolean:=coalesce(public.app_es_vip(),false);
begin
 if (select auth.uid()) is null or not coalesce(public.app_registrado(),false) then raise exception 'Sin permiso' using errcode='42501'; end if;
 for c in select * from platinum_internal.drive_conexiones k where (p_conexion is null or k.id=p_conexion) and platinum_internal.drive_ve_conexion(k) order by k.created_at loop
  v:=v||jsonb_build_array((
   with el as (select e.* from platinum_internal.drive_elementos e where e.conexion_id=c.id and platinum_internal.drive_ve_elemento(e)),
   arch as (select * from el where tipo in ('ARCHIVO','WORKSPACE')),
   dup as (select coalesce(sha256,md5) h,count(*) n from arch where situacion='VIGENTE' and coalesce(sha256,md5) is not null group by 1 having count(*)>1),
   dupn as (select lower(nombre) nm,tamano,count(*) n from arch where situacion='VIGENTE' and coalesce(sha256,md5) is null and tamano is not null group by 1,2 having count(*)>1)
   select jsonb_build_object(
    'id',c.id,'nombre',c.nombre,'empresa',c.empresa_codigo,'obra_id',c.obra_id,'estado',c.estado,'pausada',c.pausada,
    'identidad',case when v_vip then c.identidad end,'alcance',c.alcance,'unidad_tipo',c.unidad_tipo,
    'carpeta_raiz',case when v_vip then c.carpeta_raiz end,
    'ultima_verificacion',c.ultima_verificacion,'ultimo_cambio',c.ultimo_cambio,'ultimo_inventario',c.ultimo_inventario,'ultima_conciliacion',c.ultima_conciliacion,
    'ultimo_error',c.ultimo_error,'canal_expira',c.canal->>'expira','avisos_fallo_en',c.canal->>'fallo_en','inventario_en_curso',jsonb_array_length(coalesce(c.inventario->'pendientes','[]'))>0,
    'inventario_paginas',coalesce((c.inventario->>'paginas')::int,(c.inventario->'ultima'->>'paginas')::int),
    'latencia_objetivo_seg',c.latencia_objetivo_seg,
    'latencia_actual_seg',(select extract(epoch from now()-min(q.created_at))::int from platinum_internal.drive_cola q where q.conexion_id=c.id and q.estado in ('PENDIENTE','TOMADO')),
    'cobertura',jsonb_build_object(
     'total',(select count(*) from el),'carpetas',(select count(*) from el where tipo='CARPETA'),'archivos',(select count(*) from el where tipo='ARCHIVO'),
     'workspace',(select count(*) from el where tipo='WORKSPACE'),'accesos_directos',(select count(*) from el where tipo='ACCESO_DIRECTO'),
     'bytes',(select coalesce(sum(tamano),0) from arch),
     'vacios',(select count(*) from arch where tipo='ARCHIVO' and coalesce(tamano,0)=0),
     'requieren_exportacion',(select count(*) from el where tipo='WORKSPACE'),
     'no_accesibles',(select count(*) from el where situacion<>'VIGENTE'),
     'duplicados_huella',(select coalesce(sum(n),0) from dup),'grupos_duplicados',(select count(*) from dup),
     'posibles_duplicados_nombre',(select coalesce(sum(n),0) from dupn),
     'por_mime',(select coalesce(jsonb_object_agg(mime,n),'{}') from (select mime,count(*) n from el group by 1 order by 2 desc limit 40) z),
     'por_extension',(select coalesce(jsonb_object_agg(coalesce(extension,'(sin)'),n),'{}') from (select extension,count(*) n from arch group by 1 order by 2 desc limit 40) z),
     'por_situacion',(select coalesce(jsonb_object_agg(situacion,n),'{}') from (select situacion,count(*) n from el group by 1) z),
     'por_lectura',(select coalesce(jsonb_object_agg(lectura,n),'{}') from (select lectura,count(*) n from el group by 1) z),
     'por_area',(select coalesce(jsonb_object_agg(coalesce(t.area,'SIN_LEER'),n),'{}') from (select categoria,count(*) n from arch group by 1) z
       left join platinum_internal.drive_taxonomia t on t.categoria=z.categoria),
     'por_categoria',(select coalesce(jsonb_object_agg(coalesce(categoria,'SIN_LEER'),n),'{}') from (select categoria,count(*) n from arch group by 1) z)),
    'estados',jsonb_build_object('encontrado',(select count(*) from arch),'leido',(select count(*) from arch where leido_en is not null),
     'clasificado',(select count(*) from arch where clasificado_en is not null),'identidad_validada',(select count(*) from arch where identidad_validada_en is not null),
     'periodo_validado',(select count(*) from arch where periodo_validado_en is not null),'vinculado_ficha',(select count(*) from arch where vinculado_ficha_en is not null),
     'vinculado_obligacion',(select count(*) from arch where vinculado_obligacion_en is not null),'pago_aplicado',(select count(*) from arch where pago_aplicado_en is not null),
     'cfdi_validado',(select count(*) from arch where cfdi_validado_en is not null)),
    'cola',(select coalesce(jsonb_object_agg(estado,n),'{}') from (select q.estado,count(*) n from platinum_internal.drive_cola q where q.conexion_id=c.id
       and (q.estado in ('PENDIENTE','TOMADO','ERROR') or q.updated_at>now()-interval '24 hours') group by 1) z),
    'propuestas',(select count(*) from platinum_internal.drive_propuestas p join el on el.file_id=p.file_id where p.conexion_id=c.id and p.estado='PENDIENTE'),
    'vinculos',(select coalesce(jsonb_object_agg(relacion,n),'{}') from (select a.relacion,count(*) n from platinum_internal.drive_asociaciones a join el on el.file_id=a.file_id
       where a.conexion_id=c.id and a.estado='VIGENTE' group by 1) z),
    'llamadas_24h',case when v_vip then (select coalesce(jsonb_object_agg(operacion,n),'{}') from (select l.operacion,count(*) n from platinum_internal.drive_llamadas l
       where l.conexion_id=c.id and l.created_at>now()-interval '24 hours' group by 1) z) end,
    -- Operaciones distintas de lectura que llegaron a Drive (debe ser 0) e intentos que la lista cerrada bloqueó antes de la red.
    'escrituras_24h',case when v_vip then (select count(*) from platinum_internal.drive_llamadas l where l.conexion_id=c.id and l.created_at>now()-interval '24 hours'
       and not l.bloqueada and (l.metodo<>'GET' and l.operacion not in ('changes.watch','channels.stop','oauth.token')
        or l.operacion not in ('files.get','files.get.media','files.list','files.export','changes.getStartPageToken','changes.list','drives.get','about.get','changes.watch','channels.stop','oauth.token'))) end,
    'bloqueadas_24h',case when v_vip then (select count(*) from platinum_internal.drive_llamadas l where l.conexion_id=c.id and l.created_at>now()-interval '24 hours' and l.bloqueada) end,
    'emparejamientos_fallidos_7d',case when v_vip then (select count(*) from platinum_internal.drive_auditoria d where d.conexion_id=c.id and d.accion='EMPAREJAMIENTO_FALLIDO'
       and d.created_at>now()-interval '7 days') end)));
  perform platinum_internal.drive_auditar('USUARIO','CONSULTA_PANEL',c.id,null,'{}');
 end loop;
 return jsonb_build_object('conexiones',v,'taxonomia',(select jsonb_agg(to_jsonb(t) order by t.orden) from platinum_internal.drive_taxonomia t),
  'puede_administrar',v_vip,'puede_escribir',coalesce(public.app_puede_escribir(),false));
end $$;

create or replace function public.drive_elementos_listar(p_conexion uuid,p_filtros jsonb default '{}'::jsonb,p_limite int default 50,p_despues text default null)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare c platinum_internal.drive_conexiones; v_lim int:=least(200,greatest(1,coalesce(p_limite,50))); v_rows jsonb; v_q text:=nullif(trim(p_filtros->>'texto'),'');
 v_ruta text; v_file text;
begin
 select * into c from platinum_internal.drive_conexiones where id=p_conexion;
 if not found or not platinum_internal.drive_ve_conexion(c) then raise exception 'Sin permiso' using errcode='42501'; end if;
 if p_despues is not null then v_ruta:=split_part(p_despues,E'\x1f',1); v_file:=split_part(p_despues,E'\x1f',2); end if;
 select coalesce(jsonb_agg(z order by z->>'ruta',z->>'file_id'),'[]') into v_rows from (
  select jsonb_build_object('file_id',e.file_id,'ruta',e.ruta,'nombre',e.nombre,'mime',e.mime,'extension',e.extension,'tamano',e.tamano,'version',e.version,
   'modificado',e.modificado,'tipo',e.tipo,'situacion',e.situacion,'lectura',e.lectura,'lectura_motivo',e.lectura_motivo,'categoria',e.categoria,'area',t.area,
   'enlace',e.enlace,'estados',jsonb_build_object('leido',e.leido_en is not null,'clasificado',e.clasificado_en is not null,'identidad',e.identidad_validada_en is not null,
    'periodo',e.periodo_validado_en is not null,'ficha',e.vinculado_ficha_en is not null,'obligacion',e.vinculado_obligacion_en is not null,
    'pago',e.pago_aplicado_en is not null,'cfdi',e.cfdi_validado_en is not null),
   'vinculos',(select count(*) from platinum_internal.drive_asociaciones a where a.conexion_id=e.conexion_id and a.file_id=e.file_id and a.estado='VIGENTE'),
   'propuestas',(select count(*) from platinum_internal.drive_propuestas p where p.conexion_id=e.conexion_id and p.file_id=e.file_id and p.estado='PENDIENTE')) z
  from platinum_internal.drive_elementos e left join platinum_internal.drive_taxonomia t on t.categoria=e.categoria
  where e.conexion_id=c.id and platinum_internal.drive_ve_elemento(e)
   and (p_filtros->>'area' is null or t.area=p_filtros->>'area' or (p_filtros->>'area'='SIN_LEER' and e.categoria is null and e.tipo in ('ARCHIVO','WORKSPACE')))
   and (p_filtros->>'categoria' is null or e.categoria=p_filtros->>'categoria')
   and (p_filtros->>'lectura' is null or e.lectura=p_filtros->>'lectura')
   and (p_filtros->>'situacion' is null or e.situacion=p_filtros->>'situacion')
   and (p_filtros->>'tipo' is null or e.tipo=p_filtros->>'tipo')
   and (coalesce((p_filtros->>'con_propuestas')::boolean,false)=false or exists(select 1 from platinum_internal.drive_propuestas p where p.conexion_id=e.conexion_id and p.file_id=e.file_id and p.estado='PENDIENTE'))
   and (v_q is null or e.nombre ilike '%'||v_q||'%' or e.ruta ilike '%'||v_q||'%')
   and (p_despues is null or (e.ruta,e.file_id)>(v_ruta,v_file))
  order by e.ruta,e.file_id limit v_lim) s;
 -- Quién consultó qué: filtros (la búsqueda de texto acotada) y cuántas filas recibió.
 perform platinum_internal.drive_auditar('USUARIO','CONSULTA_LISTA',c.id,null,jsonb_build_object(
  'filtros',jsonb_strip_nulls(jsonb_build_object('texto',left(v_q,60),'area',p_filtros->>'area','categoria',p_filtros->>'categoria','lectura',p_filtros->>'lectura',
   'situacion',p_filtros->>'situacion','tipo',p_filtros->>'tipo','con_propuestas',p_filtros->'con_propuestas')),
  'pagina',p_despues is not null,'filas',jsonb_array_length(v_rows)));
 return jsonb_build_object('filas',v_rows,'siguiente',case when jsonb_array_length(v_rows)=v_lim then
  (v_rows->(v_lim-1)->>'ruta')||E'\x1f'||(v_rows->(v_lim-1)->>'file_id') end);
end $$;

create or replace function public.drive_elemento_detalle(p_conexion uuid,p_file text) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare e platinum_internal.drive_elementos; v_vip boolean:=coalesce(public.app_es_vip(),false);
begin
 -- Misma regla que el panel, la lista y las operaciones: primero la conexión, después el elemento.
 if not exists(select 1 from platinum_internal.drive_conexiones k where k.id=p_conexion and platinum_internal.drive_ve_conexion(k)) then
  raise exception 'Sin permiso o elemento inexistente' using errcode='42501';
 end if;
 select * into e from platinum_internal.drive_elementos where conexion_id=p_conexion and file_id=p_file;
 if not found or not platinum_internal.drive_ve_elemento(e) then raise exception 'Sin permiso o elemento inexistente' using errcode='42501'; end if;
 perform platinum_internal.drive_auditar('USUARIO','CONSULTA_ELEMENTO',p_conexion,p_file,'{}');
 return jsonb_build_object(
  -- Identificadores de la raíz, de padres y de destinos de atajos (pueden estar fuera del árbol): sólo para VIP.
  'elemento',case when v_vip then to_jsonb(e)-'ctx_obra'-'ctx_empresa'-'ctx_registro_patronal'
   else to_jsonb(e)-'ctx_obra'-'ctx_empresa'-'ctx_registro_patronal'-'padres'-'padre_arbol'-'acceso_directo_destino'-'unidad_id' end,
  'taxonomia',(select to_jsonb(t) from platinum_internal.drive_taxonomia t where t.categoria=e.categoria),
  'extracciones',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'campo',x.campo,'valor',x.valor,'pagina',x.pagina,'seccion',x.seccion,'fragmento',x.fragmento,
    'coordenadas',x.coordenadas,'metodo',x.metodo,'lector',x.lector,'confianza',x.confianza,'validacion',x.validacion,'validacion_detalle',x.validacion_detalle,
    'version',x.version,'sha256',x.sha256) order by x.campo) from platinum_internal.drive_extracciones x where x.conexion_id=p_conexion and x.file_id=p_file and x.vigente),'[]'),
  'asociaciones',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'nivel',a.nivel,'relacion',a.relacion,'criterio',a.criterio,'confianza',a.confianza,'estado',a.estado,
    'trabajador_id',a.trabajador_id,'trabajador',case when w.id is not null then concat_ws(' ',w.primer_apellido,w.segundo_apellido,w.nombres) end,'no_trab',w.no_trab,
    'obra_id',a.obra_id,'obra',o.nombre,'empresa',a.empresa_codigo,'registro_patronal',a.registro_patronal,'documento_id',a.documento_id,'pagos',cardinality(a.pago_ids),
    'obligacion_id',a.obligacion_id,'periodo_desde',a.periodo_desde,'periodo_hasta',a.periodo_hasta,'candidatos',jsonb_array_length(coalesce(a.candidatos,'[]')),
    -- Fichas candidatas que el usuario puede ver (para elegir en un vínculo ambiguo); las de otros centros no se muestran.
    'fichas_candidatas',case when a.estado='PROPUESTA' then (select coalesce(jsonb_agg(jsonb_build_object('id',w2.id,'nombre',concat_ws(' ',w2.primer_apellido,w2.segundo_apellido,w2.nombres),
      'no_trab',w2.no_trab,'obra',o2.nombre) order by w2.no_trab),'[]') from jsonb_array_elements_text(coalesce(a.candidatos,'[]')) k
      join public.trabajadores w2 on w2.id::text=k.value left join public.obras o2 on o2.id=w2.obra_id where coalesce(public.app_ve_obra(w2.obra_id),false)) end,
    'nota',a.nota,'creado',a.created_at,'cerrado',a.cerrado_en,'motivo_cierre',a.motivo_cierre) order by a.created_at)
   from platinum_internal.drive_asociaciones a left join public.trabajadores w on w.id=a.trabajador_id left join public.obras o on o.id=a.obra_id
   where a.conexion_id=p_conexion and a.file_id=p_file and (a.obra_id is null or coalesce(public.app_ve_obra(a.obra_id),false))),'[]'),
  -- Vínculo ambiguo: quien no es VIP sólo ve las fichas candidatas de sus centros y no las huellas ni el UUID de otras fichas.
  'propuestas',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'tipo',p.tipo,'destino',p.destino,
    'valor_platinum',case when v_vip or p.tipo<>'VINCULO_AMBIGUO' then p.valor_platinum
     when jsonb_typeof(p.valor_platinum)='array' then (select coalesce(jsonb_agg(k.value),'[]'::jsonb) from jsonb_array_elements(p.valor_platinum) k
      join public.trabajadores w3 on w3.id::text=k.value#>>'{}' where coalesce(public.app_ve_obra(w3.obra_id),false)) end,
    'valor_drive',case when v_vip or p.tipo<>'VINCULO_AMBIGUO' or jsonb_typeof(p.valor_drive)<>'object' then p.valor_drive
     else p.valor_drive-'huella_documento'-'huella_pago'-'uuid'-'documentos'-'pagos'-'candidatos' end,
    'detalle',p.detalle,'estado',p.estado,'evidencia',p.evidencia,'version',p.version,'creada',p.created_at,'nota',p.nota) order by p.created_at)
   from platinum_internal.drive_propuestas p where p.conexion_id=p_conexion and p.file_id=p_file and (p.obra_id is null or coalesce(public.app_ve_obra(p.obra_id),false))),'[]'),
  -- Bitácora: quien no es VIP sólo ve las de centros y fichas que puede ver, y sin listas de candidatos ni identificadores.
  'reparaciones',coalesce((select jsonb_agg(jsonb_build_object('fuente',r.fuente,'motivo',r.motivo,'fecha',r.created_at,
    'anterior',case when v_vip then r.vinculo_anterior when r.vinculo_anterior is not null then jsonb_strip_nulls(jsonb_build_object('nivel',r.vinculo_anterior->>'nivel',
     'relacion',r.vinculo_anterior->>'relacion','criterio',r.vinculo_anterior->>'criterio','estado',r.vinculo_anterior->>'estado','registro_patronal',r.vinculo_anterior->>'registro_patronal')) end,
    'nuevo',case when v_vip then r.vinculo_nuevo when r.vinculo_nuevo is not null then jsonb_strip_nulls(jsonb_build_object('nivel',r.vinculo_nuevo->>'nivel',
     'relacion',r.vinculo_nuevo->>'relacion','criterio',r.vinculo_nuevo->>'criterio','estado',r.vinculo_nuevo->>'estado','registro_patronal',r.vinculo_nuevo->>'registro_patronal')) end) order by r.id)
   from platinum_internal.drive_reparaciones r where r.conexion_id=p_conexion and r.file_id=p_file and (v_vip or (
    (r.vinculo_anterior->>'obra_id' is null or coalesce(public.app_ve_obra((r.vinculo_anterior->>'obra_id')::uuid),false))
    and (r.vinculo_nuevo->>'obra_id' is null or coalesce(public.app_ve_obra((r.vinculo_nuevo->>'obra_id')::uuid),false))
    and (r.vinculo_anterior->>'trabajador_id' is null or exists(select 1 from public.trabajadores w where w.id=(r.vinculo_anterior->>'trabajador_id')::uuid and coalesce(public.app_ve_obra(w.obra_id),false)))
    and (r.vinculo_nuevo->>'trabajador_id' is null or exists(select 1 from public.trabajadores w where w.id=(r.vinculo_nuevo->>'trabajador_id')::uuid and coalesce(public.app_ve_obra(w.obra_id),false)))))),'[]'),
  'cola',coalesce((select jsonb_agg(jsonb_build_object('version',q.version,'estado',q.estado,'intentos',q.intentos,'error',q.error,'proximo',q.proximo_intento) order by q.id desc)
   from platinum_internal.drive_cola q where q.conexion_id=p_conexion and q.file_id=p_file),'[]'));
end $$;

-- Operaciones de la interfaz: nunca escriben en Drive ni en datos de nómina/pagos.
create or replace function public.drive_operar(p_conexion uuid,p_accion text,p_datos jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare c platinum_internal.drive_conexiones; e platinum_internal.drive_elementos; a platinum_internal.drive_asociaciones; v_n int; v_id uuid; v_trab uuid; w record; r platinum_internal.drive_asociaciones;
begin
 select * into c from platinum_internal.drive_conexiones where id=p_conexion for update;
 if not found or not platinum_internal.drive_ve_conexion(c) then raise exception 'Sin permiso' using errcode='42501'; end if;
 if p_accion in ('PAUSAR','REANUDAR','AUTORIZAR_SINCRONIZACION','AUTORIZAR_VERIFICACION') then
  if not (coalesce(public.app_es_vip(),false) and coalesce(public.app_registrado(),false)) then raise exception 'Sólo un administrador puede operar la conexión' using errcode='42501'; end if;
  if p_accion in ('PAUSAR','REANUDAR') then
   update platinum_internal.drive_conexiones set pausada=(p_accion='PAUSAR'),updated_at=now() where id=c.id;
  end if;
  if p_accion='AUTORIZAR_SINCRONIZACION' and c.pausada then
   raise exception 'La conexión está en pausa: reanúdala para sincronizar' using errcode='55000';
  end if;
  perform platinum_internal.drive_auditar('USUARIO',p_accion,c.id,null,'{}');
  return jsonb_build_object('ok',true);
 end if;
 if not coalesce(public.app_puede_escribir(),false) then raise exception 'Sin permiso de escritura' using errcode='42501'; end if;
 if p_accion='REINTENTAR' then
  select * into e from platinum_internal.drive_elementos where conexion_id=c.id and file_id=p_datos->>'file_id' for update;
  if not found or not platinum_internal.drive_ve_elemento(e) then raise exception 'Sin permiso' using errcode='42501'; end if;
  if e.situacion<>'VIGENTE' or e.tipo not in ('ARCHIVO','WORKSPACE') or e.lectura in ('FUERA_DE_ALCANCE','NO_LEIBLE') then
   return jsonb_build_object('ok',false,'motivo','El elemento no se puede leer desde la carpeta autorizada');
  end if;
  update platinum_internal.drive_cola set estado='PENDIENTE',intentos=0,proximo_intento=now(),error=null,lote=null,tomado_hasta=null,updated_at=now()
   where conexion_id=c.id and file_id=e.file_id and version=e.version and estado in ('ERROR','HECHO','DESCARTADO');
  if not found then perform platinum_internal.drive_encolar(c.id,e.file_id,e.version,'REINTENTO_MANUAL'); end if;
  update platinum_internal.drive_elementos set lectura='EN_COLA',updated_at=now() where conexion_id=c.id and file_id=e.file_id;
  perform platinum_internal.drive_auditar('USUARIO','REINTENTO',c.id,e.file_id,'{}');
  return jsonb_build_object('ok',true);
 elsif p_accion in ('REVISAR_PROPUESTA','DESCARTAR_PROPUESTA') then
  update platinum_internal.drive_propuestas p set estado=case when p_accion='REVISAR_PROPUESTA' then 'REVISADA' else 'DESCARTADA' end,revisada_por=(select auth.uid()),
   revisada_en=now(),nota=platinum_internal.drive_texto(p_datos->>'nota') where p.id=(p_datos->>'id')::uuid and p.conexion_id=c.id and p.estado='PENDIENTE'
   and exists(select 1 from platinum_internal.drive_elementos k where k.conexion_id=p.conexion_id and k.file_id=p.file_id and platinum_internal.drive_ve_elemento(k))
   and (p.obra_id is null or coalesce(public.app_ve_obra(p.obra_id),false));
  get diagnostics v_n=row_count;
  if v_n=0 then raise exception 'Propuesta inexistente o ya revisada' using errcode='22023'; end if;
  perform platinum_internal.drive_auditar('USUARIO',p_accion,c.id,null,jsonb_build_object('propuesta',p_datos->>'id'));
  return jsonb_build_object('ok',true);
 elsif p_accion='ELEGIR_CANDIDATO' then
  -- Vínculo ambiguo: la persona autorizada elige la ficha; sólo cambia el vínculo con Drive.
  select * into a from platinum_internal.drive_asociaciones where id=(p_datos->>'asociacion')::uuid and conexion_id=c.id and estado='PROPUESTA' for update;
  if not found then raise exception 'Vínculo propuesto inexistente' using errcode='22023'; end if;
  select * into e from platinum_internal.drive_elementos where conexion_id=c.id and file_id=a.file_id;
  v_trab:=(p_datos->>'trabajador_id')::uuid;
  if not platinum_internal.drive_ve_elemento(e) or not (a.candidatos @> to_jsonb(array[v_trab::text])) then raise exception 'Candidato no válido' using errcode='22023'; end if;
  select w0.id,w0.obra_id into w from public.trabajadores w0 where w0.id=v_trab;
  if not coalesce(public.app_ve_obra(w.obra_id),false) then raise exception 'Sin permiso sobre la ficha' using errcode='42501'; end if;
  -- Un documento personal tiene una sola persona: si ya se eligió otra ficha para este contenido, no se elige una segunda.
  if exists(select 1 from platinum_internal.drive_asociaciones x where x.conexion_id=c.id and x.file_id=a.file_id and x.sha256 is not distinct from a.sha256
    and x.nivel='TRABAJADOR' and x.estado='VIGENTE' and x.criterio='MANUAL' and x.trabajador_id is distinct from v_trab) then
   raise exception 'Ya se eligió otra ficha para este archivo' using errcode='22023';
  end if;
  update platinum_internal.drive_asociaciones set estado='DESCARTADA',cerrado_en=now(),motivo_cierre='Resuelto por una persona autorizada' where id=a.id;
  v_id:=platinum_internal.drive_asociar(c.id,a.file_id,a.sha256,'TRABAJADOR',a.relacion,'MANUAL',1,'VIGENTE',v_trab,w.obra_id,c.empresa_codigo,null,a.documento_id,a.pago_ids,null,
   a.periodo_desde,a.periodo_hasta,null,platinum_internal.drive_texto(p_datos->>'nota'));
  insert into platinum_internal.drive_reparaciones(conexion_id,file_id,asociacion_id,fuente,vinculo_anterior,vinculo_nuevo,motivo,actor,clave)
  values (c.id,a.file_id,v_id,'USUARIO',jsonb_strip_nulls(to_jsonb(a)-'clave'),jsonb_build_object('trabajador_id',v_trab,'nivel','TRABAJADOR'),
   coalesce(platinum_internal.drive_texto(p_datos->>'nota'),'Elección de ficha en vínculo ambiguo'),(select auth.uid()),'MANUAL:'||a.id)
  on conflict (clave) do nothing;
  -- Las demás propuestas de persona del mismo contenido quedan resueltas por esta elección (con su reparación).
  for r in select * from platinum_internal.drive_asociaciones x where x.conexion_id=c.id and x.file_id=a.file_id and x.sha256 is not distinct from a.sha256
    and x.nivel='TRABAJADOR' and x.estado='PROPUESTA' and x.id<>a.id loop
   update platinum_internal.drive_asociaciones set estado='DESCARTADA',cerrado_en=now(),motivo_cierre='Resuelto por una persona autorizada' where id=r.id;
   insert into platinum_internal.drive_reparaciones(conexion_id,file_id,asociacion_id,fuente,vinculo_anterior,vinculo_nuevo,motivo,actor,clave)
   values (c.id,a.file_id,v_id,'USUARIO',jsonb_strip_nulls(to_jsonb(r)-'clave'),jsonb_build_object('trabajador_id',v_trab,'nivel','TRABAJADOR'),
    'Propuesta resuelta por la elección de ficha',(select auth.uid()),'MANUAL:'||r.id)
   on conflict (clave) do nothing;
  end loop;
  update platinum_internal.drive_propuestas set estado='REVISADA',revisada_por=(select auth.uid()),revisada_en=now()
   where conexion_id=c.id and file_id=a.file_id and tipo='VINCULO_AMBIGUO' and estado='PENDIENTE';
  update platinum_internal.drive_elementos set vinculado_ficha_en=now(),updated_at=now() where conexion_id=c.id and file_id=a.file_id;
  perform platinum_internal.drive_recalcular_contexto(c.id,a.file_id);
  perform platinum_internal.drive_auditar('USUARIO','ELEGIR_CANDIDATO',c.id,a.file_id,jsonb_build_object('asociacion',v_id));
  return jsonb_build_object('ok',true,'asociacion',v_id);
 end if;
 raise exception 'Acción no reconocida' using errcode='22023';
end $$;

-- Disparo programado (pg_cron): conexiones activas y no pausadas; firma con el secreto de la conexión.
create or replace function platinum_internal.drive_programar(p_url text) returns int
language plpgsql security definer set search_path='' as $$
declare c record; n int:=0; v_ts text;
begin
 -- Sólo invoca cuando hay trabajo (cola o inventario pendiente) o vence un tercio de la latencia objetivo: no hay sondeo que descargue de nuevo.
 for c in select * from platinum_internal.drive_conexiones k where not k.pausada and (k.bloqueo_hasta is null or k.bloqueo_hasta<now()) and (
   -- Sin autorización: se vuelve a comprobar cada 6 horas (o al pulsar «Verificar acceso»).
   (k.estado in ('SIN_AUTORIZACION','SIN_ACCESO','ERROR') and (k.ultima_verificacion is null or k.ultima_verificacion<now()-interval '6 hours'))
   or k.estado in ('LISTA','INVENTARIANDO','SINCRONIZADA') and (k.estado<>'SINCRONIZADA' or k.ultima_conciliacion is null or k.ultima_conciliacion<now()-make_interval(secs=>greatest(60,k.latencia_objetivo_seg/3))
    or jsonb_array_length(coalesce(k.inventario->'pendientes','[]'))>0
    or exists(select 1 from platinum_internal.drive_cola q where q.conexion_id=k.id and q.estado='PENDIENTE' and q.proximo_intento<=now()))) loop
  v_ts:=floor(extract(epoch from now()))::bigint::text;
  execute 'select net.http_post(url:=$1,body:=$2,headers:=$3,timeout_milliseconds:=5000)'
   using p_url,jsonb_build_object('accion','TICK','conexion',c.id,'ts',v_ts,'firma',encode(sha256(convert_to(c.tick_secreto||':'||v_ts,'UTF8')),'hex')),
    '{"Content-Type":"application/json"}'::jsonb;
  n:=n+1;
 end loop;
 return n;
end $$;

revoke all on function platinum_internal.drive_ve(uuid,text),platinum_internal.drive_ve_elemento(platinum_internal.drive_elementos),
 platinum_internal.drive_ve_conexion(platinum_internal.drive_conexiones),platinum_internal.drive_texto(text,int),
 platinum_internal.drive_auditar(text,text,uuid,text,jsonb),platinum_internal.drive_campo(uuid,text,text),platinum_internal.drive_evidencia(uuid,text,text[]),
 platinum_internal.drive_encolar(uuid,text,bigint,text),platinum_internal.drive_marcar_subarbol(uuid,text,text),
 platinum_internal.drive_guardar_elemento(platinum_internal.drive_conexiones,jsonb,text),platinum_internal.drive_guardar_seguro(platinum_internal.drive_conexiones,jsonb,text),
 platinum_internal.drive_asociar(uuid,text,text,text,text,text,numeric,text,uuid,uuid,text,text,uuid,uuid[],uuid,date,date,jsonb,text),
 platinum_internal.drive_proponer(uuid,text,bigint,text,text,uuid,uuid,jsonb,jsonb,bigint[],text),
 platinum_internal.drive_emparejar(uuid,text),platinum_internal.drive_programar(text),platinum_internal.drive_auditoria_inmutable(),
 platinum_internal.drive_recuperar_plazos(uuid),platinum_internal.drive_podar_frontera(uuid),platinum_internal.drive_atajos_refrescar(uuid,text),
 platinum_internal.drive_recalcular_contexto(uuid,text)
 from public,anon,authenticated;
-- Las políticas RLS evalúan estas funciones con el rol de la sesión.
grant execute on function platinum_internal.drive_ve(uuid,text),platinum_internal.drive_ve_elemento(platinum_internal.drive_elementos),
 platinum_internal.drive_ve_conexion(platinum_internal.drive_conexiones) to authenticated;
revoke all on function public.drive_servicio(text,jsonb) from public,anon,authenticated;
grant execute on function public.drive_servicio(text,jsonb) to service_role;
revoke all on function public.drive_panel(uuid),public.drive_elementos_listar(uuid,jsonb,int,text),public.drive_elemento_detalle(uuid,text),
 public.drive_operar(uuid,text,jsonb) from public,anon;
grant execute on function public.drive_panel(uuid),public.drive_elementos_listar(uuid,jsonb,int,text),public.drive_elemento_detalle(uuid,text),
 public.drive_operar(uuid,text,jsonb) to authenticated;
