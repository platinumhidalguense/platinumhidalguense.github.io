# Baja y finiquito

En la ficha confirmada, **Dar de baja** abre Datos de la baja, Calcular finiquito y vincular el papel, y Revisar y confirmar. La cabecera mantiene la acción al cambiar de sección. Para un trabajador dado de baja se muestra **Ver baja y finiquito**.

| Acción | Entrada | Resultado |
|---|---|---|
| Dar de baja | Cabecera de la ficha | Borrador para el ciclo vigente y el centro de la ficha |
| Simular prestaciones | Incidencias y prestaciones | Calculadora de consulta con la fórmula vigente |
| Retomar baja y finiquito | Papel de prestaciones guardado | Mismo recorrido con la fecha y el papel de referencia |
| Ver baja y finiquito | Cabecera o papel de un ciclo anterior | Operación registrada, papel vinculado, expediente, historial y seguimiento de pago |
| Imprimir documento (de separación) | Resultado de la baja o generador existente | Documento según la causal y fecha efectiva confirmadas |
| Corregir importe | Ver baja y finiquito, o Papeles de prestaciones → Ficha distinta del cheque | Importe corregido en la ficha y en el cheque pendiente, con motivo, autor y valor anterior |

El paso de cálculo consulta la ficha, los descuentos, el ajuste NOI, el papel y la evidencia de prestaciones pertinentes. Si el papel y la propuesta coinciden, se conserva su revisión. Una diferencia de D001, fecha, días, retenciones o neto queda visible en la revisión. La confirmación del ISR manual sigue el contrato de Papeles de prestaciones. El neto conciliado requiere confirmación y una referencia.

## Qué propone el cálculo

`prestaciones_fuentes` entrega el saldo de vacaciones a la fecha de baja y es la única fuente de la pantalla, del papel y de la validación del servidor.

- **Días trabajados de la última semana:** del inicio del periodo (o del alta) a la baja, menos las ausencias registradas. Si la baja es el primer día de la semana o la semana ya tiene un pago de nómina, propone cero y explica por qué. Siempre se confirman, aunque sean cero.
- **Vacaciones y prima del último aniversario:** los días ganados al cumplir el año menos los registrados como gozados, y la prima del 25 % menos los pagos registrados. Se suman a la parte proporcional del año en curso, de la que se resta lo ya disfrutado por adelantado. Cambiar lo propuesto exige un motivo.
- **Años anteriores:** se muestran como «Pendientes de años anteriores según el registro», con el detalle por año, y no se suman solos. Quien captura decide si se incluyen y por qué. Los años cumplidos antes de 2023 usan la tabla de días que regía entonces.
- **Tipo de separación:** renuncia con quince años cumplidos, despido justificado y defunción preseleccionan la prima de antigüedad (12 días por año, con el salario topado a dos salarios mínimos). Con «OTRO» hay que elegirlo. Elegir el finiquito ordinario cuando la causal genera la prima exige explicar por qué no se paga.
- **Neto distinto del cálculo:** cuando la diferencia rebasa el mayor entre 1 % del cálculo y 50 pesos, la confirma el administrador y se guarda el motivo.

Decisiones a confirmar: el orden en que se aplican los días gozados (primero al año recién cumplido, después a los más antiguos y al final como anticipo), la prescripción de los años anteriores y el séptimo día proporcional de la última semana, que no se incluye.

## Importe registrado

Después de registrar la baja, el importe no se edita en la ficha ni al imprimir la carta. **Corregir importe** pide el importe y el motivo, y lo aplica el administrador o la persona autorizada para eliminar cheques; una diferencia mayor que la regla anterior requiere al administrador. Si hay un cheque expedido, una transferencia o un pago aplicado, la ficha sólo puede igualarse a ese importe. La corrección queda en la bitácora y en el resultado de la baja. **Ficha distinta del cheque** enumera las bajas cuyo importe no coincide con el cheque de finiquito del mismo ciclo.

Los documentos de una persona que sigue activa se imprimen con la leyenda de borrador.

## Registro

La RPC `control_baja_finiquito` ofrece `CONTEXTO`, `CONFIRMAR`, `ESTADO` y `VER`. La confirmación valida los permisos y la huella de fuentes del borrador, toma los candados del periodo y registra la baja, el papel o la separación validada, la bitácora `FINIQUITO_APLICADO` y, si corresponde, el cheque pendiente. La proyección lee el evento con la fecha efectiva que ya consume. El historial y las reglas de cierres se aplican mediante sus triggers vigentes.

La operación utiliza un identificador persistente y una restricción por trabajador y ciclo. Después de una respuesta perdida, el frontend consulta `ESTADO` antes de enviar la misma operación. La consulta de un papel aplicado se hace por el ID y la huella que quedaron vinculados.

Un alta o reingreso y baja en la misma semana mantiene la verificación de servicio efectivo. Para servicio pendiente se ofrece gestión posterior del pago. La opción de transferencia exige un destino vigente y un importe que cuadre. El documento puede generarse desde la baja registrada. IMSS y entrega o dispersión se consultan en sus controles.

Las pruebas de interfaz usan DOM sintético. Las pruebas de la transacción usan PostgreSQL aislado con personas ficticias. El archivo de migración y los contratos técnicos usados para la prueba se guardan fuera del conjunto público.
