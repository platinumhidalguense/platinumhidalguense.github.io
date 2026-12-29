# Aguinaldo pagado por partes: finiquitos y segunda parte

Versión 2026-12-10.4. Aplica a la nómina extraordinaria de aguinaldo conciliada en el **Conciliador de aguinaldo**.

## Reglas

1. **Lo pagado se toma de los comprobantes.** La primera parte cuenta como pagada solo cuando sus comprobantes BBVA están
   registrados en el expediente. Se puede registrar un pago ya realizado aunque NOI siga pendiente. Un renglón con fecha
   futura se rechaza. El avance de paso, los timbrados y los cheques siguen exigiendo NOI en cero.
2. **Finiquito de una baja posterior al pago.** El aguinaldo del finiquito es el devengado a la fecha de baja menos lo pagado
   en la nómina extraordinaria hasta esa fecha.
   - Si lo pagado excede lo devengado, el aguinaldo del finiquito queda en $0. El excedente se informa y no se descuenta de
     vacaciones, prima ni salarios.
   - La exención del pago anterior se cuenta en proporción a lo que se resta.
3. **Ciclo nuevo.** Tras una baja anterior, el trabajador cuenta como nuevo. El finiquito de esa baja no se resta como
   aguinaldo pagado ni consume la exención de ISR del ciclo actual. La baja que se está calculando tampoco se acredita contra
   sí misma.
4. **Finiquitos ya registrados.** En el paso 2 del expediente, o en el botón «3. Actualizar finiquitos» de PTU / Aguinaldo, «Finiquitos de bajas con aguinaldo pagado» muestra cada
   finiquito antes y después del cambio. «Actualizar» (administración o contadora autorizada; protegido por una huella de la
   vista previa por persona; se revisa y actualiza por tandas, y una persona con error no detiene a las demás) solo actúa sobre finiquitos sin pago (cheque pendiente o sin cheque, sin transferencia autorizada ni pagos
   aplicados) y hace lo siguiente:
   - crea una nueva revisión del papel (la anterior se conserva);
   - corrige la ficha, el cheque pendiente y la obligación;
   - registra la auditoría y la bitácora.

   La revisión empieza por las bajas más recientes y muestra cada una en cuanto el servidor la calcula. Se puede actualizar
   sin esperar a que termine: la revisión se detiene mientras se guarda y después sigue con las que faltan. Lo que se puede
   actualizar aparece arriba.

   Si el ISR fue capturado de NOI y cambia el gravado, el finiquito se señala para recalcularlo en su ficha.
5. **Segunda parte.** «Enviar a conciliación» desde una corrida recalculada de un solo pago, con fecha posterior, sobre el
   expediente con la primera parte pagada, abre una vista previa:
   - **Parte 1:** lo pagado.
   - **Parte 2:** el total recalculado menos lo pagado.
   - **Bajas:** reciben solo lo pagado y quedan «en finiquito». NOI no las trae, no son diferencia y el cierre las acepta.
   - **Personas que no están en la corrida:** conservan su total.
   - **Lo pagado mayor que el recalculado:** se marca como error y no se registra.

   Al confirmar, el expediente queda en dos partes y se vuelve a cargar el NOI con el aguinaldo total recalculado. Al registrarla
   se descarga el Excel de dispersión de la parte 2. El paso 2 descarga el Excel de cada parte (o del pago único) con los
   importes de la conciliación, separado en transferencia, cheque y sin cuenta; omite a quien ya cobró esa parte y avisa si la
   cuenta de la ficha cambió después de la fotografía.
6. **Bajas posteriores a un pago que ya cobraron su aguinaldo** (aplica a cualquier centro, con pago único o en partes). La
   corrida solo trae activos, así que quien cobró y después causó baja no está en la fotografía. Al cargar sus comprobantes
   en el paso 2, el conciliador los detecta (baja con fecha igual o posterior al pago) y ofrece «Agregar baja(s) pagada(s) a
   la fotografía»:
   - quedan «en finiquito», con lo pagado como aguinaldo exento;
   - si el importe supera 30 UMA, se deben incluir desde la corrida, para tomar su desglose fiscal.

   Después se registra su pago y «Actualizar finiquitos» deja el aguinaldo del finiquito en $0 si ya cobró completo. El
   excedente no se descuenta de otros conceptos.

7. **Dispersión pagada sin comprobante bancario** (paso 2, «Registrar dispersión declarada»). Si una dispersión se pagó
   tal cual la proyección y no se tiene el comprobante del banco, administración o contabilidad carga el Excel de la
   proyección pagada (hoja «PAGO dd-mm-aaaa» o «PARTE k dd-mm-aaaa»; el concentrado de dos partes no se lee):
   - solo se declaran las transferencias del centro; las de cheque, sin cuenta o de otro centro quedan fuera;
   - si el subtotal de transferencias del Excel no cuadra con sus renglones, o es de otro ejercicio, no se registra;
   - cada renglón se compara contra la fotografía por número, nombre, últimos 4 de la cuenta y neto. Un número repetido,
     una persona que no está en la fotografía, un cheque vigente o un pago distinto ya registrado bloquean el registro. Las
     diferencias de nombre, cuenta, forma de pago o neto se confirman renglón por renglón;
   - se pide la fecha del pago, el motivo (mínimo 15 caracteres) y la declaración de quien registra;
   - si se tiene el **comprobante general** de BBVA Net Cash (resumen del lote «Nómina dispersión · Operación
     autorizada»: cifra de control, número de registros, fecha de aplicación y folio, sin detalle por persona), se carga
     también en PDF. Su fecha de aplicación es la fecha de pago y reemplaza la de la hoja (si se quita el comprobante,
     vuelve la fecha de la hoja). Debe coincidir con la
     proyección en número de registros, total y fecha de pago, y su estado debe ser de operación ejecutada (Enviado,
     Aplicado, Procesado, Liquidado, Pagado, Ejecutado, Operado, Completado, Depositado o Abonado; cualquier otro, como
     «En proceso», «Programada», «Vencida» o «No autorizada», o con calificativo, como «Enviada parcialmente», no ampara
     el pago). Si no coincide no se registra (se
     corrige, se carga el correcto o se quita). La fecha de creación, si se lee, no puede ser posterior a la de aplicación
     ni de más de 60 días antes. Queda archivado con su huella, ligado a cada pago, a la bitácora y a la referencia del
     finiquito («con comprobante general BBVA folio …»), y el flujo general de comprobantes ya no lo lee ni lo modifica.
     Respalda una sola proyección (también al volver a declararla tras anular; para respaldar otra proyección tras
     anular, se descarga de nuevo del banco), y su folio (o folio único) tampoco puede
     respaldar otra declaración vigente de la empresa aunque el PDF se descargue otra vez o se registre al mismo tiempo en
     otro expediente; el aviso nombra el folio o el folio único que ya está en uso. Anulada esa declaración (aunque el
     banco ya hubiera sustituido alguno de sus pagos), el folio queda libre. Si el PDF trae dos folios distintos, no se
     adivina cuál es. Si ese PDF trae el detalle por persona (algún importe de operación, aunque sea de una sola persona
     y no diga «MXN»; no cuentan los porcentajes, fechas, horas, la descripción ni los montos del resumen con su
     etiqueta, como cifra de control, comisión, IVA, total o saldo), o ya se leyó con operaciones como comprobante BBVA,
     se carga como comprobante BBVA.
     Cargado por error en «Comprobantes BBVA», el resumen se avisa que va en la dispersión declarada;
   - los pagos quedan como transferencias exitosas marcadas «declarada sin comprobante bancario», con quien declaró, cuándo
     y por qué. El finiquito los resta como aguinaldo pagado y su referencia lo indica. A una baja con fecha igual o
     posterior a la fecha programada de su parte se le restan aunque la fecha declarada (o la del comprobante que
     sustituyó al declarado) sea posterior a la baja. Si la persona ya tenía una baja anterior a la dispersión, su renglón
     se confirma con el aviso de revisar su finiquito, que no resta ese pago;
   - en dos partes, la fecha del pago debe quedar del lado de su parte. En un pago único, la dispersión declarada es ese
     pago cualquiera que sea su fecha (por ejemplo, el comprobante general con fecha de aplicación posterior a la
     programada). Si no es la fecha programada, se confirma. Una transferencia que el banco rechazó para esa persona se
     confirma renglón por renglón;
   - si después llega el comprobante BBVA, cada operación sustituye a un pago declarado solo si su renglón lo indica, y solo
     administración o contabilidad puede hacerlo. Al cargar el comprobante, la operación de la misma persona, fecha e
     importe queda marcada sola; con otra fecha u otro importe se pregunta renglón por renglón. En un pago único
     declarado en o antes de la fecha programada, una operación posterior puede ser la segunda parte: no se marca sola y
     conserva el aviso de segunda parte. Si se declaró después (por ejemplo, con la fecha de aplicación del comprobante
     general), toda operación de esa persona se decide en su renglón (la de misma fecha e importe se marca sola). Al
     registrarla, el declarado queda rechazado con la referencia del pago bancario y no se duplica;
   - una operación exitosa que puede ser la de un pago declarado vigente no se registra sin indicar si lo sustituye o si es
     «otra operación» (que se suma al declarado, con bitácora; vale solo si así la registró el servidor y solo frente a la
     parte de ese declarado). Puede serlo si es del mismo día, en cualquier parte; en un pago único, toda operación en o
     antes de la fecha programada y, si se declaró con una fecha posterior a la programada, cualquier operación (si se
     declaró en o antes de esa fecha, lo posterior puede ser la segunda parte); en dos partes, si
     es de la misma parte o cae en la ventana de la parte declarada (la parte 1 antes de la fecha de la parte 2; la parte 2
     después de la de la parte 1), porque el banco pudo ejecutarla tarde y la parte del comprobante se asigna por cercanía.
     Solo administración o contabilidad lo indica; a un operador esos renglones se le quitan de la selección. Si el
     comprobante trae el rechazo y el reintento exitoso del mismo día, se marca el exitoso. Al marcar que sustituye a un
     declarado de otra parte, la operación pasa a esa parte;
   - si el comprobante muestra esa transferencia RECHAZADA en la fecha declarada o después y se marca (la de misma fecha e
     importe se marca y selecciona sola), al registrarla se retira la declaración y el aguinaldo vuelve a quedar pendiente.
     Un rechazo sin marcar se registra sin tocar la declaración (puede ser otra transferencia, p. ej. la segunda parte).
     Si ese rechazo es de la fecha del declarado o posterior y a su alcance, solo administración o contabilidad lo
     registra (decide si retira la declaración); uno anterior al declarado es otro intento y lo registra cualquiera. Si
     el pago se declaró después de la fecha programada de su parte (pago único o dos partes, también ya registrada la
     segunda parte), esto aplica desde esa fecha programada (el banco pudo rechazarla desde entonces), y un rechazo
     anterior a esa fecha es otro intento;
   - en un pago único, al declarar, cuenta como «ya registrado» lo registrado en o antes de la fecha programada, lo de la
     misma fecha que se declara, otro pago declarado y el comprobante que sustituyó a un pago declarado. Lo demás,
     posterior a la fecha programada, puede ser la segunda parte (aún sin registrar): no cuenta como «ya registrado» y el
     renglón se confirma con la explicación. Si lo que se declara después de la fecha programada choca con un pago único
     ya registrado y la proyección era en realidad la segunda parte, el aviso indica registrarla primero desde la corrida
     y declararla como parte 2. En dos partes, un pago de la otra parte que puede ser esta dispersión también se
     confirma. El pago declarado y el comprobante que lo sustituyó cuentan como la primera parte, también al registrar la
     segunda parte: si el banco ejecutó la primera días después de la fecha programada, siguen siendo la primera parte y
     no se reubican. Por eso la segunda parte debe llevar una fecha posterior a la de los pagos declarados vigentes de la
     primera (sus comprobantes BBVA de la misma fecha se confundirían con la segunda parte);
   - «Anular» devuelve los pagos declarados a pendientes, con motivo. Los que ya sustituyó su comprobante siguen pagados.
     También se anula una declaración que el banco rechazó por completo («Retirada»). El mismo Excel puede volver a
     declararse, por ejemplo con la fecha corregida, y el intento anterior queda en el historial. Un rechazo bancario del
     mismo día e importe que un pago declarado anulado o retirado se registra sin pedir vincularlo. Al volver a declarar,
     a quien ya cubre el comprobante que sustituyó su declarado (aunque el banco pagara otro importe) no se le duplica, y
     una «otra operación» indicada frente a esa misma parte no cuenta como lo pagado de la dispersión (se confirma). No se
     anula una declaración con la que la fotografía ya dejó a una baja «en finiquito» (por la segunda parte o por
     «Agregar bajas pagadas»): lo restante va en su finiquito y anularla la dejaría sin pago en el expediente. Sí se anula
     la de una parte en la que esa baja no recibe nada (por ejemplo, una segunda parte declarada por error). Si en
     ese caso el banco rechaza la transferencia declarada y se marca, la declaración se retira (el finiquito vuelve a
     calcular el aguinaldo completo); el expediente no cierra mientras esa baja figure sin pago, salvo que la segunda
     parte se vuelva a registrar antes de que tenga pagos, timbrados o cheques;
   - solo este flujo marca un archivo como dispersión declarada. El flujo general de comprobantes no puede imitarla,
     sobrescribirla ni vincular un comprobante a un pago declarado;
   - en un expediente de dos partes se elige la parte; por omisión, la del título de la hoja o la programada en su fecha;
   - la lista conserva cada intento, incluso los anulados, con quién declaró, por qué y su situación;
   - al cerrar el expediente se avisa cuántos pagos siguen declarados sin comprobante.

## Pruebas

- `scripts/test_conciliador_aguinaldo_ui.cjs`: registro de pagos con NOI pendiente y panel de finiquitos.
- `scripts/test_correccion_aguinaldo_conciliador.cjs`: revisión de finiquitos por tandas, orden por baja más reciente y
  actualización sin esperar al resto.
- `scripts/test_conciliador_aguinaldo_segunda_parte_ui.cjs`: vista previa, confirmación, NOI con bajas «en finiquito»,
  dispersión de la parte 2, bloqueos y bajas pagadas fuera de la fotografía.
- Escenario PostgreSQL de servidor en el sandbox local, con datos sintéticos. No se publica.
- `scripts/test_aguinaldo_dispersion_declarada_ui.cjs`: lector de la proyección pagada (corrida fiscal e interna, pago
  único y dos partes, formato anterior, subtotal alterado, otro ejercicio y otro centro), lector del comprobante general
  y, con las definiciones privadas, el flujo completo en la interfaz con datos ficticios.
- `scripts/test_aguinaldo_dispersion_declarada_pg.cjs`: escenario PostgreSQL de la dispersión declarada con datos
  ficticios, incluido el pago único declarado con la fecha de aplicación del comprobante general, su segunda parte
  (posterior a la declarada), el finiquito de una baja posterior a la fecha programada, el rechazo desde la fecha
  programada, el folio liberado al anular y la actualización desde una versión anterior del ajuste de la segunda parte.
  Requiere las definiciones privadas.

## Un solo recorrido y un solo importe

- **PTU / Aguinaldo** tiene tres botones en orden: «1. Calcular corrida», «2. Conciliar y pagar» y «3. Actualizar finiquitos»,
  con un renglón que dice en qué va el centro.
- En la corrida, toda persona lista queda seleccionada. Quien se quita a mano o tiene un pendiente aparece por nombre en los
  pasos 2 y 4, y se confirma antes de generar un archivo o de enviar.
- El archivo para pagar es «Archivo de pago (fiscal)»: lleva los mismos importes que el Excel para firmas y la conciliación. La
  «Proyección interna» es un presupuesto con 30 UMA completas por persona y no se usa para pagar.
- Si alguien de la corrida ya cobró, el archivo de pago no se descarga: se registra la segunda parte o se quita a esa persona.
- Sin parte gravada no hay ISR que calcular: la persona queda lista aunque falte la base del impuesto de su periodicidad.
- Fechas propuestas: viernes, o el día hábil anterior, sin pasar del 19 de diciembre mientras se pueda (art. 87 LFT: antes del
  día veinte). Se pueden cambiar.
- Varios comprobantes se leen juntos: los que coinciden completos se registran de una vez y los demás muestran su motivo.
- Los cheques se numeran en serie y se expiden juntos. Siguen aparte de Gestión de Cheques.
