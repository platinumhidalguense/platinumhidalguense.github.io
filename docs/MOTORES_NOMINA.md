# Motores de nómina

La periodicidad registrada en la ficha decide la asignación. No hay un segundo
campo de motor que pueda contradecirla.

| Componente | Responsabilidad |
| --- | --- |
| `52-motor-nomina-semanal.js` | Cálculo semanal, siete días, descanso proporcional, subsidio y redondeos semanales validados. Calendario de lunes a domingo y pago el viernes. |
| `53-motor-nomina-quincenal.js` | Calendario natural de quincena, días fiscales configurados, ISR ordinario e integración del ajuste mensual confirmado. |
| `54-asignacion-motores-nomina.js` | Selección por periodicidad y adaptación del formulario. |
| `08-retenciones-incidencias.js` | Servicio común de INFONAVIT y FONACOT, vigencias, ajustes por periodo y días adicionales. Consulta el calendario del motor seleccionado. |
| `48-isr-mensual-quincenal.js` | Acumulados mensuales, confirmación de fuentes, compensación de previsión y composición de segunda quincena. |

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

Las proyecciones siguen componiendo salarios y retenciones registrados, más
las fuentes confirmadas de ISR. Sus fotografías nuevas incluyen el motor y el
perfil utilizados como metadatos. Las fotografías históricas permanecen intactas.
El cálculo ordinario sin acumulados no sustituye la autorización de segunda
quincena: ésta conserva la validación mensual existente.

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
- `test_modularizacion.cjs`: integridad de funciones y composición monetaria.

Los reportes y los cruces con datos reales se conservan en el espacio privado
de trabajo, fuera del repositorio público.
