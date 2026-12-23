-- Formatos de Recursos Humanos (RH-RES-01 a RH-RES-07) dentro de Actas: se agregan los tipos de documento que antes no
-- existían. No cambia ninguna fila ni las políticas de acceso; el contenido de cada formato vive en actas.detalle.
alter table public.actas drop constraint if exists actas_tipo_check;
alter table public.actas add constraint actas_tipo_check check (tipo in (
  'ACTA ADMINISTRATIVA','AMONESTACION ESCRITA','LLAMADA DE ATENCION','SUSPENSION',
  'REPORTE DE FALTAS','SOLICITUD DE ACLARACION','AVISO DE RESCISION','CEDULA DE FINIQUITO','ENTREGA DE BIENES','CONTROL DE EXPEDIENTE'));
