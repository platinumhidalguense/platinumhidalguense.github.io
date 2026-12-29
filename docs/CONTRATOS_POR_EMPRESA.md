# Configuración contractual por empresa

Los datos legales de cada empresa (razón social, RFC, domicilio, representante, escritura y poder) se cambian en un solo lugar: Sistema → Datos de la empresa, sólo el administrador, con confirmación e historial. Generar o imprimir un documento nunca los modifica. Cada documento usa la empresa del centro de la persona; un dato que falte no se toma de la otra empresa ni se inventa: el documento sale marcado como incompleto y dice qué falta y dónde se captura. El destinatario y el tipo de sociedad de las cartas se guardan por empresa.

La plantilla compartida conserva constitución, poder, domicilio patronal y firmante en un bloque contractual separado de los datos generales de la empresa. Ficha y portal utilizan el mismo generador, tanto individual como por lote. Generar un documento de PLATINUM no escribe en trabajadores, ni reemplaza documentos archivados o firmados.

En PLATINUM, modalidad y término se resuelven desde su configuración. El administrador cambia la fecha de término en Sistema → Contratos PLATINUM: la toman las altas, los reingresos y las renovaciones; una ficha con término firmado lo conserva al editarla. «Renovar por centro» muestra una vista previa por persona, sólo cambia la fecha de término de quienes se confirman y queda en el historial; al terminar ofrece imprimir los contratos nuevos de los renovados para su firma. Un ingreso posterior al término configurado permite guardar la ficha y avisa que su contrato no se generará hasta actualizar la fecha. El inicio corresponde al ciclo laboral actual, con validación previa a la generación. La jornada máxima del texto corresponde a la fecha del contrato, con la misma regla de horas extra. En el portal, una ficha incompleta se omite del lote y se enumera con su motivo en pantalla y en el archivo descargado. Un vencimiento contractual no registra una baja y la cláusula conserva el tratamiento legal de continuación de la materia del trabajo. La temporalidad exige el supuesto real aplicable; el generador no atribuye causas no acreditadas.

La precarga de altas y edición, la presentación de ficha y su exportación utilizan el mismo adaptador. El servidor determina la razón social mediante el centro real y aplica los valores también a importaciones y clientes antiguos. El default global se conserva para otras empresas.

Los cambios masivos de fichas son transaccionales y reintentables; auditan los dos campos anteriores y comprueban la conservación de todos los demás, salvo la fecha técnica de actualización. Las migraciones y los datos de configuración permanecen privados. Pruebas: contratos individuales/lote/portal, existente/alta/reingreso, fechas incompatibles, JIRE sin cambios, PostgreSQL aislado y conservación de motores. La aceptación visual corresponde al propietario.

## Imprimir varios contratos

«Contratos firmados» permite marcar personas e imprimir sus contratos en un solo documento, y «Renovar por centro» ofrece lo mismo con los renovados. Usa el generador de la ficha, sale en grupos de hasta 50, no guarda nada y pide el mismo permiso que imprimir uno. Las fichas se leen de nuevo al imprimir. Cada contrato lleva la fecha de ingreso de la persona; para otra fecha se imprime desde su ficha. Quien no puede salir (sin fecha de alta, sin término o con fechas incompatibles) se enumera con su motivo y no detiene a los demás.

## Contratos firmados

El contrato con firma se guarda en el expediente del trabajador desde «Contratos firmados» (menú Expediente, uno o varios archivos a la vez) o desde su ficha (Contratación y Expediente). Se aceptan PDF, JPG y PNG de hasta 50 MB; las fotos de una misma persona se juntan en un solo PDF.

La plataforma propone a quién pertenece cada archivo por NSS o CURP dentro del documento, por el nombre del archivo o por el nombre escrito en el contrato. Los escaneos se leen aunque el archivo tenga nombre. Si dos datos señalan a personas distintas, o el documento trae un NSS o CURP que no es de esa persona, no lo asigna: se elige a mano. Si el nombre trae palabras de más, o sólo coinciden un número y parte del nombre, lo propone sin marcarlo. El beneficiario, los testigos y quien representa a la empresa no se toman como la persona contratada. Nada se guarda hasta presionar «Guardar». Un archivo de seis hojas o más no se marca solo, porque puede traer varios contratos; «Trae varios contratos: separar» lo divide donde empieza cada uno.

Se registra como documento de categoría `OTRO` y subtipo `CONTRATO_LABORAL`, que es lo que el servidor reconoce como contrato para la cuenta de sólo contratos. Archivar un firmado no cambia tipo, vigencia, sueldo ni ningún dato de la ficha. «Quitar» lo anula con motivo; el archivo se conserva.

Un contrato fechado más de quince días antes del reingreso se señala como anterior: falta el nuevo.

El portal de sólo contratos muestra los firmados en «Contratos firmados» y con «Ver firmado» junto a cada trabajador. Es consulta y descarga: esa cuenta no puede subir, cambiar ni quitar.
