// Único punto de pruebas. No abre navegador ni modifica producción.
const path=require('node:path'),fs=require('node:fs'),{spawnSync}=require('node:child_process');
process.chdir(path.resolve(__dirname,'..'));
const privateMigration=fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_integracion_seguridad_heredada_y_revision_historica.sql'));
const rrhhPrivate=fs.readdirSync('supabase/migrations').filter(n=>/_rrhh_(orquestacion_corte_y_procesos|trazabilidad_y_expediente)\.sql$/.test(n)).length===2;
const pagosPrivate=fs.readdirSync('supabase/migrations').filter(n=>/_pagos_(pendientes_revision_sabado|conectores_y_aviso_programado)\.sql$/.test(n)).length===2;
const chequesPrivate=pagosPrivate&&fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_cheques_cancelacion_fisica_y_papelera.sql'));
const suites=['test_herramientas_carga_dirigida','test_periodos_noi','test_calendario_noi_motores','test_periodos_noi_selector','test_recibos_hibridos','test_modularizacion','test_auditoria_global','test_auditoria_lecturas','test_correo_sin_secretos','test_integracion_carga_segura','test_sincronizacion_global','test_mantenimiento_confirmado','test_autorizacion_cierres_global','test_interfaz_progresiva','test_acuses_imss','test_acuses_un_movimiento','test_semana_historica','test_flujo_financiero_pg','test_flujo_financiero_casos','test_flujo_integrado_ui',...(privateMigration?['test_seguridad_historicos_pg']:[]),'test_historicos_ui','test_rrhh_ui',...(rrhhPrivate?['test_rrhh_procesos_pg','test_rrhh_consultas_pg','test_rrhh_salud_pg','test_rrhh_financiero_pg']:[])];
if(!privateMigration)console.log('ALCANCE PÚBLICO: la migración privada de seguridad no está en este repositorio. Sus 27 comprobaciones requieren el paquete privado; no se cuentan como ejecutadas.');
if(!rrhhPrivate)console.log('ALCANCE PÚBLICO RRHH: se prueban botones y contratos de interfaz. Las 66 comprobaciones PostgreSQL RRHH requieren las dos migraciones del paquete privado; no se cuentan como ejecutadas aquí.');
if(pagosPrivate)suites.push('test_pagos_sabado_pg','test_pagos_sabado_retiros_pg');
else console.log('ALCANCE PÚBLICO PAGOS: las 50 comprobaciones PostgreSQL de revisión de sábado requieren las migraciones privadas; no se cuentan como ejecutadas.');
suites.push('test_pagos_sabado_ui');
suites.push('test_pagos_xml_ui');
suites.push('test_clasificacion_documental','test_reposicion_cheque_ui');
suites.push('test_imss_consecutivas_ui');
suites.push('test_contratos_lectura_ui');
suites.push('test_contratos_firmados_ui');
if(fs.existsSync('supabase/migrations/20261105200042_portal_contratos_solo_lectura.sql'))suites.push('test_contratos_lectura_pg');
else console.log('ALCANCE PÚBLICO CONTRATOS: la prueba RLS requiere el paquete SQL privado; no se cuenta como ejecutada.');
if(fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_incapacidades_semanales_consecutivas_consolidadas.sql'))&&fs.existsSync('work/imss_consecutivas_20261105/antes.sql')&&fs.existsSync('work/imss_consecutivas_20261105/triggers_antes.sql'))suites.push('test_imss_consecutivas_pg');
else console.log('ALCANCE PÚBLICO IMSS: la consolidación PostgreSQL requiere el paquete privado; no se cuenta como ejecutada.');
if(fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_lectura_documental_lotes_cortos.sql')))suites.push('test_reposicion_lectura_documental_pg');
suites.push('test_revision_pagos_base_registrada');
if(fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_pagos_consulta_ruta_autenticada.sql')))suites.push('test_pagos_ruta_autenticada_pg');
if(chequesPrivate)suites.push('test_cheques_estado_pg');
else console.log('ALCANCE PÚBLICO CHEQUES: las 12 comprobaciones PostgreSQL del estado físico requieren la migración privada; no se cuentan como ejecutadas.');
if(fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_cheques_entrega_fisica_sin_reexpedicion.sql')))suites.push('test_entrega_cheque_sin_reexpedir_pg');
suites.push('test_cheques_estado_ui','test_rendimiento_centros','test_revision_pagos_seleccion_ui','test_visor_pagos_ui','test_recibos_ia_ui','test_actualizacion_continua_ui','test_actividad_ui');
const rendimientoPrivate=fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_rendimiento_lectura_centros.sql'));
if(rendimientoPrivate)suites.push('test_rendimiento_rls_pg');
else console.log('ALCANCE PÚBLICO RENDIMIENTO: se prueban las lecturas y vistas en VM; 30 comprobaciones RLS requieren la migración privada y no se cuentan aquí.');
const revisionPrivate=chequesPrivate&&fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_conciliacion_finiquitos_y_seleccion_pagos.sql'));
if(revisionPrivate)suites.push('test_revision_pagos_finiquitos_pg');
else console.log('ALCANCE PÚBLICO CONCILIACIÓN: se prueban selección y botones en VM; 28 comprobaciones PostgreSQL adicionales requieren el paquete privado y no se cuentan aquí.');
const visorPrivate=pagosPrivate&&fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_visor_semanal_pagos.sql'));
if(visorPrivate)suites.push('test_visor_pagos_pg');
else console.log('ALCANCE PÚBLICO VISOR: se prueban sus botones en VM; 49 comprobaciones PostgreSQL requieren el paquete privado y no se cuentan aquí.');
const recibosPrivate=pagosPrivate&&fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_recibos_lectura_gemini.sql'));
if(recibosPrivate)suites.push('test_recibos_ia_pg','test_recibos_ia_edge');
else console.log('ALCANCE PÚBLICO RECIBOS IA: contratos de interfaz en VM; las pruebas PostgreSQL y Edge requieren el paquete privado.');
const actividadPrivate=fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_actividad_actual_administrador.sql'));
if(actividadPrivate)suites.push('test_actividad_pg');
else console.log('ALCANCE PÚBLICO ACTIVIDAD: contratos de interfaz en VM; 27 comprobaciones PostgreSQL requieren la migración privada.');
const netoPrivate=recibosPrivate&&revisionPrivate&&fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_cheques_neto_fuentes_alternas.sql'));
suites.push('test_cheques_fuentes_ui','test_proyeccion_destinos','test_proyeccion_tres_importes','test_exportacion_altas_noi','test_imss_periodos_ui');
if(fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_cheques_existentes_expedicion_independiente.sql')))suites.push('test_cheque_existente_sin_cierre_pg');
else console.log('ALCANCE PÚBLICO CAPTURA DE CHEQUES: el contrato UI se prueba; las 37 comprobaciones PostgreSQL de expedición independiente requieren la migración privada.');
suites.push('test_noi_identidad_ui','test_cheque_estado_cierre_ui','test_noi_s30_regresion','test_finiquito_cero_confirmado','test_noi_ceros_ui','test_noi_foto_reapertura_ui');
const identidadPrivate=netoPrivate&&fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_noi_identidad_y_estado_expedicion.sql'));
if(identidadPrivate)suites.push('test_noi_identidad_pg');
const cerosPrivate=identidadPrivate&&fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_noi_ceros_sin_servicio_confirmado.sql'));
if(cerosPrivate)suites.push('test_noi_ceros_pg');
else console.log('ALCANCE PÚBLICO CEROS: se prueban contratos UI; las 49 comprobaciones PostgreSQL de ceros respaldados requieren la migración privada.');
if(netoPrivate)suites.push('test_cheques_fuentes_pg');
else console.log('ALCANCE PÚBLICO RESPALDO: los contratos de interfaz se ejecutan; 37 pruebas PostgreSQL de fuentes alternas requieren las migraciones privadas.');
suites.push('test_cierres_legado_vip_ui','test_s28_ciclos_historicos_ui');
suites.push('test_timbrado_tradicional_ui','test_finiquito_auditoria_fecha');
suites.push('test_contexto_historico_nomina','test_captura_historica_ui','test_captura_trazabilidad_integrada');
suites.push('test_cierres_comprobantes_ui');
suites.push('test_vincular_masivo_listado_ui');
suites.push('test_transferencia_selectiva_ui');
suites.push('test_isr_quincenal');
suites.push('test_quincena_corte_y_diferenciales');
suites.push('test_motores_nomina_separados');
suites.push('test_incidencias_quincenales');
if(fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_motores_nomina_calendarios_separados.sql')))suites.push('test_motores_nomina_pg');
suites.push('test_cheques_error_fisico_ui');
suites.push('test_chequeras_fisicas');
suites.push('test_cheques_importe_manual_ui');
if(fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_cheques_importe_manual_pendiente.sql')))suites.push('test_cheques_importe_manual_pg');
suites.push('test_permiso_eliminar_cheques');
if(fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_cheques_error_fisico_auditado.sql')))suites.push('test_cheques_error_fisico_pg');
if(fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_isr_mensual_quincenal.sql')))suites.push('test_isr_quincenal_pg');
if(fs.readdirSync('supabase/migrations').filter(n=>/_(noi_identidad_historica_documentada|cierres_vinculacion_comprobantes_en_lote)\.sql$/.test(n)).length===2)suites.push('test_cierres_identidad_y_pagos_pg','test_comprobantes_lote_pg','test_comprobantes_masivos_pg','test_cierre_s31_integrado_pg');
suites.push('test_incidencias_vigencia');
suites.push('test_sin_servicio_dias_noi_ui');
suites.push('test_reingreso_fecha');
suites.push('test_edicion_trabajador_version');
suites.push('test_precision_sdi_calendarios');
suites.push('test_recibos_todas_semanas_ui','test_recibos_importacion_auto');
suites.push('test_recibos_otros_pagos_desplazados');
suites.push('test_recibo_columnas_resumen');
suites.push('test_banco_lote_tramos');
if(fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_recibos_verificacion_todas_semanas.sql')))suites.push('test_recibos_todas_semanas_pg');
if(fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_cheques_cfdi_prioridad.sql')))suites.push('test_cheques_cfdi_prioridad_pg');
if(fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_reingresos_ciclos_sin_reabrir_cierres.sql')))suites.push('test_reingreso_cierres_pg');
if(fs.readdirSync('supabase/migrations').filter(n=>/_(cierres_autorizacion_directa_y_excepcion_acotada|excepcion_noi_individual_auditada|correcciones_historicas_centavos_aprobadas)\.sql$/.test(n)).length===3)suites.push('test_cierres_directos_pg','test_excepcion_individual_pg');
if(fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_timbrado_xml_o_pdf_verificado.sql')))suites.push('test_timbrado_fuentes_pg');
if(fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_optimizar_autorizacion_cierre_masivo.sql')))suites.push('test_autorizacion_masiva_pg');
if(fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_cierres_historicos_y_lectura_cfdi.sql')))suites.push('test_cierres_documentales_pg');
if(fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_cierres_legado_preparacion_y_vip.sql')))suites.push('test_cierres_legado_vip_pg');
suites.push('test_calendario_motor','test_calendario_trabajador_ui');
if(fs.existsSync('supabase/migrations/20261106155915_calendario_trabajador_captura_unificada.sql'))suites.push('test_calendario_trabajador_pg');
else console.log('ALCANCE PÚBLICO CALENDARIO: motor y DOM sintéticos; las pruebas PostgreSQL requieren la migración SQL privada.');
suites.push('test_banco_historico_servicio','test_banco_historico_ui','test_banco_historico_pg','test_banco_historico_edge','test_banco_contexto_secciones','test_banco_confirmacion_global','test_banco_recorrido_referencia');
suites.push('test_conciliador_core','test_conciliador_persistencia','test_conciliador_general_ui','test_conciliador_noi_guardado','test_conciliador_noi_semana_pasada','test_conciliador_compatibilidad');
if(fs.existsSync('supabase/migrations/20261106195853_conciliador_general_persistente.sql'))suites.push('test_conciliador_general_pg','test_conciliador_cheques_pg','test_conciliador_banco_edge');
else console.log('ALCANCE PÚBLICO CONCILIADOR: SQL y Edge privados; las pruebas de servidor se ejecutan con el paquete local.');
suites.push('test_conciliacion_semanal_servicio','test_conciliador_semanal_ui');
if(fs.existsSync('supabase/migrations/20261106215742_conciliador_contexto_semanal.sql'))suites.push('test_conciliacion_semanal_pg');
else console.log('ALCANCE PÚBLICO CONTEXTO SEMANAL: la prueba PostgreSQL requiere el paquete privado; servicio y DOM sí se ejecutan.');
suites.push('test_gestion_cheques_tabs_ui');
if(fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_conciliador_tabs_folios_fisicos.sql')))suites.push('test_cheques_folios_cerrados_pg');
else console.log('ALCANCE PÚBLICO FOLIOS: la prueba PostgreSQL requiere la migración privada; tabla y servicio sí se prueban.');
suites.push('test_realtime_deltas_ui');
suites.push('test_navegacion_modular');
suites.push('test_archivo_recibos_ui','test_recibos_contexto_servicio','test_recibos_contexto_ui','test_recibos_confirmacion_global','test_recibos_evidencia_pendiente');
suites.push('test_recibo_fragmento','test_lectura_asistida');
if(fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_recibos_regiones_legajos_verificados.sql')))suites.push('test_legajos_fuente_pg');
if(fs.existsSync('supabase/migrations/20261109210000_archivo_documental_recibos_periodo.sql'))suites.push('test_archivo_recibos_pg');
if(fs.existsSync('supabase/migrations/20261109223000_revision_recibos_por_documento.sql'))suites.push('test_revision_recibos_pg');
suites.push('test_recorrido_operativo');
suites.push('test_padron_ficha_personal','test_alta_captura_continua','test_padron_busqueda_terminos','test_expediente_ficha_e2e');
if(fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_expediente_documental_ficha.sql'))&&fs.existsSync('work/fixtures_privadas/control_recibo_libre_20261204.sql'))suites.push('test_expediente_documental_pg');
if(fs.existsSync('supabase/migrations/20261107154700_padron_realtime_fuentes_rapidas.sql'))suites.push('test_padron_realtime_pg');
else console.log('ALCANCE PÚBLICO RENDIMIENTO: se verifica la UI en dos sesiones sintéticas; la migración privada se verifica localmente.');
// Aguinaldo y faltas históricas: núcleo e interfaz siempre; PostgreSQL con la migración privada.
const aguinaldoPrivate=fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_aguinaldo_faltas_historicas.sql'));
suites.push('test_aguinaldo_nucleo','test_aguinaldo_ui','test_aguinaldo_revision_core','test_aguinaldo_evidencias_ui','test_aguinaldo_exencion');
suites.push('test_aguinaldo_diferencial','test_aguinaldo_excel_columnas');
suites.push('test_aguinaldo_continuidad','test_aguinaldo_exento_sin_dato');
if(fs.existsSync('../revision/esquema_ag_actual.json')&&fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_aguinaldo_revision_reingresos.sql')))suites.push('test_aguinaldo_revision_pg');
suites.push('test_baja_finiquito_ui','test_reversion_baja_ui','test_baja_exento_pendiente','test_baja_incapacidad_eg');
if(fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_finiquito_incapacidad_eg_historica.sql')))suites.push('test_ausencias_eg_pg');
if(fs.existsSync('work/baja_finiquito_20261110/funciones_vigentes.json')&&fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_baja_finiquito_unificado.sql'))){
 suites.push('test_baja_finiquito_pg');
}
if(aguinaldoPrivate)suites.push('test_aguinaldo_pg');
// Horas extra y descansos laborados: núcleo legal, recorrido completo y servidor (privado).
suites.push('test_jornada_extra_core','test_jornada_extra_recorrido','test_asistencia_rango_dias','test_asistencia_excluir_dias');
if(fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_jornada_extra_descansos_laborados.sql')))suites.push('test_jornada_extra_pg');
else console.log('ALCANCE PÚBLICO AGUINALDO: núcleo e interfaz se prueban; las comprobaciones PostgreSQL de faltas históricas y aplicación requieren la migración privada.');
suites.push('test_puestos_prestaciones');
suites.push('test_puesto_auxiliar_obra','test_puesto_soldador','test_funciones_puesto');
suites.push('test_cancelacion_reposicion_ui','test_padron_lista_unica');
if(fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_cancelacion_reposicion_atomica.sql'))&&fs.existsSync('../funciones_vivas.json'))suites.push('test_cancelacion_reposicion_pg');
const tableroPrivate=fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_tablero_indicadores.sql'));
const respaldoPrivate=fs.readdirSync('supabase/migrations').some(n=>n.endsWith('_respaldo_marcas.sql'))&&fs.existsSync('work/respaldo_20261111/generar_prod_base.cjs');
suites.push('test_parametros_nomina','test_parametros_nomina_pg','test_parametros_nomina_ui','test_parametros_personas','test_parametros_personas_pg','test_parametros_personas_procesos_pg','test_parametros_personas_pagos_pg','test_parametros_personas_faltas_pg','test_tablero_modelo','test_tablero_vista','test_tablero_ui','test_respaldo_integral','test_respaldo_timeout','test_respaldo_fichas','test_vacaciones_dias_laborables','test_nss_unico_alta','test_checkid_nss','test_isr_quincenal_automatico','test_isr_quincenal_automatico_pg','test_siroc_nominas','test_proyeccion_contratista_semanas','test_proyeccion_contratista_centro','test_aguinaldo_proyeccion_pago','test_aguinaldo_proyeccion_interna','test_conciliador_aguinaldo_pg','test_conciliador_aguinaldo_ui','test_conciliador_aguinaldo_segunda_parte_ui','test_conciliador_aguinaldo_reemplazo_pg','test_aguinaldo_incidencias_noi','test_numeracion_centros','test_reporte_idse','test_personal_semana','test_dispersion_otros_bancos','test_actas_formato','test_banco_sin_nomina_variante','test_banco_noi_conciliado','test_banco_noi_conciliado_pg','test_faltan_comprobantes_bancarios','test_aguinaldo_sin_diferencial','test_aguinaldo_jire_quincenal','test_leyenda_interna','test_acta_faltas','test_formatos_rh','test_conciliador_aguinaldo_fuera_fotografia','test_aguinaldo_segunda_parte_previos_pg','test_aguinaldo_integro','test_aguinaldo_integro_segunda_parte_pg','test_aguinaldo_quincenal_oficina_pg','test_aguinaldo_comparativo_isr','test_reposicion_cancelado_ui','test_reposicion_cancelado_pg','test_cheques_listar_orden_pg','test_cheques_folios_expiden_pg','test_cheque_semana_sin_cierre_pg','test_drive_documental_pg','test_drive_conector','test_drive_documental_ui','test_drive_regresiones','test_drive_dos_carpetas','test_recibos_finiquito_sin_aguinaldo','test_aguinaldo_dispersion_declarada_pg','test_aguinaldo_dispersion_declarada_ui','test_movimientos_historial','test_revision_tablero_respaldo');
if(tableroPrivate)suites.push('test_tablero_pg');
if(respaldoPrivate)suites.push('test_respaldo_pg');
if(!tableroPrivate||!respaldoPrivate)console.log('ALCANCE PÚBLICO TABLERO/RESPALDO: modelo, vista, interfaz y exportación se prueban; las comprobaciones PostgreSQL requieren las migraciones privadas y no se cuentan.');
// Faltas, incapacidades y vacaciones para NOI (23/12/2026): plantillas oficiales de importación de Aspel NOI 11.
suites.push('test_exportacion_faltas_noi','test_vacaciones_noi','test_numeros_trabajador','test_dispmag_idse');
// Comparador de salarios con la tabla CONASAMI (28/12/2026).
suites.push('test_comparador_salarios');
// Ajuste de salarios y ventana única de archivos para NOI, IDSE y SUA (29/12/2026).
suites.push('test_ajuste_salarios','test_archivos_noi_idse');
// Rendimiento y timeouts (05/12/2026): recorridos medidos con presupuesto (navegador), lotes de aguinaldo, sondeo de pagos y
// pruebas PostgreSQL de las migraciones privadas *_rendimiento_* (se omiten con exit 0 sin el paquete privado).
suites.push('test_rendimiento_aguinaldo_lotes','test_rendimiento_pagos_sabado_sondeo','test_rendimiento_realtime','test_rendimiento_recorridos');
suites.push('test_rendimiento_pagos_aviso_pg','test_rendimiento_rls_lectura_pg','test_rendimiento_actividad_pg','test_rendimiento_documentos_pg','test_rendimiento_aguinaldo_contexto_pg','test_rendimiento_cierres_resumen_pg');
// Conciliador y generadores: mismo resultado visible/financiero y archivo idéntico contra la versión previa; PostgreSQL con huella canónica.
suites.push('test_rendimiento_conciliador_cache','test_rendimiento_conciliador_semanal_ui','test_rendimiento_generadores','test_rendimiento_conciliador_banco_pg','test_rendimiento_conciliador_noi_pg','test_rendimiento_conciliador_lectura_pg');
// Flujo de cheques (07/12/2026): interfaz y obligaciones siempre; PostgreSQL y extremo a extremo con el paquete privado
// (sin él imprimen «ALCANCE PÚBLICO» y salen con 0).
suites.push('test_cheques_interfaz_ui','test_cheques_obligaciones_ui');
// Cheques escaneados (21/12/2026): marcador, filtros, rango y Excel siempre; PostgreSQL con la migración privada.
suites.push('test_cheques_escaneo_ui','test_cheques_escaneo_pg');
// Aguinaldo de ciclo nuevo (21/12/2026): altas y reingresos posteriores al pago van en otro folio; finiquito acredita sólo su ciclo.
suites.push('test_conciliador_aguinaldo_ciclo_nuevo_ui','test_aguinaldo_ciclo_nuevo_pg');
// Concepto de recibos por el pago de su semana (22/12/2026): finiquitos que NOI timbró como nómina ordinaria.
suites.push('test_recibos_concepto_pago_semana_ui','test_recibos_concepto_pago_semana_pg');
suites.push('test_cheques_entorno_pg','test_cheques_integridad_pg','test_cheques_obligaciones_pg','test_cheques_e2e');
suites.push('test_recibos_lectura_interrumpida','test_recibos_lectura_conservada_pg','test_recibos_nss_apoyo','test_recibos_nss_documento_pg');
suites.push('test_banco_carga_pendientes','test_banco_pendientes_pg','test_banco_previo_calendario_pg');
// Pruebas que ya pasaban y no estaban en la lista (22/12/2026). La del formulario abre Chromium y se omite si no está.
suites.push('test_avisos_infonavit_confirmacion','test_baja_formulario_creditos','test_banco_por_autorizar_ui','test_calendario_abono_saldo_ui','test_calendario_imss','test_cheque_expedido_sin_aplicacion_ui','test_cuenta_ficha_alta','test_imss_permiso_salud_ui','test_proyeccion_alta_vigencia','test_proyeccion_dispersion_sin_pago','test_proyeccion_frescura','test_formulario_trabajador');
// Correcciones de la auditoría general (23/12/2026).
suites.push('test_correccion_aguinaldo_conciliador','test_correccion_aguinaldo_corrida','test_correccion_aguinaldo_ptu','test_correccion_banca_conciliador','test_correccion_banca_pagos_cuadrillas','test_correccion_banca_recibos','test_correccion_banca_registros','test_correccion_banca_respuesta','test_correccion_cheques_asistente_costos','test_correccion_cheques_creacion','test_correccion_cheques_folios','test_correccion_cheques_guardado','test_correccion_cheques_reuniones','test_correccion_cheques_revision_pagos','test_correccion_creditos_avisos','test_correccion_creditos_periodos','test_correccion_creditos_recalculo','test_correccion_creditos_vigencia','test_correccion_documentos_empresa','test_correccion_documentos_incapacidades','test_correccion_documentos_movimientos','test_correccion_documentos_nom035','test_correccion_documentos_papeles','test_correccion_finiquito_calculo','test_correccion_finiquito_documentos','test_correccion_fiscal_contratos','test_correccion_fiscal_minimo','test_correccion_fiscal_valores','test_correccion_hora_mexico','test_correccion_interfaz_captura','test_correccion_interfaz_contratistas','test_correccion_interfaz_entrada','test_correccion_interfaz_ficha','test_correccion_interfaz_lecturas','test_correccion_interfaz_mensajes','test_correccion_interfaz_menu','test_correccion_interfaz_pendientes','test_correccion_interfaz_usuarios','test_correccion_nomina_diferenciales','test_correccion_nomina_faltas_semana','test_correccion_nomina_isr_tramos','test_correccion_nomina_proyeccion','test_correccion_hallazgos_comprobados','test_correccion_nomina_vacaciones','test_correccion_prima_ficha_anterior','test_correccion_reportes','test_correccion_revdinero_importes','test_correccion_revpermisos_fecha_nacimiento','test_correccion_semana54_calendario','test_correccion_semana54_numeracion','test_correccion_servidor_administrador','test_correccion_servidor_aviso_version','test_correccion_servidor_carga_recibos','test_correccion_servidor_librerias','test_correccion_servidor_textos','test_correccion_servidor_verificacion','test_correccion_traslado_fichas','test_correccion_recorrido_final','test_correccion_botones_por_permiso','test_correccion_avisos_ciertos','test_correccion_ficha_sueldo','test_correccion_secuencias_sueldo','test_correccion_semana_terminada');
// Ajuste anual, ajuste del mes y saldo a favor de ISR semanal que se compensa después (29/12/2026).
suites.push('test_isr_anual_semanal','test_isr_anual_semanal_pg','test_isr_mes_semanal','test_isr_mes_semanal_pg','test_isr_saldo_favor','test_isr_saldo_favor_pg');
// ISR de la semana con la cuenta exacta de NOI, también en nóminas de cuatro y diez días (29/12/2026).
suites.push('test_isr_semanal_noi_exacto','test_netos_semanales_2027');
// Escenarios de falla y menos clics (29/12/2026).
suites.push('test_correccion_banco_aguinaldo','test_correccion_banco_periodo','test_correccion_banco_recibos_tarjetas','test_correccion_cheques_corregir_entrega','test_correccion_cheques_encadenado','test_correccion_cheques_fechas_reuniones','test_correccion_cheques_respuesta_perdida','test_correccion_conciliador_avisos','test_correccion_conciliador_centro_atras','test_correccion_conciliador_guardado_lento','test_correccion_conciliador_ir_a','test_correccion_conciliador_semana','test_correccion_documentos_acuses_revision','test_correccion_documentos_contratos_lote','test_correccion_documentos_faltas_historicas','test_correccion_documentos_guardado_unico','test_correccion_ficha_documentos','test_correccion_ficha_guardado','test_correccion_ficha_importes','test_correccion_ficha_lista_noi','test_correccion_ficha_pantallas','test_correccion_ficha_que_sigue','test_correccion_guardado_confirmado','test_correccion_imss_archivos_homonimos','test_correccion_imss_persona_puesta','test_correccion_imss_quincena','test_correccion_imss_una_captura','test_correccion_imss_versiones','test_correccion_nomina_archivo_noi','test_correccion_nomina_concentrado','test_correccion_nomina_quincena','test_correccion_nomina_sin_sueldo','test_correccion_retenciones_avisos','test_correccion_retenciones_calendario','test_correccion_retenciones_captura','test_correccion_retenciones_horas_semana','test_correccion_retenciones_vacaciones');
// Número de faltas por persona, confirmación junto con incapacidades y lo que usa las faltas (30/12/2026).
suites.push('test_faltas_por_persona','test_faltas_consumidores');
// Cada suite se clasifica por lo que imprimió: completa, parcial (declaró una parte sin ejecutar) u omitida (sólo declaró por
// qué no corre). Las fallas no detienen a las demás: se listan al final y la verificación termina con error.
const res={completas:[],parciales:[],omitidas:[],fallidas:[]};
for(const file of [...new Set(suites)]){
 const r=spawnSync(process.execPath,['scripts/'+file+'.cjs'],{encoding:'utf8',maxBuffer:16e6});
 process.stdout.write(r.stdout||'');process.stderr.write(r.stderr||'');
 const lineas=String(r.stdout||'').split('\n').map(l=>l.trim()).filter(Boolean),sin=lineas.filter(l=>/^ALCANCE\b/.test(l)||/\bse omiten?\b|\bomitid[oa]s?\b/i.test(l)&&!/^(?:PASS|OK)\b/.test(l));
 // Una prueba que deja un error de comprobación o no imprime nada no se cuenta como buena aunque termine con código 0.
 res[r.status!==0||/^AssertionError\b/m.test(r.stderr||'')||!lineas.length?'fallidas':!sin.length?'completas':sin.length===lineas.length?'omitidas':'parciales'].push(file);
}
const fuera=fs.readdirSync('scripts').filter(f=>/^test_.*\.cjs$/.test(f)&&!/soporte/.test(f)).map(f=>f.slice(0,-4)).filter(f=>!suites.includes(f));
const total=res.completas.length+res.parciales.length;
const informe=[`Ejecutadas: ${total} (${res.completas.length} completas y ${res.parciales.length} con una parte sin ejecutar)`,
 `Omitidas: ${res.omitidas.length}${res.omitidas.length?' · '+res.omitidas.join(', '):''}`,
 `Con una parte sin ejecutar: ${res.parciales.length}${res.parciales.length?' · '+res.parciales.join(', '):''}`,
 `Fuera de la lista o de este alcance: ${fuera.length}${fuera.length?' · '+fuera.join(', '):''}`,
 `Con falla: ${res.fallidas.length}${res.fallidas.length?' · '+res.fallidas.join(', '):''}`];
console.log('\nRESUMEN DE LA VERIFICACIÓN\n'+informe.join('\n'));
if(process.env.GITHUB_STEP_SUMMARY)try{fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,'### Resumen de la verificación\n\n'+informe.map(l=>'- '+l).join('\n')+'\n');}catch(e){console.log('No se escribió el resumen de GitHub: '+e.message);}
if(res.fallidas.length){console.error('FALLA la verificación: '+res.fallidas.join(', '));process.exit(1);}
console.log('PASS '+total+' suites ejecutadas y '+res.omitidas.length+' omitidas; incluyen '+((privateMigration?95:68)+(rrhhPrivate?66:0)+(pagosPrivate?50:0)+(chequesPrivate?12:0)+(rendimientoPrivate?30:0)+(revisionPrivate?28:0)+(visorPrivate?49:0)+(recibosPrivate?32:0)+(actividadPrivate?27:0)+(netoPrivate?37:0)+(identidadPrivate?16:0)+(cerosPrivate?49:0)+(aguinaldoPrivate?60:0)+(respaldoPrivate?524:0)+(tableroPrivate?505:0))+' comprobaciones PostgreSQL, contratos de UI, paginación y conservación de motores. Sin aceptación visual de navegador.');
