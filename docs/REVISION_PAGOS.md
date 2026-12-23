# Revisión de pagos y cheques

La nómina ordinaria conserva un pago pendiente hasta registrar el comprobante. No tener cuenta no genera un cheque automáticamente. Sólo los finiquitos conservan el cheque por defecto y la excepción autorizada de transferencia.

1. Preparar el cierre, importar NOI, conciliar y autorizar su versión. Las diferencias o fuentes modificadas bloquean la creación y expedición.
2. Importar transferencias globales e individuales, incluidos otros bancos. Un rechazo no es pago; un parcial requiere conciliar el saldo, no un cheque completo.
3. Desde el sábado a las 12:00 de Ciudad de México, entrar a **Centro de control → Revisión de pagos del sábado**. También hay un acceso desde cada cierre.
4. Elegir la semana y revisar la lista. El sistema distingue transferencia registrada, cheque expedido, entrega pendiente, cheque sin expedir, falta de NOI y falta de autorización.
5. Seleccionar los candidatos elegibles, escribir el motivo y confirmar dos veces. Sólo se crean pendientes: número, consecutivo, expedición y entrega continúan en Cheques.
6. Si aparece una transferencia después de confirmar el lote, la expedición se bloquea para evitar pagar dos veces.

El aviso programado nunca crea cheques. La hora se valida en el servidor con zona `America/Mexico_City`; no depende del reloj del equipo. La revisión histórica requiere administración.

La opción **Retirar automáticos anteriores** sólo admite nóminas automáticas pendientes sin número, consecutivo ni aplicaciones. Requiere permiso y confirmación; conserva papelera y auditoría. No retira finiquitos, cheques manuales, foliados ni lotes ya confirmados. No elimina pagos, CFDI ni datos del personal.

**Eliminar y cancelar son distintos.** Si la captura nunca se llenó (sin número, consecutivo, entrega, aplicación ni pago exitoso), se retira del listado operativo con motivo y queda su auditoría; la obligación sigue pendiente y puede volver a atenderse. Un cheque con número o consecutivo no se elimina: se cancela, sin reponer o con reposición, y conserva sus folios. Tener un importe calculado no equivale a haber llenado un cheque físico. Los recibos ordinarios tampoco implican que deba existir un cheque.

## Verificación reproducible

Los contratos de interfaz se ejecutan en una máquina virtual de JavaScript, sin navegador. Las pruebas PostgreSQL usan una base aislada con personas ficticias; incluyen permisos, empresas, horario, idempotencia, estados de pago y retirada atómica. Sus migraciones se distribuyen por canal privado y no se publican en el repositorio. Las pruebas públicas indican expresamente si ese paquete no está presente.

Las fórmulas del motor, importes aprobados y constraints existentes no se modifican. El corte del sábado es una regla operativa interna, no un plazo legal.

## Flujo de cheques (07/12/2026)

- **Obligación primero.** Cada cheque nuevo queda ligado a su obligación de pago (`obligacion_id`); como máximo existe un cheque activo por obligación, y una obligación cubierta por una transferencia exitosa no puede tener además un cheque activo. La identidad es el identificador persistente del trabajador, nunca el nombre visible.
- **Prerregistro.** Desde el jueves 00:00 (Ciudad de México, validado en el servidor) se puede consultar, por centro, semana y trabajador, quién tiene nómina sin pago bancario exitoso y prerregistrar que cobrará por cheque. El prerregistro no crea cheques: distingue importe provisional e importe confirmado y se convierte en cheque pendiente en la revisión del sábado. Si después se importa una transferencia que cubre la obligación, el prerregistro queda cubierto y el cheque pendiente sin folios se sustituye por la ruta financiera única, con evidencia.
- **Creación controlada.** El cheque manual se crea desde el asistente: se elige el trabajador por número y CURP enmascarada, se revisa un resumen (centro, contratista, semana, periodo, concepto, importe autorizado, obligación y evidencia) y se confirma con motivo. El importe sale sólo de la fuente autorizada (obligación con NOI o recibo); la corrección manual de importe sigue en su flujo auditado. Reintentar o confirmar dos veces devuelve el mismo cheque.
- **Estados.** PENDIENTE → EXPEDIDO (al guardar número y consecutivo, uno por uno o en lote con «Expedir varios…»; en la misma operación valida el neto contra NOI o recibo y registra la aplicación del pago) → ENTREGADO («Marcar entregado», «Entregar varios…» o la reunión de entrega). Desde el 15/12/2026 capturar los folios de un pendiente es expedirlo. Los folios son únicos por centro, incluidos cheques en papelera, anulados y folios sustituidos.
- **Cancelación.** Dos acciones: cancelar sin reponer, o cancelar y crear reposición (misma obligación, trabajador, centro, semana, periodo, concepto e importe; ligada al original). Es atómica e idempotente; no se repone si la obligación ya está pagada por banco o por un cheque liquidado.
- **Listado.** La gestión de cheques consulta al servidor con filtros combinables (año, semana, centro, contratista, trabajador, estatus, concepto, origen, respaldo bancario, sin folio), paginación y conteos con los mismos filtros; cada acción muestra por qué está permitida o bloqueada.
- **Escrituras.** Las altas y cambios de cheques sólo ocurren por las operaciones autorizadas del servidor; una escritura directa desde el navegador se rechaza.
