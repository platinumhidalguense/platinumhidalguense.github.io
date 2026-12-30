# Motores de nómina

La periodicidad registrada en la ficha decide la asignación. No hay un segundo
campo de motor que pueda contradecirla.

| Componente | Responsabilidad |
| --- | --- |
| `52-motor-nomina-semanal.js` | Cálculo semanal, siete días, descanso proporcional, e ISR y subsidio con la cuenta exacta de NOI desde los pagos del 28/12/2026. Calendario de lunes a domingo y pago el viernes. |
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

## Parámetros de nómina: periodos semanales de otros días

`114-parametros-nomina.js` (Nómina → Parámetros de nómina) fija, por centro, los
días y la fecha de pago de dos nóminas seguidas. Sirve para el cambio de año: la
semana que lo cruza se paga en dos partes (por ejemplo, 4 y 10 días) en lugar de
dos semanas de 7. Sin parámetros guardados, todo se calcula en siete días como
siempre, al centavo.

| Concepto | Regla en un periodo de N días |
| --- | --- |
| Sueldo, IMSS e ISR | N días. El ISR eleva el gravable al mes con N × 12 ÷ 365, como en la semana. |
| Subsidio para el empleo | UMA mensual × porcentaje × N × 12 ÷ 365, si el ingreso llevado al mes no pasa del tope mensual. |
| Valores fiscales | Los vigentes en la fecha de pago. Si falta alguno, la pantalla y la proyección lo dicen; no se inventan. |
| Faltas | Cada una descuenta 7/6 de día con seis días laborables; nunca más que los días del periodo. |
| INFONAVIT y FONACOT | En proporción a los días. |
| Préstamos y descuentos fijos | Completos, o en proporción si así se elige. |
| Neto registrado a mano | Su diferencia con el cálculo se paga en proporción a los días. |

- La numeración de semanas no cambia: las dos partes ocupan las semanas que ya
  tenían, con otras fechas.
- El calendario guardado es la única fuente de los días. Proyección, faltas,
  incapacidades, créditos, banco y conciliación lo consultan; ninguna pantalla
  recalcula por su cuenta de lunes a domingo.
- Lo capturado con las fechas anteriores (incapacidades, suspensiones y ajustes de
  crédito) no se aplica en silencio: se mueve con su nómina o la detiene con un
  aviso de qué volver a guardar.
- Los días de un certificado IMSS van a la nómina de su fecha. Si ésta no tenía
  esa incapacidad se crea ahí, pendiente de recalcular, y si la otra se queda sin
  días se retira: ningún día sin salario se pierde al partir ni al volver a siete.
- El importe de una incapacidad semanal usa los valores fiscales del día de pago
  de su nómina, igual que el sueldo, y no los del día en que se captura.
- Una fecha de pago documentada en Calendario NOI es informativa: sólo la que se
  captura en Parámetros de nómina cambia los valores fiscales del periodo.
- No se puede cambiar una semana con cierre autorizado, horas extra o aguinaldo
  aplicados: primero se reabre o se retiran. Los pagos bancarios sólo se avisan.
- Un diferencial ya guardado que salió del control interno con los días anteriores
  se vuelve a calcular con los nuevos en el mismo guardado (la vista previa enseña
  el antes y el después). El que se puso a mano se conserva y se avisa. Lo hace
  sólo una cuenta que ve el control interno; con las demás queda el aviso.
- Si aun así queda uno guardado con otros días, la proyección lo dice en rojo, la
  ventana Diferenciales ofrece un botón para poner el de los días de hoy, y tanto
  «Por contratista» como la fotografía preguntan antes de seguir. Nada se cambia
  solo: pudo ponerse a mano así.
- Las faltas injustificadas que calculó el motor no estorban: conservan su fecha,
  pasan a la nómina que ahora tiene ese día y su importe se vuelve a calcular en el
  mismo guardado (la vista previa enseña el antes y el después de cada persona). Sí
  hay que anularlas y capturarlas de nuevo si llevan importe manual, son otro tipo
  de ausencia, un ajuste de un periodo anterior, una captura antigua sin calendario
  o coinciden con un certificado IMSS; igual las percepciones y los abonos.

### Unos con unos días y otros con otros en la misma nómina

En «¿A quién se aplica?» se elige todo el centro o sólo a quienes se marque, por
contratista o persona por persona. No hay ninguna regla fija por contratista: se
guarda la lista de personas elegidas.

- Cada persona elegida lleva sus propias fechas, días, fecha de pago y parámetros
  en las dos nóminas. Las demás siguen con los del centro. «Que sigan al centro»
  la regresa, sola o con todo su grupo; quitarle la palomita al editar no basta.
- La fecha de pago no se mueve al cambiar los días: queda la del centro o la que
  se escriba.
- El número de semana, el cierre, la fotografía, la conciliación con NOI y el banco
  siguen siendo uno por centro: dentro van las dos clases de renglones y cada uno
  de los elegidos lleva `periodo_propio` con sus fechas.
- Quien elige días iguales a los del centro también queda fijo: si después cambia
  el centro, esas personas conservan los suyos.
- Quien entra después sigue al centro hasta que se le agregue. Los quincenales no
  usan esta opción.
- El ISR, el subsidio y los valores fiscales salen de los días y de la fecha de
  pago de cada persona, con las mismas reglas al centavo de NOI. El INFONAVIT se
  divide entre los días del bimestre de su fecha de pago (si se paga antes o después
  de sus días, el del día más cercano): la semana completa del 28/12 al 03/01 que se
  paga el 30/12 retiene lo mismo que las demás de noviembre y diciembre, también en
  la retención doble y después del recálculo de enero. El aviso de retención que rige
  sigue siendo el vigente en su último día.
- En el código, las fechas de una persona se piden siempre con `periodoPropioDe`,
  `rangoPropioDe`, `rangoRetencion` o `calendarioNominaDe`; nunca con las del
  centro.
- En el Conciliador se pueden elegir a la vez los reportes NOI de cada grupo. Se
  cruzan juntos y cada archivo se revisa contra las fechas de su gente. Un renglón
  en ceros no cuenta si esa persona trae su neto en el otro reporte (se dice en
  pantalla); quien trae neto en los dos detiene la comparación.
- El desglose anual de ISR de NOI también es uno por grupo: vale el que tiene las
  fechas de cada persona.
- Límite conocido: si un grupo cierra el año en una nómina distinta a la de su
  centro, su ajuste anual de ISR no se puede registrar ahí.

## ISR de la semana al centavo con NOI

Desde los pagos del 28/12/2026 el ISR ordinario de la semana se calcula como en NOI, con
todos los decimales y un solo redondeo al final:

1. Factor = días × 12 ÷ 365. Ingreso del mes = gravable ÷ factor.
2. Renglón de la tarifa mensual por límite inferior. El excedente se mide desde el límite
   superior del renglón anterior (un centavo menos que el límite inferior).
3. Subsidio del mes (UMA diaria × 30.4 × porcentaje) sólo si el ingreso del mes no pasa del
   tope.
4. ISR = (impuesto del mes − subsidio del mes) × factor, a centavos y nunca negativo.

Antes se truncaba el subsidio de cada día (17.61) y también el impuesto. En siete días de
2026 casi siempre daba lo mismo; en una nómina de cuatro días a algunos salarios les faltaba
un centavo, y en la de diez días de enero de 2027, con el subsidio nuevo, la diferencia
sería de 7 u 8 centavos por persona con subsidio. Los pagos anteriores conservan su
redondeo: ya se hicieron, y las faltas guardadas entonces no cambian de importe.

Aguinaldo gravado, horas extra, ajuste anual y ajuste del mes parten de la misma función
(`isrOrdinarioSemanal`). El ajuste del mes resta lo que NOI retuvo en las semanas de
diciembre, así que pide la cuenta exacta también para ellas.

## Mes de 30.4 días por centro

NOI lleva el ingreso semanal al mes para aplicar la tarifa. En casi todos los centros lo
hace con 365 ÷ 12 días, igual que el motor; en alguno está configurado con 30.4 y el ISR
de la semana cambia unos centavos. Ese dato se guarda por centro en
`config.motores_nomina.SEMANAL.por_obra.<centro>.dias_mes`. Con él, el subsidio es la parte
proporcional del subsidio mensual y el tope se compara con el ingreso llevado al mes. Sin
él rige la sección anterior, con 365 ÷ 12. Sólo se registra después de comprobarlo con recibos
timbrados del centro. `desde` indica la primera nómina a la que aplica: las anteriores ya se
pagaron y sus faltas guardadas conservan su importe.

## Ajuste anual de ISR en la última nómina semanal del año

«Ajuste anual de ISR semanal» importa el «Desglose de ISR» Anual de NOI. Lo lleva sólo
quien viene en el archivo; los demás conservan la retención normal de la semana o llevan
el ajuste del mes.

- La última nómina del año es la que contiene el 31 de diciembre o, si ésa se paga en
  enero, la anterior. La determina el servidor con el calendario del centro.
- De NOI se guardan el gravable, el subsidio aplicado y el ISR retenido en el año. Al
  gravable se le resta el de esta nómina, para sumarle el que resulte al final: una falta
  que NOI no traía y se captura después recalcula sola el ajuste. Si NOI ya la traía hay que
  importar otra vez; la nómina avisa cuando lo ganado cambió después de importar.
- ISR de la nómina = ISR del año con la tarifa anual oficial − subsidio aplicado − ISR ya
  retenido. Si sale negativo, no se retiene nada y la diferencia queda como saldo a favor.
- La previsión no absorbe el cambio: lo refleja el neto de la persona.
- Si NOI calculó con otra tarifa anual (se comprueba reproduciendo su importe con los
  límites que trae el archivo), se avisa, se pide confirmar y se aplica la oficial. Un
  importe que no se puede reproducir no se guarda.
- La fotografía de la nómina se rechaza si falta el ajuste de alguien, si trae uno que ya
  no está guardado o si su importe no corresponde. Con el periodo autorizado no se cambia, tampoco
  desde otro centro al que se haya trasladado la persona.

### Ajuste del mes de diciembre

Es el «Ajustado» de NOI, para quien no trabajó el ejercicio completo (entró este año o fue
baja y reingreso) y por eso no lleva el anual. Se calcula y se confirma en la misma
pantalla; nadie lo lleva por sí solo y a quien tiene el anual no se le cambia.

- ISR de la nómina = tarifa mensual sobre todo lo gravado en diciembre − subsidio del mes −
  ISR ya retenido en diciembre. Si con todo lo del mes se rebasa el tope de ingresos, no
  hay subsidio y se devuelve el que ya se había aplicado en las semanas.
- Lo gravado en diciembre son los sueldos de sus nóminas, con las faltas registradas, más
  el aguinaldo gravado del mes. La semana que empieza en noviembre entra, igual que su
  retención, en proporción a sus días de diciembre. El aguinaldo se toma del CFDI vigente; si
  no lo hay, de lo aplicado en la nómina o de lo registrado en el conciliador.
- No se calcula, y se dice por qué, a quien entró, reingresó, cambió de centro o de salario
  diario en diciembre, tuvo horas extra gravadas o tiene su aguinaldo con dos importes
  distintos (por ejemplo, si falta registrar uno de sus CFDI). Tampoco a quien tiene un ajuste
  anual importado para otros días. Va persona por persona: lo que impide calcular a una no
  detiene a las demás.
- Si la última nómina del año termina en enero no se hace, ni calculado ni importado: no se
  sabe qué parte de su gravable es de diciembre. Se parte antes en «Parámetros de nómina».
- En esos casos, y siempre que NOI dé otro importe, se importa su desglose «Ajustado»: manda
  sobre lo calculado y sólo se guarda si se reproduce con la tarifa mensual oficial. Se acepta
  la lista en Excel y también el reporte de una persona por hoja, en Excel o en PDF; cambia
  sólo a quien viene en el archivo.
- Si algo de diciembre cambia después de guardarlo (una falta de una semana anterior, el
  aguinaldo) no se cambia solo: la pantalla y la vista previa de la proyección lo avisan y
  dicen cuánto sería el ISR, para volver a calcularlo.
- Si ya se le había retenido de más en el mes, el ISR de la nómina es $0.00; esa diferencia
  no queda como saldo a favor para nóminas siguientes.

### Saldo a favor: se compensa en las nóminas siguientes

A quien se le retuvo de más no se le paga la diferencia en la última nómina: se descuenta del
ISR de las nóminas semanales que se pagan en el año siguiente, en orden de pago, hasta
agotarla.

- El saldo sale de la fotografía de la última nómina del año y puede cambiar hasta que se
  autorice. Mientras no haya fotografía se usa el que trae el archivo de NOI y la pantalla lo
  avisa.
- Cada nómina compensa lo menor entre su ISR de la semana y lo que quede de saldo. La
  previsión no absorbe el cambio: sube el neto. Se ve en el resumen de la proyección, en la
  hoja «ISR COMPENSADO» y en la tabla de saldos de «Ajuste anual de ISR semanal».
- Generar la proyección aparta lo compensado; si después se genera una nómina anterior, la
  posterior cede. La fotografía de la nómina es el registro: lo que trae queda fijo, y si la
  persona sale de ella o deja de llevarlo, ese saldo se libera para la siguiente.
- El archivo de una nómina que ya tiene fotografía compensa lo que ésta trae. Si con los datos
  de hoy tocaría otra cosa, la proyección avisa que hay que prepararla otra vez.
- Una nómina que se pagó antes de guardar o corregir el ajuste anual no lo compensó: al
  prepararla después queda en cero y el saldo pasa a las siguientes.
- El saldo sigue a la persona si cambia de centro dentro de la misma empresa. En una nómina
  quincenal o en un finiquito no se compensa. Si el traslado, la baja o el paso a quincena se
  captura después del día de pago, lo compensado en esa nómina se conserva: ya se le pagó. Si
  la persona regresa y vuelve a figurar en esa fotografía, vale lo que la fotografía diga.
- Una nómina pagada o con fotografía conserva lo que compensó mientras su ISR no cambie, y el
  ajuste anual de quien ya compensó en ella no se puede quitar: se importa el corregido encima,
  aunque su salario haya subido después de esa última nómina: vale el salario de entonces, y al
  preparar otra vez esa nómina se puede conservar lo pagado si su ISR no cambia.
  Si baja y ya se había compensado más, la tabla muestra la diferencia.
- El ajuste del mes no deja saldo a favor.
- Sólo se compensa el ISR del sueldo de la semana, no el de horas extra ni el de aguinaldo.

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

La tabla se lee al entrar, cada quince minutos y antes de calcular una nómina. Si no se
puede leer, la nómina no se calcula ni se exporta: el respaldo del programa sólo trae
2025 y 2026. En lo que sigue abierto, la proyección avisa sin cambiar importes: qué
valor de los que mueven ese pago falta (el seguro de daños y la UMI, sólo si la
retención va por días), quién quedó debajo del salario mínimo del día de pago y a cuántas
personas se les recalculó el neto con esos valores. Un salario nuevo se captura cuando ya rige
y la nómina anterior ya está autorizada, porque mientras siga abierta también la cambia.

La nómina semanal paga el neto registrado en la ficha. Desde los pagos de 2027, si ese neto lo
calculó la plataforma (coincide, con menos de un peso de diferencia, con el que daba el motor con
su salario diario y su SDI en alguna vigencia de los valores fiscales), se vuelve a calcular con los
valores de la fecha de pago: al cambiar el subsidio, la tarifa o la UMA no hay que tocar las fichas.
Un neto que no sale de esa cuenta es pactado o capturado a mano y se paga tal cual. La ficha no
cambia; las nóminas de 2026 tampoco. Proyección, faltas, incapacidades, banco, conciliación y
diferenciales sugeridos parten de `sueldoDelPeriodo`. La quincena conserva sus reglas.

Si el salario diario y el neto no coinciden, la ficha lo dice y ofrece «Usar ese neto»; nunca lo
cambia sola, porque puede ser pactado. Al guardar un salario diario nuevo con el neto anterior pide
confirmarlo, y la proyección señala a quien tiene un neto menor al de su salario.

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
- `test_isr_semanal_noi_exacto.cjs`: ISR de la semana al centavo con NOI en nóminas de 4, 7 y
  10 días, importes anteriores conservados y misma cuenta en aguinaldo y horas extra.
- `test_isr_anual_semanal.cjs` y `test_isr_anual_semanal_pg.cjs`: mes de 30.4 días, lectura del
  desglose anual, nómina, pantalla, servidor y fotografía (el segundo requiere las
  definiciones privadas).
- `test_isr_mes_semanal.cjs` y `test_isr_mes_semanal_pg.cjs`: ajuste del mes de diciembre,
  calculado o importado de NOI, con las mismas comprobaciones.
- `test_modularizacion.cjs`: integridad de funciones y composición monetaria.

Los reportes y los cruces con datos reales se conservan en el espacio privado
de trabajo, fuera del repositorio público.
