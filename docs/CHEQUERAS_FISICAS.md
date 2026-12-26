# Liberación y legajos por chequera física

En **Cheques → Chequeras de 50 · liberación y legajos**, o en **Documentos → Chequeras físicas**, selecciona las casillas de los bloques que necesites: 1–50, 51–100 y así sucesivamente. El bloque se determina por el consecutivo, conservando sus ceros en los archivos; no por el número bancario ni la semana.

1. Selecciona uno o varios bloques del centro abierto.
2. Pulsa **Revisar selección y recibos** para ver los trabajadores, importes y fechas. Si hay varios PDF diferentes de una persona en esa semana, elige el correcto.
3. Descarga **Liberación Excel**, **Legajos PDF** o **Ambos archivos (ZIP)**.

El Excel contiene **CHEQUES**, **CANCELADOS** y un resumen de **BLOQUES**. Los cancelados físicos, incluso los archivados en papelera por error de captura, se informan aparte y nunca suman al importe a liberar ni generan legajos. Las capturas eliminadas sin cheque físico quedan fuera. Por defecto se incluyen expedidos; los entregados requieren activar **Incluir entregados para reimpresión**. Los pendientes sin expedir quedan fuera.

Los dos archivos conservan el mismo orden ascendente de consecutivo. En el PDF, cada trabajador lleva primero todas las páginas de su recibo original de esa semana. Si el cheque es de finiquito, sigue el documento que corresponde al motivo de la baja ligada a ese cheque, con el importe del cheque: carta de renuncia y recibo de finiquito para una renuncia voluntaria, o convenio de terminación para término de contrato u obra y mutuo acuerdo. Con cualquier otro motivo, con indemnización o sin un motivo ligado, el legajo queda pendiente y su documento se imprime desde **Ver baja y finiquito**. Los documentos de separación usan el texto del generador individual y la fecha del domingo correspondiente al calendario de la obra: por ejemplo, S14 del calendario que inicia el 30 de marzo de 2026 termina el 5 de julio y S31 termina el 1 de noviembre. No se usa la fecha actual ni la baja vigente de otra relación laboral.

Se comprueban identidad, periodo, importe, emisor cuando está disponible y huella. La previa muestra legajos completos disponibles y pendientes por motivo. Cada legajo se construye por separado: un recibo faltante o un documento de separación fallido omite sólo ese legajo entero. El PDF parcial conserva consecutivos y huecos; nunca añade páginas sueltas. La liberación Excel conserva todos los cheques elegibles de la selección, con el control documental separado en LEGAJOS. Folios o consecutivos activos duplicados impiden generar archivos hasta revisar las capturas.

Generar documentos no cambia estados de cheques, pagos, cierres, personal ni reuniones. Tampoco libera pagos en el banco ni registra la entrega física. Se vuelven a consultar los cheques antes de descargar para detectar cambios concurrentes.

La generación exige confirmar los disponibles. Un CSV separado enumera incluidos, omitidos, motivos y páginas; el ZIP lo contiene junto al Excel y al PDF. El botón de control permite descargarlo otra vez. Las casillas por persona y «Seleccionar sólo pendientes del último archivo» permiten completar la entrega sin repetir los anteriores. El nombre del PDF indica PARCIAL cuando no contiene todos los elegibles.

Antes de descargar se releen cheques, fichas y originales incluidos. Los cambios documentales se vuelven a preparar individualmente; un cambio físico de cheque o una huella incompatible queda fuera y se identifica. La liberación bancaria conserva su comprobación estricta de la selección. Generar no cambia estados ni pagos.

La preparación utiliza la lectura fiscal ya verificada del mismo original (huella, ruta, persona y periodo), incluidas las correcciones de campos respaldadas. Sin lectura verificada, usa el mismo lector contextual del importador. Una versión fiscal modificada invalida sólo su legajo y exige prepararlo de nuevo; nunca reemplaza el PDF original por un XML impreso.
