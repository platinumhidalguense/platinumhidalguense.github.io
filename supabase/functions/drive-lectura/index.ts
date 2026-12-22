// Función de servidor «drive-lectura» (17/12/2026): lee una carpeta de Google Drive en SÓLO LECTURA y guarda en PLATINUM
// referencias, metadatos, texto extraído, clasificaciones, asociaciones, estados y auditoría. Nunca escribe en Drive.
// Despliegue: verify_jwt=false (pg_cron y Google no envían JWT de Supabase); cada entrada se autentica aquí:
//  1) pg_cron  → {accion:'TICK', conexion, ts, firma}   firma = sha256(secreto_de_la_conexión:ts), vigencia ±2 min.
//  2) Google   → aviso de changes.watch (cabeceras X-Goog-Channel-ID/Token); sólo dispara la lectura del feed de cambios.
//  3) Usuario  → Authorization: Bearer <JWT>, {accion:'VERIFICAR'|'SINCRONIZAR', conexion}; drive_operar exige administrador.
// La credencial (cuenta de servicio con permiso de Lector sobre la carpeta) vive sólo en el secreto DRIVE_SA_JSON.
import { createClient } from 'npm:@supabase/supabase-js@2.57.4';
import { DOMParser } from 'npm:linkedom@0.18.12';
import { getDocumentProxy } from 'npm:unpdf@1.4.0';
import XLSX from 'npm:xlsx-js-style@1.2.0';
import JSZip from 'npm:jszip@3.10.1';
import { crearClienteDrive } from './drive-api.js';
import { crearClasificador } from './clasificador.js';
import { crearSincronizador } from './sincronizador.js';
import { crearLectoresContenido } from './lectores-contenido.js';
import { lector, contexto } from './lectores.generado.js';

const URL_BASE = Deno.env.get('SUPABASE_URL')!;
const sb = createClient(URL_BASE, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
const ORIGENES = ['https://platinumhidalguense.github.io'];
const cors = (req: Request) => {
  const o = req.headers.get('origin') || '';
  return { 'Access-Control-Allow-Origin': ORIGENES.includes(o) ? o : ORIGENES[0], 'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
};
const json = (req: Request, cuerpo: unknown, estado = 200) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { ...cors(req), 'Content-Type': 'application/json' } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Canal y token que genera PLATINUM al registrar changes.watch: un UUID y dos UUID concatenados. Lo demás se descarta sin consultar la base.
const TOKEN_CANAL = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}){2}$/i;

async function servicio(accion: string, datos: Record<string, unknown> = {}) {
  const r = await sb.rpc('drive_servicio', { p_accion: accion, p_datos: datos });
  // Sin identificadores, nombres ni contenido en los registros.
  if (r.error) { console.error('drive_servicio', accion, r.error.code); throw Object.assign(new Error('El servicio de Drive no confirmó ' + accion), { codigo: r.error.code }); }
  return r.data;
}

function credenciales() {
  const crudo = Deno.env.get('DRIVE_SA_JSON');
  if (!crudo) return null;
  try { const j = JSON.parse(crudo); return j?.type === 'service_account' && j.client_email && j.private_key ? { client_email: j.client_email, private_key: j.private_key } : null; }
  catch { return null; }
}

// Lectores de contenido (sin red): PDF por páginas con líneas y coordenadas (módulo 68), hojas, Word y paquetes ZIP.
const { leerPdf, leerHoja, leerDocx, leerZip } = crearLectoresContenido({ getDocumentProxy, XLSX, JSZip, contexto });
const clasificador = crearClasificador({ lector, contexto, DOMParser, leerPdf, leerHoja, leerDocx, leerZip });

async function correr(conexion: string, opciones: { verificarSiempre?: boolean } = {}) {
  const cred = credenciales();
  if (!cred) { await servicio('SIN_ACCESO', { conexion, motivo: 'SIN_CREDENCIALES', detalle: 'Falta la cuenta de servicio de sólo lectura (secreto DRIVE_SA_JSON)' }); return { sin_credenciales: true }; }
  const corrida = crypto.randomUUID(), llamadas: unknown[] = [];
  const drive = crearClienteDrive({ credenciales: cred, registrar: (l: unknown) => { if (llamadas.length < 2000) llamadas.push(l); } });
  const s = crearSincronizador({ drive, servicio, clasificador, presupuestoMs: 50000, lote: 1, direccionAvisos: URL_BASE + '/functions/v1/drive-lectura' });
  try { return await s.correr(conexion, opciones); }
  catch (e) { console.error('drive-lectura corrida', (e as any)?.codigo || (e as any)?.estado || 'error'); return { error: true }; }
  // La bitácora de llamadas no debe perderse en silencio: el error queda en el registro (sólo su código).
  finally { if (llamadas.length) await servicio('LLAMADAS', { conexion, corrida, llamadas }).catch((e) => console.error('drive-lectura bitácora', (e as any)?.codigo || 'error')); }
}
const enSegundoPlano = (p: Promise<unknown>) => { const er = (globalThis as any).EdgeRuntime; if (er?.waitUntil) er.waitUntil(p); else p.catch(() => {}); };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  if (req.method !== 'POST') return json(req, { error: 'Método no permitido' }, 405);
  try {
    // 2) Aviso de Google: sólo canales registrados por PLATINUM con su token (se compara la huella).
    const canal = req.headers.get('x-goog-channel-id');
    if (canal) {
      const token = req.headers.get('x-goog-channel-token') || '';
      if (!UUID.test(canal) || !TOKEN_CANAL.test(token) || !req.headers.get('x-goog-resource-state')) return new Response(null, { status: 204 });
      const v = await servicio('CANAL_VALIDO', { canal, token });
      if (v?.conexion && req.headers.get('x-goog-resource-state') !== 'sync') enSegundoPlano(correr(v.conexion));
      return new Response(null, { status: 204 });
    }
    const cuerpo = await req.json().catch(() => ({}));
    const conexion = String(cuerpo?.conexion || '');
    if (!UUID.test(conexion)) return json(req, { error: 'Conexión no válida' }, 400);
    // 1) Disparo programado firmado.
    if (cuerpo.accion === 'TICK') {
      const v = await servicio('TICK_VALIDO', { conexion, ts: String(cuerpo.ts || ''), firma: String(cuerpo.firma || '') });
      if (!v?.ok) return json(req, { error: 'Firma no válida' }, 401);
      enSegundoPlano(correr(conexion));
      return json(req, { aceptado: true }, 202);
    }
    // 3) Usuario administrador: la autorización y la auditoría las hace drive_operar con su propia sesión.
    const auth = req.headers.get('authorization') || '';
    if (!/^Bearer\s+\S+$/.test(auth) || !['VERIFICAR', 'SINCRONIZAR'].includes(cuerpo.accion)) return json(req, { error: 'No autorizado' }, 401);
    const usuario = createClient(URL_BASE, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: auth } } });
    const r = await usuario.rpc('drive_operar', { p_conexion: conexion, p_accion: cuerpo.accion === 'VERIFICAR' ? 'AUTORIZAR_VERIFICACION' : 'AUTORIZAR_SINCRONIZACION', p_datos: {} });
    if (r.error) {
      if (r.error.code === '42501') return json(req, { error: 'Sólo un administrador puede operar la conexión' }, 403);
      if (r.error.code === '55000') return json(req, { error: 'La conexión está en pausa: reanúdala para sincronizar' }, 409);
      return json(req, { error: 'No se pudo autorizar la operación' }, 403);
    }
    enSegundoPlano(correr(conexion, { verificarSiempre: cuerpo.accion === 'VERIFICAR' }));
    return json(req, { aceptado: true }, 202);
  } catch (e) {
    console.error('drive-lectura', (e as any)?.codigo || 'error');
    return json(req, { error: 'No se pudo atender la solicitud' }, 500);
  }
});
