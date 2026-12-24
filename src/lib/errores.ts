import { CORREO_CONTACTO } from './legal.ts';
/**
 * Mensajes de error para mostrar: los fallos de red y los errores técnicos
 * de la base (en inglés) se pasan a un texto claro en castellano. Los
 * mensajes propios de la base (los "raise exception" en castellano) quedan
 * como están. Sin dependencias, para probarlo con node --test.
 */

export const SIN_CONEXION = 'Sin conexión a internet. Revisá tu conexión y probá de nuevo.';

/**
 * "fetch failed: …" es lo que devuelve en Android la red de Expo ("fetch failed:
 * java.net.UnknownHostException: Unable to resolve host…"). Sin eso, estar sin internet
 * se tomaba como otro error: con la sesión vencida la app mandaba a la pantalla de ingreso.
 */
const RED = /failed to send a request to the edge function|fetch failed|unable to resolve host|network request failed|failed to fetch|networkerror|network error|load failed|timed? ?out|timeout|econn|enotfound|internet connection appears to be offline|could not connect/i;

const TECNICOS: [RegExp, string][] = [
  [/row-level security|permission denied|not authorized/i, 'No tenés permiso para hacer esto. Si recién entraste, cerrá sesión y volvé a entrar.'],
  [/duplicate key|already exists/i, 'Eso ya estaba cargado.'],
  [/violates foreign key/i, 'Falta un dato relacionado. Actualizá la pantalla y probá de nuevo.'],
  [/violates check constraint|invalid input syntax|out of range|field overflow|value too long/i, 'Algún dato no es válido. Revisalo y probá de nuevo.'],
  // Respuestas HTTP sin detalle (N-B17): el servidor falló o no aceptó el pedido.
  [/^(internal server error|bad gateway|service unavailable|gateway time-?out)$|\b(500|502|503|504)\b.*error/i, 'El servidor tuvo un problema. Probá de nuevo en un rato.'],
  [/^bad request$|^not acceptable$|^unprocessable entity$/i, 'No se pudo completar. Probá de nuevo.'],
  [/invalid api key|no api key/i, `La app no se pudo conectar con el servidor. Actualizala o escribí a ${CORREO_CONTACTO}.`],
];

/**
 * Mensaje técnico en inglés que no tiene traducción propia (ej. "JSON object
 * requested, multiple (or no) rows returned"): no se muestra tal cual. Los
 * mensajes propios de la base están en castellano y no usan estas palabras.
 */
const INGLES = /\b(the|requested|returned|rows?|object|function|column|relation|does not|not found|unexpected|cannot|could not|failed|null value|syntax|undefined|must be|missing|exceeded|too many|already|unauthorized|forbidden|is not|multiple|expected|unknown|invalid|request|server|internal|overflow|expired|gateway)\b/i;
const pareceIngles = (m: string) => !/[áéíóúñ¿¡]/i.test(m) && INGLES.test(m);

/** true si el error es por falta de internet o el servidor no respondió. */
export function esErrorDeRed(e: unknown): boolean {
  const m = textoCrudo(e);
  // `lanzar` ya pasó el error de red a castellano: sigue siendo un error de red.
  return m !== '' && (m === SIN_CONEXION || RED.test(m));
}

function textoCrudo(e: unknown): string {
  if (!e) return '';
  if (typeof e === 'string') return e;
  if (typeof e === 'object' && 'message' in e && typeof (e as { message: unknown }).message === 'string') return (e as { message: string }).message;
  return '';
}

/** Texto para mostrar a la persona. */
export function textoError(e: unknown, porDefecto = 'Algo salió mal. Probá de nuevo.'): string {
  const m = textoCrudo(e).trim();
  if (!m) return porDefecto;
  if (RED.test(m)) return SIN_CONEXION;
  // "jwt expired" antes que el genérico de permisos.
  if (/jwt expired|invalid jwt|refresh token|token has expired|token is expired/i.test(m)) return 'Tu sesión venció. Cerrá sesión y volvé a entrar.';
  for (const [re, texto] of TECNICOS) if (re.test(m)) return texto;
  if (pareceIngles(m)) return porDefecto;
  return m;
}

/** Para las consultas de Supabase: si hay error, lo lanza con un texto claro. */
export function lanzar(error: { message: string } | null | undefined) {
  if (error) throw new Error(textoError(error));
}
