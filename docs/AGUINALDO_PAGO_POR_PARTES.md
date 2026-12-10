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
4. **Finiquitos ya registrados.** En el paso 2 del expediente, «Finiquitos de bajas con aguinaldo pagado» muestra cada
   finiquito antes y después del cambio. «Actualizar» (administración o contadora autorizada; protegido por una huella de la
   vista previa) solo actúa sobre finiquitos sin pago (cheque pendiente o sin cheque, sin transferencia autorizada ni pagos
   aplicados) y hace lo siguiente:
   - crea una nueva revisión del papel (la anterior se conserva);
   - corrige la ficha, el cheque pendiente y la obligación;
   - registra la auditoría y la bitácora.

   Si el ISR fue capturado de NOI y cambia el gravado, el finiquito se señala para recalcularlo en su ficha.
5. **Segunda parte.** «Enviar a conciliación» desde una corrida recalculada de un solo pago, con fecha posterior, sobre el
   expediente con la primera parte pagada, abre una vista previa:
   - **Parte 1:** lo pagado.
   - **Parte 2:** el total recalculado menos lo pagado.
   - **Bajas:** reciben solo lo pagado y quedan «en finiquito». NOI no las trae, no son diferencia y el cierre las acepta.
   - **Personas que no están en la corrida:** conservan su total.
   - **Lo pagado mayor que el recalculado:** se marca como error y no se registra.

   Al confirmar, el expediente queda en dos partes y se vuelve a cargar el NOI con el aguinaldo total recalculado. El paso 2
   descarga el Excel de dispersión de la parte 2.
6. **Bajas posteriores a un pago que ya cobraron su aguinaldo** (aplica a cualquier centro, con pago único o en partes). La
   corrida solo trae activos, así que quien cobró y después causó baja no está en la fotografía. Al cargar sus comprobantes
   en el paso 2, el conciliador los detecta (baja con fecha igual o posterior al pago) y ofrece «Agregar baja(s) pagada(s) a
   la fotografía»:
   - quedan «en finiquito», con lo pagado como aguinaldo exento;
   - si el importe supera 30 UMA, se deben incluir desde la corrida, para tomar su desglose fiscal.

   Después se registra su pago y «Actualizar finiquitos» deja el aguinaldo del finiquito en $0 si ya cobró completo. El
   excedente no se descuenta de otros conceptos.

## Pruebas

- `scripts/test_conciliador_aguinaldo_ui.cjs`: registro de pagos con NOI pendiente y panel de finiquitos.
- `scripts/test_conciliador_aguinaldo_segunda_parte_ui.cjs`: vista previa, confirmación, NOI con bajas «en finiquito»,
  dispersión de la parte 2, bloqueos y bajas pagadas fuera de la fotografía.
- Escenario PostgreSQL de servidor en el sandbox local, con datos sintéticos. No se publica.
