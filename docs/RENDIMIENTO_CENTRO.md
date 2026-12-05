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

## Mapa de dependencias de datos (05/12/2026)

Medición con el paquete real en Chromium local y Supabase simulado (80 ms + 2 ms por 100 filas); centro grande sintético G:
1 000 trabajadores, 16 000 documentos y 36 cierres de 1.6 MB; centro pequeño P. Cifras P50/P95. Datos ficticios.

| Vista / herramienta | Qué lee (tabla o RPC, alcance) | Cuándo | Qué la invalida o relee |
|---|---|---|---|
| Inicio de sesión | perfil (`app_usuarios`) a la vez que el permiso de cheques; obras, config, contratistas y actividad | al entrar | cambio de usuario |
| Razón social | `control_conteo_centros_rapido` | al elegir | cambio de razón social |
| Centro → padrón | `control_padron_centro_rapido` (columnas ligeras, acuses y casos) y periodos de nómina del centro; 3 solicitudes (antes 5) | al abrir el centro | evento en vivo de trabajadores del centro |
| Carga completa del centro (`conCentroCompleto`) | 17 fuentes del centro en paralelo acotado, páginas de 1 000 con desempate por `id`; cierres por `control_cierres_resumen` (sin fotografía); acuses sólo de otros centros | primer clic en una herramienta operativa | cambio de centro; reconexión/↻ (sonda en 6 tablas con `updated_at` mantenido, relectura completa de las demás); evento en vivo por fila |
| Fotografía de un cierre | `PLATINUM_CIERRES.asegurarSemana` → `control_cierres_nomina.snapshot` de esa semana | bajo demanda (recibos, legajos, conciliación) | evento del cierre: relee sólo ese cierre por `control_cierres_resumen(p_cierre)` |
| Ficha | fila del trabajador; nómina, incidencias, expediente (`control_expediente_documental`) e historial por sección | al abrir la sección | eventos del trabajador; caché por centro y usuario |
| Gestión de cheques | trabajadores y cheques del centro (lectura dirigida) | al abrir | eventos de cheques |
| Faltan recibos | índices sobre cheques/pagos ya cargados; descarta respuestas de otro centro | al abrir | cambio de centro, eventos |
| Tablero ejecutivo, reporte de documentación, respaldo de fichas | lectura directa de la razón social (no espera la carga del centro) | al abrir | al reabrir |
| Alertas | índices por trabajador y semana; `alertasSemanasPagoGlobal` | tras la carga completa | cambios de datos del centro |
| Pagos del sábado (aviso) | `control_pagos_sabado('AVISO')` | sondeo cada 60 s sólo con pestaña visible; espera 2/4/8 min (tope 10) tras error | — |
| Aguinaldo (corrida) | `control_aguinaldo('CONTEXTO')` por lotes adaptativos (12 → ≤ 48), un pedido a la vez | al calcular | un reintento con la mitad; después «Reintentar» |

### Antes y después (centro G)

| Recorrido | Antes | Después | Objetivo |
|---|---|---|---|
| Sesión lista | 567/746 ms | 394/474 ms | — |
| Primera herramienta en frío | 11.1/12.1 s · 174 sol. · 75 MB | 3.6/3.8 s · 55 sol. · 19.3 MB | ≤ 5.5 s · ≤ 60 sol. · ≤ 20 MB |
| Primera herramienta en frío (P) | 3.97 s | 0.62 s | — |
| Gestión de cheques | 1.6 s | 0.59 s | — |
| Reconexión sin cambios | 12.3 s · 175 sol. · 75 MB | 3.3 s · 49 sol. · 14.2 MB | ≤ 55 sol. · ≤ 16 MB |
| Evento de un cierre | 39 sol. · 55.8 MB | 2 sol. · 101 KB | ≤ 3 sol. · ≤ 1 MB |
| Tablero ejecutivo | 4.9 s · tarea larga 3.2 s | 1.8 s · tarea máx. 136/214 ms | ≤ 500 ms |
| Reporte de documentación | 2.4 s | 186/264 ms | ≤ 300 ms |
| Alertas (tarea larga) | 216 ms | 66/97 ms | ≤ 100 ms |
| Faltan recibos | 615 ms · 4.8 MB | 129 ms · 17 KB | — |
| Búsqueda por tecla | 36–50 ms síncrono | 0 ms (con espera de tecleo) | ≤ 30 ms |

Servidor (producción/local): `control_aguinaldo` CONTEXTO de 48 personas 283 → 107 ms local (P50 en producción 9.2 s con 51 % de
errores 5xx antes del cambio); RLS de lectura evaluada una vez por consulta (historial 2 912 → 44 ms local); índice
`documentos (obra_id, anulado, id)`; resumen de cierres sin fotografía (13 cierres: 5.06 → 0.51 MB).

Pruebas de presupuesto: `scripts/test_rendimiento_recorridos.cjs` (solicitudes, bytes, páginas, tareas largas, P50/P95 con
margen; ninguna solicitud por `updated_at` en tablas sin la columna), `test_rendimiento_aguinaldo_lotes`,
`test_rendimiento_pagos_sabado_sondeo` y las pruebas PostgreSQL `test_rendimiento_*_pg` (sin el paquete privado se omiten).
