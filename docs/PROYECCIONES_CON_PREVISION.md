# Proyecciones con previsión social

Cuando el modelo vigente contiene previsión, las dos presentaciones comparten tres columnas: sueldo registrado menos retenciones, previsión social y neto total a pagar. La previsión se toma separada del modelo, calculada antes de las retenciones del periodo. El primer importe se obtiene del neto vigente menos esa previsión; el adaptador no vuelve a calcular ISR, cuotas, incidencias ni créditos.

Ejemplo: registrado 5,000, real 8,000, retenciones 500: 4,500 + 3,000 = 7,500. Las filas y los totales de Excel usan G/H/I; I suma G+H. La vista previa consume el mismo adaptador. Se conserva la hoja RETENCIONES y las hojas fiscales adicionales. El bruto del aguinaldo permanece en su desglose AGUINALDO cuando corresponde.

No cambia el formato de los modelos sin previsión. Se conservan personas, cuentas como texto, medios de pago, grupos, orden, estilos y reglas de pago. Esta capa no modifica motores ni fotografías.

Validación: 307 comprobaciones adicionales con archivos XLSX serializados y releídos, ambos destinos y razones sociales, importes sin retención, con incidencia y crédito, y compensación de ISR ya incluida en el modelo. Pruebas sintéticas sin navegador.

# Reglas de la proyección que piden revisión de una persona

- **Ingreso a media quincena.** Quien entró dentro de la quincena no sale en el archivo hasta confirmar su importe. Se propone el sueldo de la quincena entre los días naturales del periodo por los días trabajados; también se puede pagar completa o escribir otra cantidad, nunca mayor al sueldo registrado. La decisión queda guardada con usuario y fecha y se vuelve a pedir si cambian el sueldo o la fecha de alta. Decisión a confirmar: que la propuesta coincida con el recibo de NOI.
- **Sueldo que no alcanza.** El neto no baja de cero y sólo se retiene lo disponible, en este orden: tiempo no trabajado, pensión alimenticia, INFONAVIT, FONACOT, otros descuentos y préstamos de la empresa. La pantalla y la hoja RETENCIONES muestran lo solicitado, lo retenido y lo que faltó. No se arrastra solo al periodo siguiente. Decisión a confirmar con contador y abogado: el orden y cómo se recupera la diferencia.
- **Todos los periodos.** Con «Todos», una quincena aparece únicamente en la semana en que termina, desde la segunda de octubre de 2026.
- **Fechas y número.** El personal sale de las fechas y los descuentos del número de semana; si no corresponden, se avisa y un botón las iguala.
- **ISR de la quincena.** Se calcula solo y la vista previa resume cuánto se retiene y a quién le faltan los acumulados del año. Sólo queda pendiente quien cambió de datos después de terminada la quincena; se listan todos a la vez y se regresa al mismo periodo después de revisarlos.
- **Por contratista.** Sólo se listan los contratistas con personal en el centro elegido (o en toda la empresa) para las fechas de la pantalla: vigentes o con baja dentro del periodo. El catálogo de contratistas no cuenta. Si al generar aparece otro contratista (se registró después de abrir la ventana, o sólo está en la nómina ya autorizada de esas fechas porque su gente cambió de centro), no se genera: se agrega a la lista sin marcar y se avisa. Las casillas abren vacías y se vacían al cambiar de centro; al mover fechas se conserva lo marcado. Sin ninguna marcada no se genera nada y se avisa; si un contratista marcado no tiene a quién pagar en ese periodo, el aviso final lo nombra.
- **Diferenciales.** Se guardan sólo los renglones que cambiaron. Si otra persona movió el mismo renglón, se muestran los dos importes y se elige. Los sugeridos sin guardar se avisan únicamente a quien puede ver el control interno.

Pruebas: `test_proyeccion_contratista_centro.cjs`, `test_correccion_nomina_proyeccion.cjs`, `test_correccion_nomina_diferenciales.cjs` y `test_correccion_nomina_isr_tramos.cjs`.
