# Documentos de Drive en sólo lectura

Fecha: 17/12/2026, actualizado el 18/12/2026 tras la revisión adversarial. Este documento describe cómo PLATINUM lee una carpeta de Google Drive sin modificarla. El identificador de la carpeta, la cuenta de servicio y su llave no están en este repositorio.

## Regla inviolable

- Drive es la fuente original. PLATINUM no sube, crea, copia, edita, renombra, mueve, elimina, comparte ni comenta archivos o carpetas, y no cambia permisos.
- El alcance OAuth es fijo: `https://www.googleapis.com/auth/drive.readonly`. No se acepta un token con otro alcance.
- La credencial es una cuenta de servicio con permiso de **Lector** sobre la carpeta. Su llave vive sólo en el secreto `DRIVE_SA_JSON` de la función `drive-lectura`. No se guarda en el navegador, el repositorio, los registros ni las notas.
- PLATINUM guarda en su base: referencias, metadatos, texto y campos extraídos con su procedencia, clasificaciones, vínculos, estados de sincronización y auditoría. No guarda una segunda copia del archivo en Storage.

### Acceso efectivo

`drive.readonly` permite leer todo lo que la identidad puede ver. Es el alcance mínimo viable: `drive.file` no ve una carpeta compartida por otra persona y `drive.metadata.readonly` no permite descargar el contenido. Por eso la cuenta de servicio sólo recibe la carpeta compartida como Lector. El feed `changes.list` devuelve metadatos de todo lo que la identidad ve, así que una cuenta dedicada que sólo tenga esta carpeta limita también ese feed. Además:

1. **Lista cerrada en el cliente** (`drive-api.js`). Sólo estas operaciones salen a la red:
   - `about.get`, `files.get` (metadatos y `alt=media`), `files.list`, `files.export`, `changes.getStartPageToken`, `changes.list`, `drives.get`.
   - `changes.watch` y `channels.stop`, que administran el canal de avisos y no tocan archivos.
   - Se rechazan antes de la red: rutas o parámetros no listados, búsquedas que no sean «hijos directos de una carpeta», exportaciones que no sean de lectura y cuerpos en peticiones GET.
2. **Pertenencia al árbol, en vivo.** Antes de guardar o leer un archivo, el servidor sube por sus carpetas en Drive hasta la raíz autorizada. Lo guardado en PLATINUM no basta: si se perdió el aviso de que una carpeta salió del árbol, lo que haya dentro no se lee.
   - Sólo se consultan en Drive carpetas que ya se conocen dentro del árbol, enumeradas desde la raíz o guardadas por PLATINUM. De un elemento ajeno nunca se piden metadatos. Si algo es desconocido se trata como fuera del árbol; si en realidad está dentro, lo encuentra la enumeración desde la raíz.
   - De cada carpeta sólo se pide su identificador, sus padres, si está en papelera y su tipo, sin el nombre.
   - La comprobación se repite en la base (`drive_guardar_elemento`), otra vez justo antes de descargar y una última vez después. Si el archivo cambió de versión o de carpeta, o fue a la papelera mientras se leía, esa lectura se descarta.
3. **Accesos directos.** El destino de un acceso directo nunca se consulta ni se lee en Drive. PLATINUM decide su alcance con su propio inventario: si el destino ya está inventariado dentro del árbol, el acceso directo queda como referencia interna y el destino se lee por sí mismo. Si el destino entra o sale del árbol después, la conciliación actualiza el acceso directo.
4. **Bitácora de llamadas** (`drive_llamadas`). Guarda sólo la operación, el método, el estado y la duración, sin URL, identificadores ni tokens.
   - Un intento fuera de la lista de sólo lectura se detiene antes de la red y queda registrado como «bloqueado», con su motivo.
   - Para un administrador, el panel muestra:
     - «Operaciones de escritura en Drive (24 h)», que debe ser 0: cuenta cualquier método distinto de GET (salvo el token y el canal de avisos) u operación fuera de la lista que no se haya bloqueado.
     - «Intentos bloqueados antes de Drive (24 h)».
     - «Emparejamientos fallidos (7 días)».

## Componentes

| Pieza | Archivo | Función |
|---|---|---|
| Esquema | `supabase/migrations/20261217120000_drive_documental_solo_lectura.sql` | Tablas en `platinum_internal` con RLS: conexiones, elementos, cola, extracciones, asociaciones, propuestas, reparaciones, auditoría y llamadas. Incluye `drive_servicio` (sólo `service_role`) y las RPC de la interfaz. |
| Función de servidor | `supabase/functions/drive-lectura/` | Cliente de sólo lectura, sincronizador, clasificador y lectores de contenido. |
| Lectores | `lectores.generado.js` | Se genera con `node scripts/construir_drive_lectura.cjs` desde los módulos 44 (CFDI y recibo) y 68 (regiones con página y coordenadas). Son las mismas reglas del navegador, sin una copia desfasada. |
| Interfaz | `frontend/modulos/106-documentos-drive.js` | Menú «Expedientes y documentos → Documentos de Drive (sólo lectura)». |

## Matriz de clasificación

La categoría se decide por el **contenido**. El nombre o la ruta sólo dejan una «sugerencia» y nunca bastan para clasificar.

| Área | Categoría | Nivel | Módulo de PLATINUM | Se identifica por |
|---|---|---|---|---|
| Nómina y CFDI | CFDI de nómina (XML) | Trabajador, periodo | Recibos de nómina (existente) | Espacio `nomina12`, `TipoDeComprobante=N` y timbre. Lo lee `extraerXML`. |
| Nómina y CFDI | Recibo de nómina (PDF) | Trabajador, periodo | Recibos de nómina (existente) | Folio fiscal con sello del SAT y neto. Lo lee `PLATINUM_CAMPOS_RECIBO.leer`. |
| Nómina y CFDI | Reporte de nómina | Centro, periodo | Conciliador (existente) | Varios recibos timbrados en un archivo, o una hoja con nombre, percepciones o deducciones y neto. |
| Pagos y conciliación | Comprobante bancario individual | Trabajador, obligación | Conciliador e importación de pagos (existente) | Una operación SPEI o transferencia con clave de rastreo. |
| Pagos y conciliación | Comprobante bancario global | Centro, periodo | Conciliador (existente) | Varias claves de rastreo o beneficiarios, o una hoja de dispersión. |
| Pagos y conciliación | Evidencia de cheque | Trabajador, obligación | Gestión de Cheques (existente) | Póliza de cheque o «Páguese a la orden de». |
| Obligaciones patronales | SUA | Registro patronal, periodo | Expediente de cumplimiento (existente) | Sistema Único de Autodeterminación o resumen de liquidación. |
| Obligaciones patronales | Cédula de cuotas IMSS | Registro patronal, periodo | Expediente de cumplimiento (existente) | Cédula de determinación o emisión anticipada. |
| Obligaciones patronales | Pago de cuotas (SIPARE) | Registro patronal, periodo | Expediente de cumplimiento (existente) | Línea de captura con IMSS o INFONAVIT. |
| Obligaciones patronales | FONACOT | Razón social, periodo | Expediente de cumplimiento (existente) | Cédula o pago FONACOT. |
| Obligaciones patronales | Aviso INFONAVIT | Trabajador, registro patronal | Avisos INFONAVIT por RP (existente) | Aviso de retención, suspensión o modificación de descuentos. |
| Movimientos de personal | Acuse IDSE | Registro patronal, y trabajador por NSS | Movimientos e IDSE (existente) | IDSE o movimientos afiliatorios, con lote y NSS válidos. |
| Movimientos de personal | Incapacidad ST | Trabajador | Incapacidades (existente) | Certificado de incapacidad, ST-7 o ST-2. |
| Expedientes y contratos | Contrato laboral | Trabajador | Contratos y expediente (existente) | Contrato individual de trabajo. |
| Expedientes y contratos | Identificación personal | Trabajador | Expediente (existente) | INE, CURP, constancia fiscal, acta o domicilio. |
| Expedientes y contratos | Finiquito | Trabajador | Baja y finiquito (existente) | Finiquito, renuncia o convenio de terminación. |
| Expedientes y contratos | Acta administrativa | Trabajador | Actas (existente) | Acta administrativa o NOM-035. |
| Obra y administración | Contrato de obra o REPSE | Obra, razón social | Centros de trabajo (existente) | REPSE, SIROC, contrato de obra o servicios especializados. |
| Obra y administración | Factura CFDI | Razón social | Documentos de Drive (nuevo) | CFDI de tipo I, E o P. |
| Obra y administración | Otro documento de obra | Obra | Documentos de Drive (nuevo) | Catálogo de conceptos, bitácora, estimación o presupuesto. |
| Pendientes | Pendiente de clasificación | — | Documentos de Drive (nuevo) | Sin señales suficientes en el contenido. |

### Orden de decisión del clasificador

1. **CFDI timbrado** (folio fiscal y sello digital del SAT): con señales de nómina (percepciones, deducciones, días pagados, `nomina12`) es recibo de nómina; con señales de factura (uso CFDI, forma o método de pago, RFC receptor) es factura. Un recibo de honorarios timbrado es factura, no nómina.
2. **Título.** Las primeras cuatro líneas se leen de una en una. La primera línea que coincide con alguna regla decide, sólo si todas sus coincidencias son de una misma categoría. Así un finiquito o un acta que citan «el contrato individual de trabajo» siguen siendo finiquito o acta.
3. **Operación bancaria.** Es **global** si hay más de una clave de rastreo distinta, más de una persona (RFC o CURP), la palabra «dispersión», o una tabla con el encabezado «clave de rastreo» y varios importes. Es **individual** sólo con exactamente una clave de rastreo válida. Un comprobante bancario cuyo concepto menciona un finiquito sigue siendo comprobante.
4. **Cuerpo.** Si el contenido coincide con varias categorías, queda «Pendiente de clasificación» con la primera como sugerencia; con una sola categoría, se usa ésa.
5. **Lectura parcial.** Un PDF de más de 80 páginas, una hoja con más de 2000 filas o un libro con más de 10 hojas se marca «Lectura parcial: …». Sus totales (personas, operaciones, neto) quedan *sin validar* y con confianza baja, así nunca se vinculan como si fueran completos.

Los documentos patronales se vinculan al registro patronal o a la razón social, nunca a una persona. La matriz completa, con los datos extraíbles y las validaciones, está en `platinum_internal.drive_taxonomia` y en la pestaña «Matriz de clasificación».

## Lectura y procedencia

- **Métodos por formato:**
  - XML: lector estructurado.
  - PDF con capa de texto: páginas, líneas y coordenadas.
  - Hojas: encabezados y filas, hasta 10 hojas y 2000 filas.
  - Word y Google Docs: texto exportado.
- **Escaneos e imágenes:** quedan como «Requiere lectura visual». La lectura visual (VLM/OCR) y Gemini, como último recurso, son un paso autorizado aparte.
- **Procedencia de cada campo:** archivo y versión, huella SHA-256, página o sección, fragmento, coordenadas, método, lector, confianza y validación. Ejemplos de validación: NSS con dígito verificador, RFC, CURP y la suma del CFDI.
- **Recibos con contradicciones internas:** sus campos quedan como `DISCREPANCIA` y no se usan para vincular.
- **Releer la misma versión** (botón «Reintentar»): todo lo extraído antes deja de estar vigente y sólo queda vigente lo de la nueva lectura. Las propuestas pendientes que la nueva lectura ya no sostiene pasan a «Obsoleta»; una propuesta que vuelve a aparecer se reabre.
- **Estados separados:** encontrado, leído, clasificado, identidad validada, periodo validado, vinculado a ficha, vinculado a obligación, pago aplicado y CFDI validado.

## Vínculos sin doble carga

El orden de emparejamiento es: huella SHA-256 contra documentos y pagos, después UUID del CFDI, después identidad (RFC, CURP o NSS) dentro de la razón social y el centro, y por último el registro patronal.

- Sólo se vincula con una coincidencia **única**. Una coincidencia ambigua queda como propuesta con fichas candidatas, y una persona autorizada elige la ficha.
- El mismo UUID en PDF y XML no se duplica, y genera una sola propuesta de alta.
- **Comprobante bancario global:** se vincula al centro con sus pagos. Es global si el pago tiene origen GLOBAL, si coincide con más de un pago, si la categoría es global o si no apunta a exactamente una persona.
- **Comprobante bancario individual:** se vincula a la persona.
- **Documento patronal** (SUA, cédula, pago de cuotas, contrato de obra): se vincula al centro o al registro patronal aunque su huella coincida con un documento de una persona.
- **Varias personas:** si la huella, el UUID y la identidad no apuntan a la misma persona, o el documento menciona varias CURP, RFC o NSS, no se vincula a nadie. Queda como propuesta con todas las fichas candidatas.
- **Recálculo:** cada lectura recalcula los vínculos automáticos y cierra los que ya no se sostienen. Un vínculo elegido a mano se conserva mientras el contenido no cambie; con contenido nuevo se cierra y se recalcula.
- **Elegir la ficha:** para un mismo contenido sólo se puede elegir una persona. Al elegirla, las demás propuestas de persona de ese archivo quedan resueltas en la bitácora. Una segunda elección distinta se rechaza («Ya se eligió otra ficha para este archivo»).
- **Contexto del archivo** (quién lo puede ver): se recalcula con los vínculos vigentes. Con un solo centro queda en ese centro; con vínculos de registro patronal o razón social, o con fichas de varios centros, queda en la razón social de la conexión.
- **Fallo en un emparejamiento:** no deshace la lectura. Queda en la auditoría como `EMPAREJAMIENTO_FALLIDO`.
- Una nueva versión del archivo cierra los vínculos anteriores («reemplazada») y deja el cambio en la bitácora `drive_reparaciones`, que no admite cambios ni borrados.
- Lo que falta o no coincide con PLATINUM se registra como **propuesta**: dato faltante, discrepancia, alta al expediente o revisión de clasificación. Las propuestas no cambian salarios, pagos, cuentas, incidencias, motores, cierres, créditos ni estados legales; esos datos se corrigen en el flujo autorizado de cada módulo.

## Sincronización incremental

1. **Verificación.** Confirma la identidad, si es Mi unidad o una unidad compartida, y las capacidades sobre la raíz. Si la identidad tuviera más que lectura, lo registra en la auditoría como `ACCESO_EXCEDE_LECTURA`.
2. **Inventario inicial.** El cursor de cambios se toma *antes* de enumerar. La enumeración es por carpetas, de 1000 en 1000, con punto de control por página, y se puede reanudar.
3. **Cambios.** `changes.list` se lee desde el cursor guardado. En cada cambio o movimiento se vuelve a comprobar la pertenencia al árbol, por vueltas: una carpeta nueva confirmada en la misma página da a conocer a sus hijos aunque su aviso llegue después. Además:
   - Un archivo nuevo o una versión nueva se encola.
   - Si sólo cambió el nombre (misma huella), no se vuelve a descargar.
   - Movido fuera del árbol queda «Fuera de la carpeta», en papelera queda «En papelera» y si se revocó el acceso queda «Sin acceso». En todos los casos la evidencia se conserva.
   - Una carpeta que entra al árbol se inventaría. Si se renombra una carpeta, se actualizan las rutas de sus descendientes.
   - Si Drive rechaza el cursor (400, 404 o 410), se toma uno nuevo y se programa un inventario completo desde la raíz (`CURSOR_REINICIADO`). Cualquier otro error del feed queda auditado (`CAMBIOS_NO_DISPONIBLES`) y la pasada sigue con la cola.
   - Una subcarpeta revocada, en papelera o movida fuera a mitad del inventario se marca sola, con su subárbol, y sale de la frontera. La conexión sigue; sólo la raíz sin acceso la detiene.
   - Un archivo restaurado con la misma versión ya leída conserva su lectura y no vuelve a la cola. Uno que nunca se leyó (por ejemplo, dio 404 porque su carpeta perdió el acceso) vuelve a la cola y se lee una sola vez.
   - Un elemento que no se puede guardar (un dato inesperado de Drive) se rechaza solo y queda en la auditoría como `ELEMENTO_RECHAZADO`, sin datos del archivo; el inventario y el feed siguen. Los enlaces que no son de Drive o Docs (por ejemplo, Apps Script) se guardan sin enlace.
4. **Avisos** (`changes.watch`). Sólo disparan la lectura del feed de cambios. El canal se renueva un día antes de vencer y el anterior se detiene. El token del canal se compara por su huella. Si Google rechaza el canal, se anota la hora y no se reintenta (ni se audita) durante 6 horas; mientras tanto, la lectura programada del feed cubre.
5. **Programación.** `pg_cron` llama a `select platinum_internal.drive_programar('<URL del proyecto>/functions/v1/drive-lectura')` cada minuto, pero sólo invoca la función cuando hay trabajo (cola o inventario pendiente) o cuando vence un tercio de la latencia objetivo de 15 minutos. Las conexiones sin autorización se vuelven a comprobar cada 6 horas. Cada invocación va firmada con el secreto de la conexión y tiene una vigencia de ±2 minutos.
6. **Conciliación.** Cada pasada vuelve a encolar lo que quedó sin leer en su versión vigente. Cada semana hay un inventario completo, que recupera eventos perdidos y marca como «sin acceso» lo que ya no aparece.
7. **Cola acotada.**
   - Como máximo 2000 elementos activos, con plazo de 5 minutos.
   - Reintentos con espera exponencial, hasta 6 horas.
   - Una lectura interrumpida cuenta como intento y al quinto queda en error, así un archivo problemático no se reintenta sin fin.
   - La cola entrega **un archivo por toma**, aunque se pidan más. Si una lectura tumba la función, sólo ese archivo pierde un intento.
   - Un resultado o un error sólo se aceptan para el lote que tiene tomado el archivo. Un error tardío (por ejemplo, una respuesta perdida) no reabre una lectura ya confirmada.
   - Cerrar el inventario es idempotente: sólo se cierra una corrida abierta, sin repetir la bitácora en cada pasada.
   - Un error afecta sólo a su archivo. Una descarga restringida por el propietario, o un archivo que excede los límites, queda «No legible» sin reintentos.
   - Un administrador puede pausar y reanudar. Mientras la conexión está en pausa no se autoriza ninguna sincronización (código `55000`).
8. **Bloqueo de la pasada.** Una sola pasada por conexión. El bloqueo se renueva cada 15 segundos; si otra pasada lo toma, ésta se detiene.
9. **Límites de lectura.** Antes de descomprimir un XLSX o DOCX se revisa el directorio del ZIP: 64 MB en total, 40 MB por parte y 8 MB para el texto de Word. No se admite ZIP64. Un archivo «bomba» se rechaza sin descomprimirse.

## Permisos

- Las RPC de la interfaz exigen un usuario registrado y activo. Los usuarios del portal de contratos no ven nada.
- Cada elemento se filtra por su contexto (centro o razón social). Las fichas de otros centros no se muestran.
- Un archivo sin vincular que puede ser de una persona (sin clasificar, pendiente o de nivel persona) sólo lo ve quien tiene alcance sobre toda la razón social; no se asume el centro de la conexión. Los usuarios de un solo centro lo ven cuando se vincula a una ficha de su centro.
- El detalle de un elemento exige primero ver la conexión; sin ese acceso no se muestra ni el detalle ni la lista.
- En una propuesta de vínculo ambiguo, quien no es administrador sólo ve las fichas candidatas de su alcance y no ve huellas, UUID ni pagos ajenos.
- Fuera de administración, el detalle no muestra identificadores de Drive (padres, carpeta, unidad ni destino de accesos directos). La bitácora de reparaciones sólo muestra los registros de fichas y centros visibles.
- Reintentar, revisar o descartar propuestas y elegir la ficha requieren permiso de escritura. Pausar, reanudar, verificar y sincronizar requieren administrador.
- Toda consulta del panel, de la lista (con filtros, texto recortado y número de filas) o de un elemento queda en `drive_auditoria`, que no admite cambios ni borrados.

## Pruebas

Todas usan datos ficticios y un Drive simulado. Ninguna toca una carpeta real.

- `scripts/test_drive_documental_pg.cjs` (PostgreSQL) cubre:
  - inventario paginado, reanudable y con lista permitida;
  - cambios, cola, emparejamiento y propuestas;
  - RLS por rol y centro, y auditoría.
- `scripts/test_drive_conector.cjs` (conector completo contra el Drive simulado) cubre:
  - lista cerrada de operaciones, token `drive.readonly` y sin acceso;
  - paginación, reanudación, carpetas anidadas, Workspace y atajos;
  - cambios (nuevo, versión, renombre, movido, papelera, revocado, carpeta que entra, carpeta renombrada);
  - evento perdido, reintentos, pausa, avisos y unidad compartida;
  - instantánea del Drive sin cambios y bitácora sin identificadores.
- `scripts/test_drive_documental_ui.cjs` ejecuta el módulo real contra las RPC reales como distintos usuarios.
- `scripts/test_drive_regresiones.cjs` reproduce cada ataque que confirmó el revisor independiente y exige que ya no ocurra. Cubre:
  - semana en texto, conflictos de persona, nivel patronal y comprobante global por origen;
  - altas sin duplicar, varias personas y vínculo manual tras un reemplazo;
  - bitácora de intentos bloqueados, lectura de uno en uno y archivos restaurados;
  - accesos directos sin consultar el destino, redacción y auditoría para usuarios de un centro, y pausa;
  - árbol en vivo, subcarpeta revocada, cursor reiniciado y carpetas fuera de orden;
  - descarga restringida y ZIP «bomba»;
  - relectura de la misma versión, error tardío y cierre de inventario idempotente;
  - enlace ajeno a Drive, 404 con acceso devuelto y avisos rechazados;
  - clasificación por contenido (dispersión y tablas globales, SPEI individual, finiquito y acta que citan el contrato, factura y honorarios, cuerpo mixto) y lectura parcial de PDF y hojas.

## Despliegue

1. Aplica las migraciones `20261217120000_drive_documental_solo_lectura.sql` y `20261218010000_drive_indice_propuestas.sql` (índice que cubre la llave de propuestas hacia su archivo).
2. Registra la conexión (carpeta raíz, razón social y centro) en `platinum_internal.drive_conexiones`. El identificador de la carpeta sólo vive en la base.
3. Despliega la función `drive-lectura` con `verify_jwt = false`. La función valida por su cuenta:
   - la firma de `drive_programar` con el secreto de la conexión;
   - el JWT del usuario, para «Verificar» y «Sincronizar»;
   - los avisos de Drive: identificador de canal, formato del token y encabezados. Lo que no cumple recibe 204 sin tocar la base.
4. Programa `drive_programar` cada minuto con `pg_cron` (tarea `platinum-drive-lectura`). Sin credencial, la conexión queda «Sin autorización» y se vuelve a comprobar cada 6 horas.

Estado en producción (18/12/2026): migraciones aplicadas, función desplegada, tarea programada y una conexión registrada para la razón social PLATINUM, sin centro asignado (sólo la ven usuarios con alcance de razón social hasta confirmar el centro). Sin el secreto `DRIVE_SA_JSON`, la primera pasada firmada registró «Sin credenciales» sin llamar a Google.

## Acción mínima para conectar

1. En Google Cloud, crea una cuenta de servicio, habilita la API de Google Drive y genera una llave JSON.
2. Comparte la carpeta con el correo de la cuenta de servicio como **Lector**.
3. Guarda la llave como secreto `DRIVE_SA_JSON` de la función `drive-lectura` en Supabase.
4. En PLATINUM, pulsa «Verificar acceso». Nunca se solicitan permisos de escritura.
