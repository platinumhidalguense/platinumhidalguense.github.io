# Documentos de Drive en sólo lectura

Fecha: 17/12/2026. Este documento describe cómo PLATINUM lee una carpeta de Google Drive sin modificarla. El identificador de la carpeta, la cuenta de servicio y su llave no están en este repositorio.

## Regla inviolable

- Drive es la fuente original. PLATINUM no sube, crea, copia, edita, renombra, mueve, elimina, comparte ni comenta archivos o carpetas, y no cambia permisos.
- El alcance OAuth es fijo: `https://www.googleapis.com/auth/drive.readonly`. No se acepta un token con otro alcance.
- La credencial es una cuenta de servicio con permiso de **Lector** sobre la carpeta. Su llave vive sólo en el secreto `DRIVE_SA_JSON` de la función `drive-lectura`. No se guarda en el navegador, el repositorio, los registros ni las notas.
- PLATINUM guarda en su base: referencias, metadatos, texto y campos extraídos con su procedencia, clasificaciones, vínculos, estados de sincronización y auditoría. No guarda una segunda copia del archivo en Storage.

### Acceso efectivo

`drive.readonly` permite leer todo lo que la identidad puede ver. Por eso la cuenta de servicio sólo recibe la carpeta compartida como Lector, y además:

1. **Lista cerrada en el cliente** (`drive-api.js`). Sólo estas operaciones salen a la red:
   - `about.get`, `files.get` (metadatos y `alt=media`), `files.list`, `files.export`, `changes.getStartPageToken`, `changes.list`, `drives.get`.
   - `changes.watch` y `channels.stop`, que administran el canal de avisos y no tocan archivos.
   - Se rechazan antes de la red: rutas o parámetros no listados, búsquedas que no sean «hijos directos de una carpeta», exportaciones que no sean de lectura y cuerpos en peticiones GET.
2. **Pertenencia al árbol.** Antes de guardar o leer un archivo, el servidor comprueba que su padre sea la raíz autorizada o una carpeta vigente del árbol. La comprobación se repite en la base (`drive_guardar_elemento`) y otra vez justo antes de descargar.
3. **Accesos directos.** Sólo cuentan dentro del alcance si su destino también pertenece al árbol. Un destino externo nunca se lee.
4. **Bitácora de llamadas** (`drive_llamadas`). Guarda sólo la operación, el método, el estado y la duración, sin URL, identificadores ni tokens. Una restricción `CHECK` impide registrar un método distinto de GET, salvo el token y el canal de avisos. El panel muestra «Operaciones de escritura en Drive (24 h)», que debe ser 0.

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
- **Estados separados:** encontrado, leído, clasificado, identidad validada, periodo validado, vinculado a ficha, vinculado a obligación, pago aplicado y CFDI validado.

## Vínculos sin doble carga

El orden de emparejamiento es: huella SHA-256 contra documentos y pagos, después UUID del CFDI, después identidad (RFC, CURP o NSS) dentro de la razón social y el centro, y por último el registro patronal.

- Sólo se vincula con una coincidencia **única**. Una coincidencia ambigua queda como propuesta con fichas candidatas, y una persona autorizada elige la ficha.
- El mismo UUID en PDF y XML no se duplica. Un comprobante bancario global se vincula al centro con sus pagos, y uno individual se vincula a la persona.
- Una nueva versión del archivo cierra los vínculos anteriores («reemplazada») y deja el cambio en la bitácora `drive_reparaciones`, que no admite cambios ni borrados.
- Lo que falta o no coincide con PLATINUM se registra como **propuesta**: dato faltante, discrepancia, alta al expediente o revisión de clasificación. Las propuestas no cambian salarios, pagos, cuentas, incidencias, motores, cierres, créditos ni estados legales; esos datos se corrigen en el flujo autorizado de cada módulo.

## Sincronización incremental

1. **Verificación.** Confirma la identidad, si es Mi unidad o una unidad compartida, y las capacidades sobre la raíz. Si la identidad tuviera más que lectura, lo registra en la auditoría como `ACCESO_EXCEDE_LECTURA`.
2. **Inventario inicial.** El cursor de cambios se toma *antes* de enumerar. La enumeración es por carpetas, de 1000 en 1000, con punto de control por página, y se puede reanudar.
3. **Cambios.** `changes.list` se lee desde el cursor guardado. En cada cambio o movimiento se vuelve a comprobar la pertenencia al árbol:
   - Un archivo nuevo o una versión nueva se encola.
   - Si sólo cambió el nombre (misma huella), no se vuelve a descargar.
   - Movido fuera del árbol queda «Fuera de la carpeta», en papelera queda «En papelera» y si se revocó el acceso queda «Sin acceso». En todos los casos la evidencia se conserva.
   - Una carpeta que entra al árbol se inventaría. Si se renombra una carpeta, se actualizan las rutas de sus descendientes.
4. **Avisos** (`changes.watch`). Sólo disparan la lectura del feed de cambios. El canal se renueva un día antes de vencer y el anterior se detiene. El token del canal se compara por su huella.
5. **Programación.** `pg_cron` llama a `drive_programar` cada minuto, pero sólo invoca la función cuando hay trabajo (cola o inventario pendiente) o cuando vence un tercio de la latencia objetivo de 15 minutos. Las conexiones sin autorización se vuelven a comprobar cada 6 horas. Cada invocación va firmada con el secreto de la conexión y tiene una vigencia de ±2 minutos.
6. **Conciliación.** Cada pasada vuelve a encolar lo que quedó sin leer en su versión vigente. Cada semana hay un inventario completo, que recupera eventos perdidos y marca como «sin acceso» lo que ya no aparece.
7. **Cola acotada.**
   - Como máximo 2000 elementos activos, con plazo de 5 minutos.
   - Reintentos con espera exponencial, hasta 6 horas.
   - Una lectura interrumpida cuenta como intento y al quinto queda en error, así un archivo problemático no se reintenta sin fin.
   - Un error afecta sólo a su archivo.
   - Un administrador puede pausar y reanudar.

## Permisos

- Las RPC de la interfaz exigen un usuario registrado y activo. Los usuarios del portal de contratos no ven nada.
- Cada elemento se filtra por su contexto (centro o razón social). Las fichas de otros centros no se muestran.
- Reintentar, revisar o descartar propuestas y elegir la ficha requieren permiso de escritura. Pausar, reanudar, verificar y sincronizar requieren administrador.
- Toda consulta del panel o de un elemento queda en `drive_auditoria`, que no admite cambios ni borrados.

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

## Acción mínima para conectar

1. En Google Cloud, crea una cuenta de servicio, habilita la API de Google Drive y genera una llave JSON.
2. Comparte la carpeta con el correo de la cuenta de servicio como **Lector**.
3. Guarda la llave como secreto `DRIVE_SA_JSON` de la función `drive-lectura` en Supabase.
4. En PLATINUM, pulsa «Verificar acceso». Nunca se solicitan permisos de escritura.
