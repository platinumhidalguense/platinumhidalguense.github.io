# Calendario de captura por trabajador

La ficha concentra fechas, ausencias, percepciones netas, días adicionales de crédito y cuotas de préstamos. Conserva el stack JavaScript del proyecto. No introduce otro motor fiscal.

## Contratos y responsabilidades

- `56-calendario-core.js`: funciones puras de calendario, adaptador neto, valoración por el motor asignado y advertencias.
- `57-calendario-trabajador.js`: consulta mensual, vista previa y confirmación. Usa una RPC; descarta respuestas de otra ficha, usuario o revisión del formulario.
- `control_calendario_trabajador`: alcance de obra, permiso operativo, idempotencia, versión, firma de fuentes, candados por periodo y bitácora. Las tablas nuevas no admiten escritura directa del cliente.
- Motores 52/53: conservados byte por byte. Los descuentos siguen el contrato existente; el calendario no contiene fórmulas de ISR o IMSS.

El préstamo conserva saldo inicial y autorización del trabajador. Sus cuotas se reservan, sin intereses. El saldo disminuye sólo cuando una obligación vigente de nómina está completamente cubierta por aplicaciones de pago y su versión incluye la cuota. Un pago parcial no acredita cobro; retirar evidencia vuelve a mostrar la cuota como reservada.

## Retenciones de créditos por periodo

- **Vigencia.** Un crédito se retiene en un periodo cuando su fecha de alta en el sistema (día de la Ciudad de México) es igual o anterior al último día de ese periodo, según el calendario del centro del trabajador. No se comparan números de semana ni de quincena. La proyección enumera los créditos activos que darán $0, con su motivo.
- **Suspender, retener doble o ajustar.** Se elige el periodo de pago con sus fechas y se ve el resultado antes de guardar. La captura guarda esas fechas y manda sobre el número de periodo; las capturas anteriores sin fechas se siguen leyendo por número. Una nómina autorizada no admite cambios. Si otra persona modificó la retención mientras estaba abierta, no se guarda encima.
- **Días adicionales.** Se capturan en «Días/importe» de la ficha o en el calendario, pero los mismos días no se aceptan dos veces.
- **Préstamos.** La forma recomendada es el préstamo con saldo del calendario. El descuento fijo de tipo PRESTAMO no lleva saldo; cada forma avisa si ya existe la otra.
- **Calendario de retenciones.** Un periodo autorizado muestra lo que quedó en su nómina; los demás son un estimado con los datos actuales. Las quincenas se listan aparte de las semanas.
- **Recálculo bimestral INFONAVIT.** Cada crédito se procesa por separado: el que no se puede ajustar queda anotado con su motivo y no detiene a los demás. El importe nuevo rige desde el primer día del bimestre y los periodos que terminaron antes conservan el anterior. El administrador puede simularlo y repetirlo.

## Percepciones

`NETO_DIRECTO` significa importe autorizado cuyo tratamiento fiscal fue resuelto externamente. El adaptador conserva un nodo `otros_pagos` con naturaleza y trazabilidad; la composición actual lo recibe como movimiento firmado de incidencia, sumándolo al líquido sin modificar la previsión ni recalcular ISR. El motor actual no tiene un nodo fiscal genérico para estos conceptos. El módulo no declara el importe exento ni cambia automáticamente el SBC.

`BRUTO_GRAVABLE` se rechaza de forma controlada: «El motor actual no soporta gravamen dinámico para este concepto. Capture el importe Neto Autorizado». No se convierte silenciosamente bruto a neto.

## Ausencias e IMSS

El catálogo conserva las 19 combinaciones documentadas por Aspel: 11 de incapacidad y 8 de ausentismo. Son combinaciones de afectación, no 19 diagnósticos. La clave 2 usa el cálculo vigente de falta injustificada. Otras combinaciones de ausentismo requieren el total neto validado por nóminas; sus efectos no se inventan a partir de una etiqueta. Las incapacidades se gestionan desde el expediente IMSS existente, enlazado en la ficha y reflejado en el calendario, conservando certificados, pagadores y ST7.

Las faltas nuevas se agrupan en un solo descuento por periodo. Si existe una base IMSS válida, sólo se guarda la diferencia incremental mediante el contrato `INCREMENTAL_IMSS` existente. No se permite duplicar una falta en un día certificado. Retirar una fecha exige recalcular y confirmar el total restante. Las incidencias anteriores se muestran con su fuente; no se les asignan fechas inventadas. Su retiro sólo es posible en periodo abierto, con confirmación y auditoría.

## De la asistencia a la nómina

- **Faltas de la semana.** Rejilla de todo el centro (Asistencia → Capturar incidencia → Faltas de la semana). Muestra lo ya registrado —faltas, vacaciones, permisos e incapacidades— y no deja marcar encima. Las faltas propuestas desde la revisión de firmas y los permisos sin goce de Vacaciones y permisos llegan marcados. Nada descuenta hasta ver los importes por persona y confirmar; cada persona se guarda con la misma RPC, firma y candados del calendario individual, varios días de una persona se calculan juntos y repetir la captura no duplica.
- **Lista impresa.** Al imprimir la asistencia se guarda el folio con el orden de los renglones y los días sin labores. Al revisar las firmas se usa esa copia: un alta, una baja o un cambio de cuadrilla posterior no recorre los renglones.
- **Firmas.** Entrada y salida en blanco se propone como falta; una sola firma queda como duda (½) y la decide la persona. La foto no se conserva.
- **Permiso sin goce.** Registrarlo no descuenta por sí mismo. Se aplica con el importe neto validado por nóminas y la clave de NOI que se elija; el sistema no los propone (decisión a confirmar con quien captura NOI).
- **Confirmación.** Guardar una fecha pide una sola confirmación, en el botón que muestra el importe. Sólo un movimiento retroactivo pregunta otra vez.
- **Complemento.** Si el sueldo registrado es mayor que el neto que calcula NOI, la falta descuenta también esa diferencia, como antes; ahora se dice cuánto. Si el registrado es menor que lo que NOI pagaría con las faltas, se explica que hay que actualizar el sueldo en la ficha.

## Retroactividad

Una fecha de periodo autorizado, timbrado o pagado dirige el movimiento al periodo actual abierto del trabajador, según su periodicidad. La confirmación muestra ambos periodos. Una quincena comparte protección y candado entre sus semanas alias. Si el periodo actual también está protegido, se rechaza el guardado.

Para valorar una falta histórica se exige SD, SDI y sueldo conservados en la fotografía. Si ya había incidencias históricas o falta ese respaldo, se solicita el ajuste neto validado externamente. No se usa el salario actual para reconstruir la historia ni se altera el snapshot anterior.

## Advertencias legales

Se advierte sobre capacidad disponible, crédito INFONAVIT ante ausencias, límites específicos de salario mínimo, FONACOT, acuerdo de préstamos y posible integración SBC. Se permite confirmar una advertencia con huella del usuario; esta confirmación no convierte una deducción indebida en legal ni elude permisos, duplicidades o periodos protegidos. Los límites especiales se revisan por concepto; no se presenta un porcentaje general inventado para toda retención.

Fuentes oficiales consultadas el 6 de noviembre de 2026:

- [LFT, reforma 14/05/2026](https://www.diputados.gob.mx/LeyesBiblio/pdf/LFT.pdf): artículos 97, 110 y 132-XXVI. Préstamos patronales y FONACOT tienen requisitos y límites distintos.
- [INFONAVIT, implementación de la reforma al artículo 29](https://portalmx.infonavit.org.mx/wps/wcm/connect/d5213ac2-524f-4e2a-8701-aff8b023681c/Ampliacion%2BPlazoLegal%2BArt29.pdf?MOD=AJPERES): la ausencia o incapacidad no suspende por sí sola la obligación; implementación desde el sexto bimestre de 2025. Deben revisarse aviso y capacidad efectiva.
- [FONACOT, requisitos del crédito](https://www.fonacot.gob.mx/creditofonacot/cliente/Paginas/ComoPuedoObtenerCreditoFONACOT.aspx): capacidad y elección del descuento.
- [Aspel, catálogo de faltas](https://noiportaldeclientes.aspel.com.mx/consultar-tipos-de-faltas/): 19 combinaciones de afectación y descripciones configurables en NOI.

## Verificación reproducible

`test_calendario_motor.cjs`, `test_calendario_trabajador_ui.cjs`, `test_correccion_nomina_faltas_semana.cjs` y `test_calendario_trabajador_pg.cjs` prueban cálculo por motores reales, composición de neto, idempotencia, permisos, préstamo/pago/reversión, ausencias agrupadas, retiro, retroactividad y protección quincenal. Los datos son sintéticos. Las pruebas PostgreSQL requieren el paquete SQL privado; no se publican migraciones operativas ni expedientes. La verificación DOM/VM no acredita aceptación visual en navegador.
