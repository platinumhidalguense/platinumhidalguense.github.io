# Documentos de Drive en sólo lectura

Fecha: 17/12/2026, actualizado el 22/12/2026 (dos carpetas y varias razones sociales). Este documento describe cómo PLATINUM lee las carpetas autorizadas de Google Drive sin modificarlas. El identificador de la carpeta, la cuenta de servicio y su llave no están en este repositorio.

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
| Nómina y CFDI | Relación de CFDI de nómina | Razón social, periodo | Recibos de nómina (existente) | Hoja descargada del SAT con una fila por folio fiscal. |
| Pagos y conciliación | Pago referenciado | Razón social | Documentos de Drive (nuevo) | Pago de convenio CIE a una institución distinta de IMSS, INFONAVIT o FONACOT. |
| Obligaciones patronales | Cumplimiento fiscal | Razón social | Expediente de cumplimiento (existente) | Opinión de cumplimiento (SAT, IMSS, INFONAVIT), ISN, ICSOE o SISUB. |
| Obra y administración | Registro de obra SIROC | Obra, registro patronal | Centros de trabajo (existente) | Acuse del IMSS de obra de construcción o vinculación de trabajadores por registro. |
| Obra y administración | Póliza contable | Razón social | Documentos de Drive (nuevo) | Póliza de egresos, ingresos o diario con debe y haber. |
| Obra y administración | Balanza de comprobación | Razón social, periodo | Documentos de Drive (nuevo) | Saldos inicial y final por cuenta. |
| Obra y administración | Factura CFDI | Razón social | Documentos de Drive (nuevo) | CFDI de tipo I, E o P. |
| Obra y administración | Otro documento de obra | Obra | Documentos de Drive (nuevo) | Catálogo de conceptos, bitácora, estimación o presupuesto. |
| Pendientes | Pendiente de clasificación | — | Documentos de Drive (nuevo) | Sin señales suficientes en el contenido. |

### Formatos conocidos

`formatos.js` reconoce por su estructura los documentos que las reglas por palabra clave no distinguen: reporte de nómina de NOI, póliza y balanza de COI, resumen y comprobantes de BBVA, SUA, SIPARE, emisión del IMSS, FONACOT, SIROC, cumplimiento fiscal, relación del SAT y archivos planos del SUA e IDSE. Se prueban antes que las reglas generales. Cada formato exige dos señales propias del contenido; el nombre y la ruta nunca deciden. 

Un paquete ZIP se lee por dentro:

- Los límites son del paquete completo, no de cada pieza: hasta 20 piezas, 40 páginas de PDF y unos 600 ms de procesador. Lo que no se leyó se declara en el motivo.
- Todas las piezas reconocidas deben ser de la misma categoría y del mismo registro patronal; si no, queda pendiente.
- El importe, el folio, la emisión y el número de personas sólo se conservan si son únicos en el paquete. El periodo, si es único o si una pieza abarca al de todas.

### Orden de decisión del clasificador

1. **CFDI timbrado** (folio fiscal y sello digital del SAT): con señales de nómina (percepciones, deducciones, días pagados, `nomina12`) es recibo de nómina; con señales de factura (uso CFDI, forma o método de pago, RFC receptor) es factura. Un recibo de honorarios timbrado es factura, no nómina.
2. **Título.** Las primeras cuatro líneas se leen de una en una. La primera línea que coincide con alguna regla decide, sólo si todas sus coincidencias son de una misma categoría. Así un finiquito o un acta que citan «el contrato individual de trabajo» siguen siendo finiquito o acta.
3. **Operación bancaria.** Es **global** si hay más de una clave de rastreo distinta, más de una persona (RFC o CURP), la palabra «dispersión», o una tabla con el encabezado «clave de rastreo» y varios importes. Es **individual** sólo con exactamente una clave de rastreo válida. Un comprobante bancario cuyo concepto menciona un finiquito sigue siendo comprobante.
4. **Cuerpo.** Si el contenido coincide con varias categorías, queda «Pendiente de clasificación» con la primera como sugerencia; con una sola categoría, se usa ésa.
5. **Lectura parcial.** De un PDF de más de 40 páginas se leen las primeras 30 y las últimas 10, donde NOI y el banco imprimen los totales. Ese PDF, una hoja con más de 2000 filas o un libro con más de 10 hojas se marca «Lectura parcial: …». Sus totales (personas, operaciones, neto) quedan *sin validar* y con confianza baja, así nunca se vinculan como si fueran completos. La misma regla vale para un PDF o una hoja dentro de un ZIP. La excepción es un total que el propio documento imprime: representa al archivo completo.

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

El orden de emparejamiento es: razón social del documento, huella SHA-256 contra documentos y pagos, folio del banco, UUID del CFDI, identidad (RFC, CURP o NSS) dentro de la razón social y el centro, y por último registro patronal, SIROC y RFC de la empresa.

- Sólo se vincula con una coincidencia **única**. Una coincidencia ambigua queda como propuesta con fichas candidatas, y una persona autorizada elige la ficha.
- El mismo UUID en PDF y XML no se duplica, y genera una sola propuesta de alta.
- **Comprobante bancario global:** se vincula al centro con sus pagos. Es global si el pago tiene origen GLOBAL, si coincide con más de un pago, si la categoría es global o si no apunta a exactamente una persona.
- **Comprobante bancario individual:** se vincula a la persona.
- **Documento patronal** (SUA, cédula, pago de cuotas, contrato de obra): se vincula al centro o al registro patronal aunque su huella coincida con un documento de una persona.
- **Varias personas:** si la huella, el UUID y la identidad no apuntan a la misma persona, o el documento menciona varias CURP, RFC o NSS, no se vincula a nadie. Queda como propuesta con todas las fichas candidatas.
- **Recálculo:** cada lectura recalcula los vínculos automáticos y cierra los que ya no se sostienen. Un vínculo elegido a mano se conserva mientras el contenido no cambie; con contenido nuevo se cierra y se recalcula.
- **Elegir la ficha:** para un mismo contenido sólo se puede elegir una persona. Al elegirla, las demás propuestas de persona de ese archivo quedan resueltas en la bitácora. Una segunda elección distinta se rechaza («Ya se eligió otra ficha para este archivo»).
- **Contexto del archivo** (quién lo puede ver): se recalcula con los vínculos vigentes. Con un solo centro queda en ese centro; con vínculos de registro patronal o razón social, o con fichas de varios centros, queda en la razón social de esos vínculos. Si son de varias razones sociales queda en todas («A+B») y sólo lo ve quien las tiene completas.
- **Fallo en un emparejamiento:** no deshace la lectura. Queda en la auditoría como `EMPAREJAMIENTO_FALLIDO`.
- Una nueva versión del archivo cierra los vínculos anteriores («reemplazada») y deja el cambio en la bitácora `drive_reparaciones`, que no admite cambios ni borrados.
- Lo que falta o no coincide con PLATINUM se registra como **propuesta**: dato faltante, discrepancia, alta al expediente o revisión de clasificación. Las propuestas no cambian salarios, pagos, cuentas, incidencias, motores, cierres, créditos ni estados legales; esos datos se corrigen en el flujo autorizado de cada módulo.

### Varias razones sociales y terceros

- Una conexión tiene una razón social principal (`empresa_codigo`) y puede tener otras (`empresas_adicionales`).
- La razón social de cada documento sale de su contenido: el RFC de la empresa; si no aparece, el registro patronal dado de alta en un centro o la razón social en la que PLATINUM ya guarda ese mismo original, lote o CFDI. Con dos razones sociales en la carpeta y sin esos datos, el documento queda sin atribuir; no se supone la principal.
- Una factura es de quien la recibe.
- **Tercero:** si el RFC no es de una razón social propia, el documento queda señalado como de un tercero (por ejemplo, un contratista). No se vincula a fichas, registros patronales ni centros, y no genera propuestas.
- Si el documento es de una razón social propia que la carpeta no tiene dada de alta, no se vincula y se propone revisarlo.

### Banco, SIROC y SAT

- **Folio del banco.** Un comprobante global se vincula por su folio de lote a todos los pagos que lo tienen. Uno individual exige folio, importe y fecha iguales. Si el número de operaciones exitosas (o el importe, cuando no hubo rechazos) no coincide con PLATINUM, queda una discrepancia; si el folio no existe, una propuesta de importar. Un lote con pagos sin registrar queda en la razón social, no en un centro. Un pago registrado dos veces en PLATINUM no se reporta como diferencia del banco.
- **Operación no concluida.** Un comprobante rechazado, cancelado, pendiente, en proceso o firmado a medias no confirma un pago ni se propone importarlo.
- **SIROC.** El registro de obra se vincula al centro que lo tiene. Si lo comparten varios centros, queda en la razón social con la lista de centros.
- **Relación del SAT.** Compara los folios fiscales: los que PLATINUM no tiene y los cancelados ante el SAT que siguen activos quedan como propuesta.
- **Copias.** El mismo dato repetido en varios archivos genera una sola propuesta. Entre dos carpetas, sólo si quien consulta una también puede ver la otra. Si el archivo que tiene la propuesta sale de Drive, la toma la copia que queda. Renombrar o mover un archivo no revive lo que ya se revisó o descartó.
- **Vínculos al día.** PLATINUM puede importar el documento, el pago, la ficha o el registro después de la lectura. Lo que sigue sin resolver se vuelve a emparejar cada 12 horas y todo lo demás cada 7 días, sin descargarlo otra vez (`REEMPAREJAR`). Es un paso aparte, después de leer y con unos 2 segundos por pasada: si falla, la lectura sigue.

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
9. **Presupuesto de procesador.** El servidor corta cada ejecución a los 2 segundos de procesador. Cada pasada usa como máximo la mitad y hasta 25 archivos. El que no cabe vuelve a la cola sin contar intento (`DEVOLVER`) y abre la siguiente pasada. El que el servidor ya interrumpió antes (`drive_cola.interrupciones`) se lee solo; un reintento por otra causa no corta la pasada.
10. **Límites de lectura.** Antes de descomprimir un XLSX o DOCX se revisa el directorio del ZIP: 64 MB en total, 40 MB por parte y 8 MB para el texto de Word. No se admite ZIP64. Un archivo «bomba» se rechaza sin descomprimirse.
    - El tamaño lo declara el propio archivo: la descompresión de Word y de los paquetes se corta en cuanto rebasa lo declarado.
    - Un Excel 97-2003 (XLS) de más de 6 MB no se lee: ese formato se recorre completo aunque se pidan pocas filas.
    - Un archivo dañado o con contraseña queda «No legible» sin gastar reintentos.

## Permisos

- Las RPC de la interfaz exigen un usuario registrado y activo. Los usuarios del portal de contratos no ven nada.
- Cada elemento se filtra por su contexto (centro o razón social). Las fichas de otros centros no se muestran.
- Una carpeta con varias razones sociales sólo la abre quien tiene acceso a todas ellas. En una carpeta de una sola razón social, un documento de otra no se muestra a quien no la tiene.
- Un archivo sin vincular que puede ser de una persona (sin clasificar, pendiente o de nivel persona), o que es de toda la razón social (póliza, balanza, cuotas, relación del SAT), sólo lo ve quien tiene alcance sobre toda la razón social; no se asume el centro de la conexión. Los usuarios de un solo centro lo ven cuando se vincula a una ficha de su centro.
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

- `scripts/test_drive_dos_carpetas.cjs` cubre lo del 22/12/2026:
  - formatos conocidos, ZIP, PDF largo y razón social por contenido;
  - terceros, folio del banco, SIROC, relación del SAT y copias sin repetir;
  - permisos por razón social, panel por grupo, presupuesto de procesador y vínculos al día;
  - cada hallazgo de la segunda revisión independiente: documentos ajenos por registro, original o lote; operaciones no concluidas; copias, papelera y renombrado; paquetes con varios periodos; archivos dañados.

## Despliegue

1. Aplica las migraciones `20261217120000_drive_documental_solo_lectura.sql` y `20261218010000_drive_indice_propuestas.sql` (índice que cubre la llave de propuestas hacia su archivo) y `20261222190000_drive_dos_carpetas_multiempresa.sql` (varias razones sociales, folio del banco, SIROC, relación del SAT y permisos por contexto).
2. Registra la conexión (carpeta raíz, razón social y centro) en `platinum_internal.drive_conexiones`. El identificador de la carpeta sólo vive en la base.
3. Despliega la función `drive-lectura` con `verify_jwt = false`. La función valida por su cuenta:
   - la firma de `drive_programar` con el secreto de la conexión;
   - el JWT del usuario, para «Verificar» y «Sincronizar»;
   - los avisos de Drive: identificador de canal, formato del token y encabezados. Lo que no cumple recibe 204 sin tocar la base.
4. Programa `drive_programar` cada minuto con `pg_cron` (tarea `platinum-drive-lectura`). Sin credencial, la conexión queda «Sin autorización» y se vuelve a comprobar cada 6 horas.

Estado en producción (22/12/2026): migraciones aplicadas, función desplegada, tarea programada y dos conexiones registradas (INFONAVIT y Jardines de San Cristóbal). Ambas esperan la cuenta de servicio de sólo lectura; sin el secreto `DRIVE_SA_JSON` no hay ninguna llamada a Google.

## Acción mínima para conectar

1. En Google Cloud, crea una cuenta de servicio, habilita la API de Google Drive y genera una llave JSON.
2. El propietario comparte **cada carpeta** con el correo de la cuenta de servicio como **Lector**. Compartirla con una cuenta personal no autoriza al servidor.
3. Guarda la llave como secreto `DRIVE_SA_JSON` de la función `drive-lectura` en Supabase.
4. En PLATINUM, elige cada carpeta y pulsa «Verificar acceso». Nunca se solicitan permisos de escritura.
