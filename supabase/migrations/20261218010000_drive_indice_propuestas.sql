-- Drive documental (18/12/2026): índice que cubre la llave foránea de propuestas hacia su archivo.
-- Cada relectura marca OBSOLETAS las propuestas de ese archivo (conexion_id, file_id); sin índice, esa búsqueda y el borrado en
-- cascada recorrerían todas las propuestas de la conexión. Aviso «unindexed_foreign_keys» del asesor de rendimiento.
create index if not exists drive_propuestas_archivo on platinum_internal.drive_propuestas(conexion_id,file_id);
