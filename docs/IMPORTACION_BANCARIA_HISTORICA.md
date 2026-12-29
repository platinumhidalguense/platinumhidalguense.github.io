# Importación bancaria actual e histórica

La entrada **Pagos y conciliación → Importar pagos bancarios** recibe PDF globales,
individuales y varios originales. Empresa, centro, año, periodicidad, periodo y
concepto se eligen antes de archivar. La fecha bancaria se conserva por separado.

El archivo se guarda antes de leerlo. El lector tradicional existente trabaja por
página; el complementario recibe sólo la página pendiente. Las lecturas correctas
y las revisiones ya guardadas sobreviven a fallos y reintentos. Los originales del
flujo anterior también pueden recuperarse, conservando sus pagos existentes.

### Un PDF que no parece del periodo elegido

Antes de subirlo se compara lo que dice el comprobante (fechas de aplicación,
semana y año) con el periodo elegido. Si no coincide se pregunta de qué periodo
son los pagos: pasarlo a su periodo, confirmar que sí son del elegido (un pago
tardío) o no subirlo. La confirmación queda en la lectura del original con la
persona, la fecha y las fechas bancarias que confirmó. Mientras no se confirme,
ni «Registrar lo listo» ni la confirmación del original registran esos renglones,
también en los originales archivados antes de esta regla. No se pregunta por lo
que el banco aplica el día hábil siguiente al periodo (si el lunes es descanso
obligatorio, el martes). Manda lo que dice el PDF: el nombre del archivo sólo
cuenta si el PDF no dice su semana, y nunca da por buenas unas fechas ajenas.

## Confirmación y trazabilidad

La vista previa muestra identidad, cuenta, referencia, importe, periodo y ciclo,
obligación, saldo y acción del cheque. Sin obligación verificable se registra la
evidencia con vínculo pendiente. Un reingreso posterior no sustituye el ciclo del
finiquito anterior. Sin fotografía, la fuente fiscal verificada y el cálculo
histórico aplicado deben acreditar el finiquito; no se fabrica una nómina.

## Orden del proceso: conciliar, dispersar, subir comprobantes, timbrar

La base para aplicar un comprobante es, en este orden: la obligación ya existente
de la persona, el recibo timbrado verificado o el renglón de la **conciliación NOI
guardada** de su periodo (sistema y NOI iguales al centavo). No hace falta autorizar
el cierre ni timbrar antes de subir los comprobantes.

- El renglón conciliado crea la obligación al confirmar el pago. El timbrado y la
  autorización posteriores adoptan esa misma obligación con sus aplicaciones: no se
  crea otra ni se registra dos veces el pago.
- Sin conciliación NOI guardada, cierre autorizado ni recibo: si la persona tiene
  obligación en otra semana cercana, la operación espera sin registrarse; si no
  tiene ninguna, el pago queda registrado con «Vinculación pendiente». En ambos
  casos, cuando aparece su obligación el original vuelve a la lista de pendientes
  y «Registrar lo listo» lo concilia con el mismo pago, sin volver a cargar el PDF.
- No hay tolerancia: un centavo de diferencia queda como parcial o excedente por
  revisar.
- La previsión social no está en NOI. Si el depósito la incluye (o la trae aparte),
  el pago queda registrado como «Incluye previsión · se aplica después de autorizar».
  Al autorizar la semana en curso se aplica completo, nómina y previsión; si la
  semana ya terminó, se aplica con «Registrar lo listo» después de autorizar.
- Un solo depósito por la suma exacta de nómina y finiquito de la semana queda
  registrado con «Vinculación pendiente»; no se aplica como parcial de uno de ellos.
- Pagar un finiquito por transferencia antes de autorizar no vence la fotografía
  de la semana; cualquier otro cambio de fuentes sí la vence, como siempre.
- Una transferencia parcial conserva el cheque pendiente de la persona: se sustituye
  sólo cuando lo transferido cubre la obligación completa.
- En «Varios periodos», si la semana anterior todavía debe a la persona el mismo
  importe, la operación no se asigna sola a la semana de la fecha bancaria: se
  decide en «Resolver operación» o se sube el original con su semana elegida.
- Si el renglón NOI deja de coincidir después de crear la obligación, no se aplican
  más pagos sobre ella hasta revisar la fuente; lo aplicado se conserva.
- Un depósito cuyo importe es el aguinaldo de la persona en un folio vigente no se
  aplica como parcial de nómina: se concilia en su folio con el mismo PDF. Una vez
  conciliado ahí, el original deja de contarlo como pendiente.

La confirmación del servidor utiliza los registros canónicos de pagos,
obligaciones, evidencias y aplicaciones. La operación y sus relaciones se
consultan desde el conciliador, visor, saldos, historial y respaldo. Los permisos
de archivo y de conciliación se comprueban por separado.

- Pendiente sin folios, completamente cubierto: cancelación interna conservada y
  auditada, con motivo «Sustituido por transferencia conciliada».
- Expedidos o pendientes con número/consecutivo: confirmación del cheque concreto
  antes de sustituirlo. Conservar deja evidencia y conflicto por resolver.
- Entregados o protegidos: permanecen intactos; requieren el procedimiento autorizado.
- Parcial: aplicación verificable y saldo restante. Nunca se suma una cobertura
  de cheque y otra bancaria para contar dos veces el mismo finiquito.
- Global más individual compatible: reutilización de la misma operación. Otra
  transferencia exige referencia distinta y soporte explícito.
- Previsión autorizada y neto fiscal: obligaciones separadas, aunque un depósito
  cubra exactamente ambas. La previsión no se convierte en importe timbrado.

La cancelación interna no realiza gestiones bancarias. Confirmar evidencia no
dispersa dinero ni marca el cierre como pagado. Las fotografías y los importes
autorizados conservan sus controles.

## Organización y verificación

Los módulos 78 y 79 contienen el servicio recuperable y su interfaz; las entradas
anteriores delegan al mismo flujo. Los lectores fiscales, bancarios y motores
originales se mantienen. El servidor revalida permisos, fuentes y versiones, y
resuelve aplicación/cancelación en la misma transacción por operación.

Pruebas nuevas: servicio, interfaz DOM, adaptador complementario y PostgreSQL
aislado. El paquete SQL y Edge es privado; las suites indican expresamente cuando
no está disponible en CI público. Las pruebas sintéticas no acreditan exactitud
universal de documentos ni aceptación visual. No usan pagos reales ni navegador.
