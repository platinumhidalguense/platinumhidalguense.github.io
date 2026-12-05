# Rendimiento y sincronización del centro

- Padrón de apertura: una RPC de lectura con campos para filtros, acuses y clasificación; no solicita expedientes, pagos ni fotografías. Los datos operativos completos sólo se cargan al abrir una herramienta que los usa. Un error de lectura conserva la última pantalla verificada.
- El listado conserva el filtro sobre todo el padrón y sólo construye la página visible (80 trabajadores o 70 cheques). Los filtros y exportaciones no se recortan por el tamaño de página.
- Supabase Realtime entrega filas confirmadas. La réplica de la sesión aplica altas, bajas, cambios de cheque, incidencias y otros deltas dentro de su ámbito. Los traslados avisan al centro anterior con la clave del registro; no divulgan el destino. Las filas recibidas durante una consulta se reaplican al confirmar la lectura. No hay recarga periódica del padrón.
- Bajas, estatus de cheques e incidencias muestran una vista provisional con indicación de guardado. El motor usa sólo datos confirmados. El fallo retira la vista provisional y no revierte un evento confirmado por otra sesión. Un fallo de creación de cheque no deshace una baja ya confirmada.
- El cierre lee entradas y huella en una sola llamada coherente y conserva las operaciones masivas existentes de preparación, conciliación y cheques. El guardado no vuelve a descargar todo el centro; se abre la semana afectada. Las fórmulas y validaciones fiscales siguen en sus módulos.

La migración de funciones es transaccional. Los índices de lectura concurrentes están en el paquete local privado de mantenimiento y requieren una conexión PostgreSQL con autocommit, una instrucción por ejecución. Las pruebas del repositorio usan sesiones y datos ficticios; no miden tiempo de red de operadores.

## Regla de rendimiento por herramienta (05/12/2026)

Cada módulo nuevo o modificado declara, en un comentario al inicio de la función que abre la herramienta o vista, y en este documento:

1. **Datos**: tabla o RPC, columnas que usa (no `select *` salvo que la herramienta use la fila completa) y alcance (empresa, centro, periodo, trabajador).
2. **Momento**: se cargan al entrar a la herramienta, nunca al abrir el centro. Una precarga sólo se justifica si es independiente, barata y útil para la siguiente acción.
3. **Volumen y paginación**: filas esperadas en el centro más grande, página (`fetchAllRows`, orden estable con desempate por `id`) o cursor. Sin lecturas sin límite.
4. **Caché e invalidación**: clave (usuario, permisos, empresa, centro, periodo), qué evento en vivo o escritura la invalida y qué conserva mientras se refresca. Una respuesta de un contexto que ya no está activo se descarta.
5. **Presupuesto**: solicitudes y bytes en el centro grande sintético de las pruebas, tareas largas del hilo principal (≤ 50 ms por fragmento; trabajo mayor en fragmentos o Web Worker) y tiempo hasta la primera respuesta visible (inmediata, con estado de carga útil).
6. **Errores**: un timeout o error nunca se presenta como «cero», «sin datos» o «sin trabajadores»; se muestra el error con «Reintentar» y se conserva la última información completa. Sin reintentos automáticos que multipliquen la carga.
7. **Servidor**: resúmenes y filtros en el servidor cuando evitan transferir conjuntos grandes; una fotografía JSONB grande (`snapshot`, `propuesta`) se lee una sola vez por fila (CTE materializada), nunca dentro de un filtro por fila. Nuevos índices sólo con plan y patrón de acceso que los usen. Sin ampliar `statement_timeout`, privilegios ni políticas.
8. **Pruebas**: toda herramienta nueva agrega su recorrido a las pruebas de rendimiento deterministas (`scripts/test_rendimiento_*.cjs`, solicitudes, bytes, páginas y tiempo de CPU con margen) y, si toca SQL, a su prueba PostgreSQL local con huella del resultado antes y después.

Ninguna herramienta se agrega a la carga inicial del centro sin justificarlo aquí con medición.
