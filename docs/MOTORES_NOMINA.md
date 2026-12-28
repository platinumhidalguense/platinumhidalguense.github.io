# Motores de nómina

La periodicidad registrada en la ficha decide la asignación. No hay un segundo
campo de motor que pueda contradecirla.

| Componente | Responsabilidad |
| --- | --- |
| `52-motor-nomina-semanal.js` | Cálculo semanal, siete días, descanso proporcional, subsidio y redondeos semanales validados. Calendario de lunes a domingo y pago el viernes. |
| `53-motor-nomina-quincenal.js` | Calendario natural de quincena, días fiscales configurados, ISR ordinario e integración del ISR ajustado. |
| `54-asignacion-motores-nomina.js` | Selección por periodicidad y adaptación del formulario. |
| `08-retenciones-incidencias.js` | Servicio común de INFONAVIT y FONACOT, vigencias, ajustes por periodo y días adicionales. Consulta el calendario del motor seleccionado. |
| `48-isr-mensual-quincenal.js` | ISR de cada quincena (retención normal, ajuste del mes y ajuste anual), lectura de los desgloses de NOI y compensación con previsión. |

`nominaPeriodo` conserva el contrato de los consumidores y delega el cálculo.
`nominaSemanal` rechaza trabajadores quincenales; `nominaQuincenal` rechaza
trabajadores semanales. El quincenal requiere un perfil validado del centro o
registro patronal, disponible en la configuración existente de la aplicación.
Un perfil ausente produce un error visible; no deriva el resultado del motor
semanal ni inventa un SDI.

Los días fiscales de NOI y los días naturales de las retenciones son conceptos
separados. Las reglas de créditos permanecen compartidas y conservan las
excepciones explícitas por periodo. No se trasladan modificaciones quincenales
al subsidio o redondeo semanal.

Las proyecciones siguen componiendo salarios y retenciones registrados, más el
ISR de la quincena. Sus fotografías nuevas incluyen el motor y el perfil
utilizados como metadatos. Las fotografías históricas permanecen intactas.

## ISR de cada quincena

La plataforma lo calcula sola con las tarifas oficiales vigentes (Anexo 8 de la
RMF) y el mismo procedimiento de NOI; importar sus desgloses es opcional.

| Quincena | Cálculo | Procedimiento |
| --- | --- | --- |
| Primera | Retención normal (`MENSUAL`) | Gravable × días del mes ÷ días de la nómina, tarifa mensual menos subsidio, y de regreso a la quincena. Es el ISR que ya trae el sueldo. |
| Segunda | Ajuste del mes (`AJUSTADO`) | Tarifa mensual sobre lo pagado en las dos quincenas, menos subsidio y menos lo retenido en la primera. |
| Segunda de diciembre | Ajuste anual (`ANUAL`) | Tarifa anual sobre el gravable del ejercicio, menos el subsidio aplicado y el ISR retenido en el año. |
| Segunda de diciembre, sin ajuste anual | Retención normal (`MENSUAL`) | La misma de la primera quincena, sin ajuste del mes ni del año. |

- **A quién se le hace el anual.** «Ajuste anual: Sí / No» por persona y año, en
  «ISR mensual quincenal». Sin elegir, es No para quien entró después del 1 de
  enero (LISR art. 97) y Sí para los demás. Los acumulados que se importaron de
  NOI se conservan aunque se marque No.
- **Acumulados del año.** Primero los del «Desglose de ISR Anual» importado; si no,
  los que la plataforma guardó de enero a noviembre más el aguinaldo. Si faltan
  meses, o hubo horas extra gravadas o aguinaldo sin timbrar, no se inventan: se
  hace la retención normal y se avisa a quién le faltan. Los meses se cuentan
  desde el alta (no desde el reingreso) y en todos los centros del mismo patrón.
  El aguinaldo cuenta como timbrado cuando el conciliador de aguinaldo lo da por
  coincidente (dos partes pueden llevar un solo CFDI por el total).
- **Primera quincena para el ajuste del mes.** En orden: desglose importado
  mientras no cambien sus incidencias, el Ajustado importado para la segunda, lo
  guardado al generar esa nómina (aunque fuera en otro centro del mismo patrón), y
  el motor con las incidencias y el salario que tenía la persona en esa quincena.
  Importarla, corregirla o quitar lo importado pide preparar otra vez la segunda.
  Si después de importar el Ajustado cambian las ausencias de la primera, sus
  acumulados dejan de usarse y el renglón pide importarlo otra vez. Lo guardado de
  la primera no cuenta si según la ficha la persona entró después de ella.
- **Días sin trabajar.** Si las faltas e incapacidades cubren toda la quincena no
  hay gravable, aunque haya otros descuentos. Un reingreso posterior no cambia las
  quincenas del ciclo anterior.
- **Bajas e ingresos alrededor de la quincena.** Quien salió dentro de ella y
  reingresó después va sólo a finiquitos. Quien ingresó o reingresó cuando ya
  había terminado no entra; en los centros «Todos» la proyección lo avisa.
- **Importación.** Un archivo o varios a la vez; el tipo y la quincena se leen del
  encabezado. Cada renglón debe coincidir con la tarifa oficial; el que no
  coincide queda fuera con su motivo y no detiene a los demás. Lo importado manda
  mientras no cambien sueldo, incidencias o la opción de ajuste anual; si sólo
  cambia la previsión se conserva. El Mensual de la segunda de diciembre no quita el
  ajuste anual de quien lo lleva.
- **Efecto en el pago.** El cambio de ISR modifica el sueldo y lo compensa la
  previsión social: el neto no cambia. Sin previsión, o si no alcanza, el neto
  refleja el ISR correcto. Con saldo a favor la retención de la quincena es cero.
  Si la persona tiene previsión en el control interno y la nómina no la trae, se
  detiene con su nombre aunque el ISR no cambie.
- **Guardado.** Los archivos y la fotografía conservan el cálculo con usuario,
  fecha y revisión; el servidor lo repite antes de guardarlo. Una quincena ya
  terminada no se recalcula sola si cambian sus datos: se pide en la pantalla.
  Consultar o comparar no guarda nada: sólo exportar, crear, preparar y aplicar
  una corrección (en una quincena terminada, el de las personas corregidas). Quien
  sólo puede proponer una corrección no guarda su ISR: se guarda al aprobarla, si
  sigue siendo el mismo.

Los valores fiscales (salarios mínimos, UMA, UMI, tarifa de ISR, subsidio, cesantía
y vejez, seguro de daños e impuesto sobre nóminas) viven en una sola tabla con
vigencia que leen pantallas y servidor; el administrador captura los del año
siguiente en Sistema → Valores fiscales, con fuente, fecha de publicación, vista
previa y confirmación. Cada cálculo usa los de su fecha de pago. Si faltan, la
nómina ordinaria se estima con los últimos y lo avisa; bajas, finiquitos,
aguinaldo, horas extra e ISR de segunda quincena se detienen e indican qué falta,
desde cuándo y quién lo captura. Los ya usados no se editan; un error se anula con
motivo. No se anotan proyecciones ni valores sin publicar.

Pruebas principales:

- `test_motores_nomina_separados.cjs`: huella de 8,064 escenarios semanales
  y 8,064 descuentos semanales capturados antes de la separación; quincena,
  incidencias, maternidad y créditos.
- `test_incidencias_quincenales.cjs`: captura y auditoría por quincena, sin
  duplicación de incidencias ni del ajuste mensual de ISR en el descuento.
- `test_correccion_fiscal_valores.cjs`: valores 2026 exactos, vigencia por fecha,
  bloqueos y captura del año siguiente.
- `test_motores_nomina_pg.cjs`: calendarios SQL independientes; no añade
  disparadores, permisos ni cambios a datos financieros.
- `test_isr_quincenal.cjs`: composición mensual y compensación de previsión.
- `test_isr_quincenal_automatico.cjs`: cálculo automático, ajuste anual por
  persona, lectura de los tres desgloses, nómina y pantalla.
- `test_isr_quincenal_automatico_pg.cjs`: el servidor y el navegador calculan lo
  mismo; guardado, permisos y fotografía (requiere las definiciones privadas).
- `test_modularizacion.cjs`: integridad de funciones y composición monetaria.

Los reportes y los cruces con datos reales se conservan en el espacio privado
de trabajo, fuera del repositorio público.
