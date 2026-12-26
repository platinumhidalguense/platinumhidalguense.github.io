# Edición de fichas y cambios concurrentes

El formulario conserva la obra y `updated_at` que tenía la ficha al abrirse. Guardar una modificación exige que esa misma versión continúe vigente. Un cambio realizado por otro usuario, un reingreso o una actualización en otra ventana impide sobrescribir los datos recientes con campos antiguos.

Cuando otra persona cambió la ficha, la captura sigue abierta y se muestra una comparación: qué cambió la otra persona (con usuario y hora, si el historial los tiene), qué cambios propios se guardarían y qué datos cambiaron los dos. En estos últimos quien captura elige cuál queda; por omisión se conserva el de la otra persona. Al confirmar se envían únicamente los datos que esta persona cambió, condicionados a la versión que se mostró. No se renueva la versión desde el caché ni se reintenta automáticamente sobre una versión diferente: si la ficha vuelve a cambiar, se compara otra vez. Los reintentos por columnas faltantes usan la misma versión original.

«Restaurar» en el historial sigue la misma regla: regresa sólo los datos que cambiaron en ese movimiento y que hoy siguen igual a como los dejó, después de mostrar el valor actual y el que quedará. Estatus, fechas de baja y reingreso, finiquito, centro, cuadrilla, número, CURP, RFC y NSS no se restauran ahí: se corrigen en su propio flujo.

El centro de trabajo no se cambia desde «Modificar» ni con una actualización directa: se usa «Transferir de obra», una sola operación del servidor por persona que mueve o da de baja y reingresa, asigna número y lleva sus créditos completos, o no cambia nada. Vacaciones, primas, actas y NOM-035 se consultan por persona, y se heredan a la ficha nueva sólo cuando el traslado conserva la antigüedad.

Las altas nuevas conservan su ruta de inserción. El correo no condiciona que una persona quede ACTIVA; se muestra como pendiente. Se mantienen permisos, sesión, validaciones, historial y protección de periodos autorizados.

Verificación sin navegador: `test_edicion_trabajador_version.cjs`, `test_correccion_traslado_fichas.cjs`, regresiones de sesión, registro por fases y reingresos; integración general. Casos sintéticos sin personas, pagos ni credenciales reales.
