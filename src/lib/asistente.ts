/**
 * Asistente de reglamentos: validaciones y textos puros (sin Supabase), para probarlos.
 * La búsqueda y la respuesta las hace la función de Supabase "preguntar-reglamento";
 * los textos que usa se cargan en el panel (Asistente de reglamentos).
 */
import { esHttps } from './tramites.ts';

export const MIN_PREGUNTA = 5;
export const MAX_PREGUNTA = 500;
export const MIN_TEXTO_DOCUMENTO = 20;
export const MAX_TEXTO_DOCUMENTO = 300000;
export const MAX_TITULO_DOCUMENTO = 200;
export const MAX_CATEGORIA_DOCUMENTO = 60;
export const MAX_AVISO_ASISTENTE = 500;

export const CATEGORIAS_DOCUMENTO = ['Reglamento', 'Resolución', 'Disposición', 'Calendario', 'Otro'] as const;

export type FuenteAsistente = { n: number; titulo: string; url: string | null; texto: string };

/** Lo que devuelve la función: un estado y, si hubo respuesta, el texto y las fuentes. */
export type RespuestaAsistente =
  | { estado: 'ok'; modo: 'ia' | 'extractos'; respuesta: string | null; fuentes: FuenteAsistente[] }
  | { estado: 'sin_resultados' | 'desactivado' | 'limite_usuario' | 'limite_total'; fuentes: FuenteAsistente[] };

/** Preguntas de ejemplo para quien no sabe qué escribir. */
export const PREGUNTAS_EJEMPLO = [
  '¿Cuántas veces puedo faltar a un parcial?',
  '¿Qué necesito para rendir el final?',
  '¿Cómo me desmatriculo de una materia?',
  '¿Cuántas materias puedo cursar por semestre?',
];

export function limpiarPregunta(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim();
}

/** Mensaje de error de la pregunta, o null si se puede enviar. */
export function validarPregunta(texto: string): string | null {
  const t = limpiarPregunta(texto);
  if (t.length < MIN_PREGUNTA) return 'Escribí tu pregunta con un poco más de detalle.';
  if (t.length > MAX_PREGUNTA) return `La pregunta es muy larga (máximo ${MAX_PREGUNTA} letras).`;
  return null;
}

/** La función contestó con su mensaje fijo de "no está en los textos" (MENSAJE_NO_ENCONTRADO en supabase/functions/preguntar-reglamento/validar.ts). */
export const esNoEncontrado = (respuesta: string | null): boolean => /^No encontré eso en los reglamentos cargados\b/.test(respuesta ?? '');

const NO_ENCONTRADO = 'No encontré eso en los reglamentos cargados. Consultalo en Secretaría Académica o escribile al CEQ.';
const TEXTOS = '(?:reglamentos?|textos?|pasajes?|documentos?|guía|fuentes?)';
/**
 * La IA dice que no lo encontró: "No encontré información sobre…", "No hay información de… en los textos", "Los textos cargados no
 * mencionan…", "No se encontró información…". Lo que el reglamento niega es una respuesta: "En el reglamento no hay justificativo", "El
 * reglamento no indica un límite".
 */
const SIN_RESPUESTA = [
  new RegExp(`^(?:lo siento,? |perdón,? )?no (?:encontré|encuentro|hallé|pude encontrar|logré encontrar) .*\\b${TEXTOS}\\b`, 'i'),
  new RegExp(`^(?:lo siento,? |perdón,? )?no (?:hay|tengo|figura|aparece|existe) (?:ninguna? )?(?:información|datos|detalles|referencias?)\\b.*\\b${TEXTOS}\\b`, 'i'),
  new RegExp(`^(?:lo siento,? |perdón,? )?(?:en|dentro de) (?:los?|las?|el) ${TEXTOS}(?: cargados?| oficiales?| disponibles?| del CEQ| de la facultad)*,? no (?:(?:encontré|encuentro|hallé|pude encontrar|logré encontrar) |(?:hay|tengo|figura|aparece|existe) (?:ninguna? )?(?:información|datos|detalles|referencias?)\\b)`, 'i'),
  /^(?:lo siento,? |perdón,? )?no (?:encontré|encuentro|hallé|tengo|hay) (?:ninguna? )?(?:información|datos|detalles|referencias?) (?:sobre|de|del|acerca|al respecto)\b/i,
  /^(?:lo siento,? |perdón,? )?no se (?:encontr(?:ó|aron)|hall(?:ó|aron)|encuentran?) (?:ninguna? )?(?:información|datos|detalles|referencias?)\b/i,
  new RegExp(`^(?:lo siento,? |perdón,? )?no se menciona .*\\b${TEXTOS}\\b`, 'i'),
  new RegExp(`^(?:los?|las?|el) ${TEXTOS}(?: cargados?| oficiales?| disponibles?| del CEQ| de la facultad)* no mencionan? `, 'i'),
  /^(?:en )?los (?:textos|pasajes|documentos)(?: cargados| oficiales| disponibles)? no (?:mencionan|(?:contienen|traen|tienen|incluyen) (?:ninguna? )?(?:información|datos|detalles|referencias?)) /i,
];
const CIERRE_REPETIDO = /\s*Eso no figura en los textos cargados, confirmalo en Secretaría Académica\.?\s*$/i;
/** Palabras que no dicen de qué se habla: están en cualquier respuesta. */
const DE_CUALQUIERA = /^(?:sobre|para|como|cuando|cuant|donde|desde|hasta|tiene|puede|puedo|debe|hacer|haces|segun|menci|solo|reg?lam|texto|carga|infor|encon|docum|pasaj|figur|secre|acade|consu|confi|estud|carre|facul|parte|sucede|suced|pasa|tema|temas|dice|esta|este|esos|tambi|algun|otra|otro|pode|tene|todo|toda|cada|mism|nece|quier|quien|cual|caso|person)/;
/** Lo mismo dicho de otra forma: se pregunta por una "materia" y el reglamento dice "asignatura". */
const SINONIMOS: [string, RegExp][] = [
  ['mater', /^(?:asign)/], ['exame', /^(?:final|evalu|prueb)/], ['titul', /^(?:diplo)/], ['nota', /^(?:notas|calif)/], ['docen', /^(?:profe|catedr)/],
  ['revis', /^(?:recla|apela|impug)/], ['inasi', /^(?:falt|ausen|asist)/], ['repro', /^(?:aplaz|bocha|desap)/], ['aranc', /^(?:cuota|pago|pagar|tasas)/],
  ['matri', /^(?:inscr|anota|anoto)/], ['homol', /^(?:conva|equiv)/], ['labor', /^(?:pract)/], ['fraud', /^(?:copia|copio|machet|plagi)/], ['dispo', /^(?:celul|telef)/],
];
const raiz = (p: string) => SINONIMOS.find(([, r]) => r.test(p))?.[0] ?? p.slice(0, 5);
const raices = (t: string) => new Set((t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z]{4,}/g) ?? []).filter((p) => !DE_CUALQUIERA.test(p)).map(raiz));

/**
 * Si la IA arranca diciendo que no lo encontró y lo que sigue es de otra cosa, se dice eso una sola vez. Si lo que sigue habla de lo
 * que se preguntó, la respuesta queda entera. Si el "no figura" ya está dicho en el medio, se saca el cierre que lo repite.
 */
export function limpiarRespuesta(respuesta: string, pregunta = ''): string {
  const oraciones = respuesta.split(/(?<=[.!?](?:\s*\[[\d,;y ]+\]\.?)*)\s+(?=[\p{Lu}¿¡])|\n+/u).map((x) => x.trim()).filter(Boolean);
  const dice = (o: string) => { const t = o.replace(/\s*\[[\d,;y ]+\]/g, ''); return SIN_RESPUESTA.some((r) => r.test(t)) && !/\b(?:pero|aunque|sin embargo|sí)\b/i.test(t); };
  if (oraciones[0] && dice(oraciones[0])) {
    const pedido = raices(`${pregunta} ${oraciones[0]}`);
    const resto = raices(oraciones.slice(1).join(' ').replace(CIERRE_REPETIDO, ''));
    if (![...resto].some((p) => pedido.has(p))) return NO_ENCONTRADO;
  }
  return CIERRE_REPETIDO.test(respuesta) && oraciones.slice(0, -1).some(dice) ? respuesta.replace(CIERRE_REPETIDO, '') : respuesta;
}

/** Lo que se le dice a quien preguntó cuando no hay respuesta. */
export function mensajeSinRespuesta(estado: Exclude<RespuestaAsistente['estado'], 'ok'>, avisoDelPanel?: string | null): { titulo: string; texto: string } {
  switch (estado) {
    case 'sin_resultados':
      return {
        titulo: 'No lo encontré en los reglamentos cargados',
        texto: 'Probá con otras palabras. Si no aparece, consultalo en Secretaría Académica o escribile al CEQ: puede que ese tema todavía no esté cargado.',
      };
    case 'desactivado':
      return { titulo: 'El asistente está apagado por ahora', texto: avisoDelPanel?.trim() || 'Mientras tanto, mirá la guía de trámites o consultá en Secretaría Académica.' };
    case 'limite_usuario':
      return { titulo: 'Llegaste al tope de consultas de hoy', texto: 'Mañana vas a poder preguntar de nuevo. Mientras tanto, mirá la guía de trámites.' };
    case 'limite_total':
      return { titulo: 'El asistente está muy pedido hoy', texto: 'Se agotaron las consultas de hoy para todos. Probá mañana o mirá la guía de trámites.' };
  }
}

export type FormularioDocumento = { titulo: string; categoria: string; fuente_url: string; texto: string };
export type DocumentoNuevo = { titulo: string; categoria: string; fuente_url: string | null; texto: string };

export function validarDocumento(f: FormularioDocumento): { error: string } | { documento: DocumentoNuevo } {
  const titulo = f.titulo.trim();
  const categoria = f.categoria.trim();
  const texto = f.texto.replace(/\r/g, '').trim();
  const url = f.fuente_url.trim();
  if (titulo.length < 3) return { error: 'Poné un título (por ejemplo: "Reglamento de Régimen Académico").' };
  if (titulo.length > MAX_TITULO_DOCUMENTO) return { error: `El título es muy largo (máximo ${MAX_TITULO_DOCUMENTO} letras).` };
  if (!categoria) return { error: 'Elegí una categoría.' };
  if (categoria.length > MAX_CATEGORIA_DOCUMENTO) return { error: `La categoría es muy larga (máximo ${MAX_CATEGORIA_DOCUMENTO} letras).` };
  if (texto.length < MIN_TEXTO_DOCUMENTO) return { error: 'Pegá el texto del documento: es de donde el asistente saca las respuestas.' };
  if (texto.length > MAX_TEXTO_DOCUMENTO) return { error: `El texto es demasiado largo (máximo ${MAX_TEXTO_DOCUMENTO.toLocaleString('es-PY')} letras). Dividilo en dos documentos.` };
  if (url && !esHttps(url)) return { error: 'El enlace a la fuente tiene que empezar con https://' };
  return { documento: { titulo, categoria, fuente_url: url || null, texto } };
}

export type FormularioAjustesAsistente = { activo: boolean; limite_usuario: string; limite_total: string; aviso: string };
export type AjustesAsistenteNuevos = { activo: boolean; limite_usuario: number; limite_total: number; aviso: string | null };

export function validarAjustesAsistente(f: FormularioAjustesAsistente): { error: string } | { ajustes: AjustesAsistenteNuevos } {
  const entero = (t: string) => (/^\d{1,6}$/.test(t.trim()) ? Number(t.trim()) : NaN);
  const porUsuario = entero(f.limite_usuario);
  const total = entero(f.limite_total);
  if (!(porUsuario >= 1 && porUsuario <= 200)) return { error: 'Las consultas por persona y por día van de 1 a 200.' };
  if (!(total >= 1 && total <= 50000)) return { error: 'El total de consultas por día va de 1 a 50.000.' };
  const aviso = f.aviso.trim();
  if (aviso.length > MAX_AVISO_ASISTENTE) return { error: `El aviso es muy largo (máximo ${MAX_AVISO_ASISTENTE} letras).` };
  return { ajustes: { activo: f.activo, limite_usuario: porUsuario, limite_total: total, aviso: aviso || null } };
}

/** Reconoce lo que devuelve la función aunque venga incompleto o de una versión vieja. */
export function leerRespuesta(crudo: unknown, pregunta = ''): RespuestaAsistente | null {
  if (!crudo || typeof crudo !== 'object') return null;
  const c = crudo as Record<string, unknown>;
  const fuentes: FuenteAsistente[] = Array.isArray(c.fuentes)
    ? c.fuentes.flatMap((f): FuenteAsistente[] => {
        const x = f as Record<string, unknown> | null;
        if (!x || typeof x.titulo !== 'string' || typeof x.texto !== 'string') return [];
        const url = typeof x.url === 'string' && esHttps(x.url) ? x.url : null;
        return [{ n: typeof x.n === 'number' ? x.n : 0, titulo: x.titulo, url, texto: x.texto }];
      })
    : [];
  if (c.estado === 'ok') {
    const respuesta = typeof c.respuesta === 'string' && c.respuesta.trim() ? limpiarRespuesta(c.respuesta.trim(), pregunta) : null;
    return { estado: 'ok', modo: respuesta && c.modo === 'ia' ? 'ia' : 'extractos', respuesta, fuentes: esNoEncontrado(respuesta) ? [] : fuentes };
  }
  if (c.estado === 'sin_resultados' || c.estado === 'desactivado' || c.estado === 'limite_usuario' || c.estado === 'limite_total') {
    return { estado: c.estado, fuentes: [] };
  }
  return null;
}
