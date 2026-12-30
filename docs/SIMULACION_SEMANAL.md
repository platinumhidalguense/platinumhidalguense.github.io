# Simulación semanal completa (S36 sintética, 09/12/2026)

Recorrido ficticio de una nómina semanal de lunes a sábado, ejecutado por una persona revisora independiente **sólo por la
interfaz**, sobre una copia aislada del esquema (sin filas de producción), con datos, cuentas, CLABE, documentos, pagos y
UUID sintéticos marcados como simulación. No se escribió en producción, no hubo transferencias, cheques ni timbrado reales.

## Entorno
- Copia del esquema de producción verificada por huella (funciones, políticas, triggers, permisos) en un Postgres local, con
  una pasarela compatible con el cliente (REST, autenticación, almacenamiento con las políticas de producción).
- Reloj simulado del servidor para vivir la semana día por día; el navegador usa la misma fecha.
- Integraciones externas (IA, SAT, banco, validación de identidad) sustituidas por adaptadores de prueba separados de
  producción. La lectura documental de CFDI (función propia de la plataforma) se ejecutó con su código real, sin red.
- Centro sintético, semana tomada del calendario NOI del centro (no ISO): S36 = 30/11–06/12/2026, pago viernes 04/12.

## Casos (10 personas sintéticas)
Alta a media semana; semana completa con transferencia; una falta; incapacidad EG de toda la semana con CFDI legítimo en cero;
INFONAVIT; FONACOT con prorrateo por días naturales al cruzar de mes; préstamo con saldo; baja con finiquito separado;
persona sin cuenta pagada con cheque; ingreso futuro que no genera salario ni obligación. Referencia de cálculo independiente
(sin código de la app) con la configuración fiscal vigente; resultado final: **sin diferencias** por persona ni por centro.

## Reglas corregidas o precisadas
- **Alta o reingreso a media semana:** la semana paga sólo los días naturales de vigencia (del ingreso al fin del periodo) con
  el mismo motor semanal; los días previos no se pagan ni cotizan, y la tarifa de ISR y el subsidio siguen siendo los del
  periodo semanal de pago. Antes se pagaba la semana completa y el NOI no conciliaba. Sus faltas e incapacidades se valúan
  sobre ese sueldo, junto con los días previos, en `descuentoFaltasDesdeIngreso`; si falta todos sus días, queda en cero (30/12/2026).
- **Finiquito:** los salarios pendientes entran al gravado del ISR en el asistente igual que en el papel del servidor.
- **CFDI timbrado de neto 0** con TipoNomina O se clasifica como nómina ordinaria (antes sólo sin timbre).
- **Cierre:** el diagnóstico de timbrado y el visor usan el neto verificado por la lectura documental, no sólo el total del
  documento importado.
- **Cuentas:** no se guarda una cuenta o CLABE de transferencia de otra persona (comprobación en servidor, sólo conteos); un
  activo por transferencia sin cuenta pide confirmación; aplicar cuentas exige permiso y comprueba la fila guardada.
- **Salud:** sin permiso de salud no se captura ni se envía a lectura un certificado de incapacidad.
- **Préstamos:** la vista previa de un abono aplica la regla de saldo del servidor.
- **Banco:** lo registrado por quien no concilia queda «por autorizar» (no fallido) y el conciliador lo retoma sin pagos nuevos.
- **Cheques:** el aviso de expedición sigue a la aplicación devuelta por el servidor; no afirma un pago no aplicado.
- **Dispersión:** el neto 0 aparece en «SIN PAGO · NETO EN CERO», fuera de transferencias y cheques.
- **NOI:** guardar una conciliación con diferencias ya no indica que se puede autorizar.

## Límites conocidos
- No existe generador de layout bancario: la dispersión es el Excel de proyección.
- La tarifa semanal de ISR (mensual × 84/365) difiere en centavos de la tabla de 7 días del Anexo 8 (÷30.4); no se pudo consultar
  la fuente oficial desde el entorno y el motor no se modificó.
- El criterio de días de vigencia para el alta a media semana debe confirmarse con un recibo NOI real de ese caso.
