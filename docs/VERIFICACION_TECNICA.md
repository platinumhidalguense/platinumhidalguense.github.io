# Integración modular · 2026-11-06.1

Documentación pública del código. No contiene cierres reales, importes operativos, expedientes ni credenciales. El informe operativo se entrega al propietario por separado y no debe publicarse en Pages.

## Estructura

- `frontend/modulos/`: 58 módulos de origen, conservando orden y ámbito clásico.
- `frontend/modulos.json`: orden de construcción.
- `frontend/build.json`: nombre por contenido, SHA-256 e integridad SHA-384 del archivo publicado.
- `platinum-sync.js`: invalidación y coordinación de lecturas.
- `platinum-workflows.js`: coordinación financiera, estados y revisión autenticada.
- `platinum-rrhh.js`: corte guiado, explicación de importes, expediente 360 y procesos, sin motor monetario propio.
- `concentrado-contratistas.js`: concentrados.
- `supabase/migrations/`: cambios versionados del backend.

Se conservan el stack y xlsx-js-style. La modularización no cambia las fórmulas de cálculo. Las huellas de 850 funciones originales se cotejan con el registro de cambios revisados en `frontend/revision-auditada.json`; los motores no se admiten como excepciones. El calendario y sus controles se documentan en `CALENDARIO_TRABAJADOR.md`.

## Construcción y comprobaciones

```
npm ci --prefix scripts
node scripts/construir_frontend.cjs
node scripts/guardar_inventario.cjs
npm test --prefix scripts
```

Editar los módulos, no el archivo generado. Publicar juntos el HTML y el archivo identificado en el manifiesto. La verificación de GitHub repite construcción y pruebas aisladas; no reemplaza aceptación visual ni bloquea por sí sola la publicación automática de Pages mientras la fuente de Pages sea la rama.

Al final de `npm test` aparece un resumen, que GitHub también muestra en la página de la ejecución: pruebas ejecutadas, omitidas (las que necesitan el paquete privado o Chromium), ejecutadas sólo en parte, fuera de la lista y con falla, por nombre. Una omitida no cuenta como aprobada.

Para que sólo se publique lo que pasó las pruebas, el dueño cambia en GitHub **Settings > Pages > Source** a «GitHub Actions» y crea la variable de Actions `PUBLICAR_CON_PRUEBAS` con valor `si`. Entonces el trabajo `publicar` arma con `scripts/armar_publicacion.cjs` la carpeta mínima del sitio (sin documentos, pruebas ni SQL) y la publica. Después de publicar, `node scripts/verificar_publicacion_integracion.cjs` compara el sitio con lo construido.

### Actualizar una librería de `assets/vendor`

1. Descargar el archivo de la versión exacta desde npm y guardarlo con la versión en el nombre.
2. Anotar en `versiones.json` la versión, el origen y su sello SHA-384, y poner el mismo sello en `frontend/index.template.html` (o la ruta en el módulo que la carga bajo demanda).
3. Construir: la construcción se detiene si un archivo no coincide con su sello o si la plantilla pide un programa a otro sitio.

### Aviso de versión nueva

La página abierta consulta `frontend/build.json` cada 15 minutos y al volver a la pestaña. Si el programa publicado es otro, muestra el aviso; no recarga sola y pide confirmación si hay una ventana de captura abierta. `config.app_version` queda sólo para forzar el aviso.

La comprobación estructural de fichas utiliza Python y lxml, no un navegador. En otro equipo se puede indicar el ejecutable con `PLATINUM_TEST_PYTHON`; GitHub prepara Python 3.12 y lxml 6.0.2 de forma aislada.

Las pruebas del paquete público usan datos ficticios; no conectan a la base operativa. Las cifras de cobertura vigentes son las del resumen de cada ejecución; las siguientes describen la entrega de noviembre de 2026. Las 23 suites del paquete público incluyen 68 comprobaciones PostgreSQL y contratos de paginación, alcance de empresa, respuestas tardías, permisos, aprobación, idempotencia, saldos, versiones y botones nuevos. Usan datos ficticios; no conectan a la base operativa ni abren navegador. El paquete privado añade 27 comprobaciones de seguridad, 66 de los cuatro bloques RRHH, 50 de pagos de sábado, 12 de estados físicos de cheques, 30 de rendimiento RLS, 28 de conciliación de transferencias, 49 del visor y 32 de lectura IA: 36 suites y 362 comprobaciones PostgreSQL en conjunto. El visor añade 29 contratos VM; los recibos IA, 21 de interfaz y 22 de Edge Function. La actualización continua añade 24 regresiones VM de conservación de tabla y agrupación. No se cuentan como ejecutadas las que requieren archivos privados ausentes.

`scripts/auditar_funciones.cjs` reproduce trazas y callbacks; el informe detallado se conserva como artefacto privado. Análisis estático no significa ejecución universal ni garantía de ausencia de errores. La migración de endurecimiento ya aplicada también se entrega en privado, no dentro del sitio público.

## Seguridad y operación

La revisión histórica usa una API autenticada de sólo lectura. La consolidación exige administrador, y cada centro conserva su autorización. Abrir la revisión no adopta versiones ni regulariza cifras. Las propuestas históricas requieren aprobación específica.

Operación RRHH reutiliza el cierre y los comprobantes existentes. Crear tareas sólo crea metadatos operativos, no personas, retenciones ni pagos. Las referencias de importes se agregan a fotografías futuras; no se atribuyen retrospectivamente IDs a cálculos antiguos. La historia respeta alcance por centro y acceso a datos de salud y VIP. Los estados de tareas se revalidan al abrir cada proceso; la lista general no afirma que una evidencia guardada siga vigente.

Se fijaron rutas de resolución en funciones revisadas, se retiraron privilegios anónimos innecesarios y se mantuvieron funciones RLS legítimas. Los disparadores internos no necesitan exponerse como RPC. La migración no cambia datos operativos, cuerpos de fórmulas ni restricciones de negocio.

No se incluyen contraseñas de correo en código, pantalla, portapapeles ni exportaciones. Si una credencial figuró en versiones anteriores, corresponde al propietario rotarla: retirarla del código no la revoca ni elimina la historia.

Se aplicaron las guías Supabase y buenas prácticas PostgreSQL. Referencias: [funciones seguras](https://www.postgresql.org/docs/17/sql-createfunction.html), [linter Supabase](https://supabase.com/docs/guides/database/database-linter), [seguridad de contraseñas](https://supabase.com/docs/guides/auth/password-security). Las advertencias residuales evaluadas y la aceptación operativa se documentan en el informe privado, no se ocultan.

## Rendimiento de apertura

Se conserva la instantánea completa, paginada y atómica de las 17 fuentes. No se recortan trabajadores ni se usan listas vacías como respuesta a un fallo. Sólo se dibuja la herramienta visible; al abrir otra se pinta con la lectura completa vigente. Tiempo real mantiene invalidación y evita sobrescribir capturas abiertas.

Las alertas reutilizan un índice IMSS de la misma lectura, sin caché global que pueda quedar obsoleta. Los acuses se consultan por trabajador en hasta cuatro lotes simultáneos, con paginación completa y orden estable. La vista de pagos utiliza un índice por trabajador y no lo construye dos veces por dibujo. Los motores, importes y criterios de conciliación permanecen intactos.

`test_rendimiento_centros.cjs` compara todas las alertas con la regla anterior usando 700 trabajadores y 6,300 documentos ficticios, comprueba frescura tras importar/anular acuses, 12,000 acuses sin truncamiento, máximo cuatro lotes y 3,507 pagos íntegros. El tiempo VM es orientativo, no una medición de latencia de pantalla. La migración privada añade cuatro índices y evalúa el mismo alcance RLS una vez por consulta/centro, sin modificar políticas de escritura, constraints ni funciones. Las pruebas PostgreSQL contrastan filas visibles antes/después, incluidos usuarios sin alcance o limitados a un centro.

Referencias: [RLS y planes de consulta](https://supabase.com/docs/guides/database/postgres/row-level-security#rls-performance-recommendations), [índices](https://supabase.com/docs/guides/database/postgres/indexes).

## Selección de pendientes y finiquitos por transferencia

La revisión abre con el filtro de pendientes aplicado en el servidor, antes de paginar. Se pueden marcar casos bloqueados para revisarlos; no por ello se autoriza generar cheques. Se distinguen seleccionados, listos y pendientes de resolver. La confirmación sigue exigiendo autorización del cierre, conciliación, horario y ausencia de pagos; los comprobantes pagados o importes cero no son seleccionables. Un acceso al cierre permite resolver el bloqueo sin buscarlo en otro menú.

El mismo apartado ofrece finiquitos por transferencia. Sólo propone la sustitución cuando coinciden trabajador, centro, semana, importe, NOI y recibos; los parciales, rechazos, coincidencias ambiguas y cheques físicos requieren revisión. La contadora conserva su permiso específico, no privilegios de administrador. La importación y el botón de revisar cheque abren este flujo, en lugar de eliminar sin registrar la excepción. Dos confirmaciones llaman al coordinador financiero existente, que vuelve a validar la evidencia. La captura sin folios queda eliminada y auditada, no CANCELADA. La excepción enlazada impide recrear ese cheque y conserva banco, ficha, recibos y versiones.

Los casos sin comprobante no se declaran pagados ni se eliminan por suposición. Las nuevas regresiones comprueban los atributos HTML de las casillas y sus acciones en VM, y el recorrido PostgreSQL completo desde evidencia hasta excepción y no regeneración. No se atribuye una prueba visual de navegador.

## Visor semanal de pagos

El módulo 41 presenta semanas, personas, lotes globales, individuales y faltantes dentro del alcance de empresa/centro. Su API `control_visor_pagos` es SECURITY INVOKER, de sólo lectura y no accesible a anónimos. Los registros se filtran en el servidor antes de paginar a 50. El índice superior recorre todas las semanas, aunque la tabla sólo muestre una. No se consulta este visor al abrir la lista de trabajadores.

Se reutilizan obligaciones vigentes, NOI y fotografías históricas; a falta de ellos se emplean recibos cuyo neto sea verificable. No se recalcula una semana histórica con el sueldo o estatus actual. La falta de importe se muestra como pendiente de cotejo, no como ausencia confirmada de pago. Un importe cero o caso sin servicio no produce automáticamente una exigencia de transferencia; un cheque expedido/entregado cubre su parte aunque no se haya entregado todavía. Los pagos mixtos se suman contra la base, los pendientes sin expedir no cuentan como evidencia y los pagos sin identidad no se asignan por suposición.

El origen explícito de la importación prevalece sobre el número de registros del lote. Un global de una persona sigue siendo global; un mismo folio de semanas diferentes nunca se abre como un único lote. La evidencia repetida con identidad, banco, fecha, importe y referencia iguales se identifica sin duplicar su suma. Si el PDF bancario original no está archivado, el visor muestra los datos importados y lo informa expresamente. No fabrica enlaces ni interpreta un CFDI como comprobante bancario.

Los accesos a importar y revisar llevan la semana seleccionada a los coordinadores existentes. Las respuestas atrasadas de otra semana o centro se descartan; un fallo de lectura nunca se representa como falta de pagos. Tiempo real vuelve a consultar el visor visible; el listado anterior y sus exportaciones se conservan dentro de un desplegable y sólo se dibujan al abrirlo. No se crean ni modifican datos, importes, cheques, permisos o motores por consultar el visor.

## Recibos sin neto extraído

El módulo 42 ofrece lectura por semana, a petición de un usuario con permiso de escritura y en lotes de hasta cinco. `gemini-recibos` valida sesión, permisos y documento antes de descargar el PDF privado con el token del solicitante; no utiliza service_role. La llave de Google sólo existe en el servidor. El PDF se procesa como documento, con salida JSON estructurada y hasta dos reintentos acotados para indisponibilidad temporal. No se altera el extractor general ni sus otros usos.

La propuesta se conserva separadamente con huella, modelo, datos, usuario y motivos de rechazo. PostgreSQL comprueba identidad, un solo recibo, periodo archivado y coherencia de importes. Sólo una confirmación explícita completa un `nomina_neto` todavía nulo; el original permanece intacto. Cambios concurrentes, importes existentes o lecturas ambiguas bloquean la operación. El metadato pasa a todas las consultas existentes por los disparadores y la sincronización documental, sin cambiar pagos ni versiones autorizadas. Las propuestas no se confunden con comprobantes bancarios.

Referencias: [documentos PDF en Gemini](https://ai.google.dev/gemini-api/docs/document-processing), [salida estructurada](https://ai.google.dev/gemini-api/docs/structured-output). Las pruebas aisladas no acreditan exactitud OCR de todos los recibos reales: se exige cotejar el original antes de confirmar.

## Actualización continua sin retirar la tabla

Los esqueletos sólo se muestran al cargar inicialmente o al cambiar de centro. Las recargas del mismo centro mantienen el DOM verificado mientras llegan las 17 fuentes completas y los acuses dirigidos. Un fallo no borra ni reconstruye esas filas. Sólo se vuelve a pintar el padrón si cambian trabajadores, acuses o casos de servicio; pagos y recibos nuevos siguen llegando a las fuentes y alertas sin reconstruir trabajadores. Se conservan filtros, búsqueda y desplazamiento. Una captura abierta durante la lectura difiere el intercambio.

Las señales automáticas se agrupan en una ventana fija y se deja un intervalo mínimo de diez segundos desde el fin de una consulta. No se inicia otra consulta simultánea ni se pierde la última señal de una ráfaga sostenida. Actualizar manualmente no espera ese intervalo; foco, reconexión y cambios reales permanecen activos. La presencia en línea sólo cambia su indicador, no recarga el centro. Se conserva toda la paginación, permisos y validaciones financieras; no se aplicó una migración de base de datos para esta corrección.

Las 24 regresiones adicionales usan consultas retenidas y reloj simulado: tabla visible durante espera, respuesta idéntica, pago/recibo nuevos, cambios y anulaciones de acuses, activación programada, error de red, captura abierta, aislamiento por centro, desplazamiento, mutación local confirmada y 600 señales en un minuto. Son pruebas de comportamiento en VM, no una medición de latencia real en el equipo del usuario ni aceptación visual de navegador.
