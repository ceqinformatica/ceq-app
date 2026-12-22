// Revisa lo que contestó la IA antes de mostrarlo. Sin dependencias, para probarlo con node --test.
// Ante cualquier duda devuelve null: la app muestra entonces los pasajes tal cual, que siempre son seguros.

export const MENSAJE_NO_ENCONTRADO =
  'No encontré eso en los reglamentos cargados. Consultalo en Secretaría Académica o escribile al CEQ.';

const CITA = /^\d{1,2}(?:\s*(?:,|;|y)\s*\d{1,2})*$/;

/** Números de la respuesta (sin las citas), por ejemplo "60", "0,40", "100.000". */
function numerosDe(texto: string): string[] {
  return texto.match(/\d+(?:[.,]\d+)*/g) ?? [];
}

const sinSeparadores = (t: string) => t.replace(/[.,\s]/g, '');

/**
 * Devuelve el texto listo para mostrar, o null si no hay que fiarse de él.
 *  - Texto plano (se sacan asteriscos, numerales y comillas invertidas).
 *  - Todo corchete tiene que ser una cita ([1], [2], [1, 2]) que remita a un pasaje que existe.
 *  - Cada oración con contenido lleva su cita (una oración que son solo citas se pega a la anterior).
 *  - Cada número de la respuesta tiene que estar en alguno de los pasajes citados.
 *  - Sin citas: solo vale una negativa corta que abre la respuesta ("No lo encontré…") sin números;
 *    en ese caso se muestra un mensaje fijo y no el texto de la IA, que podría traer un dato inventado.
 */
export function validarRespuesta(crudo: string, pasajes: string[]): string | null {
  const texto = crudo.replace(/[*#`_]{1,3}/g, '').trim().slice(0, 3000);
  if (!texto) return null;

  const corchetes = [...texto.matchAll(/[\[【]([^\]】]*)[\]】]/g)];
  const citadas = new Set<number>();
  for (const c of corchetes) {
    const dentro = c[1].trim();
    if (!CITA.test(dentro)) return null;
    for (const n of dentro.split(/[^\d]+/).filter(Boolean).map(Number)) {
      if (n < 1 || n > pasajes.length) return null;
      citadas.add(n);
    }
  }
  if (/[\[\]【】]/.test(texto.replace(/[\[【][^\]】]*[\]】]/g, ''))) return null;

  if (!corchetes.length) {
    const negativa = /^\W{0,3}(\S+\s+){0,2}?(no (se )?(lo |la |los |las )?(encontr|figura|aparece|esta en|está en|hay informaci|surge|se indica|se menciona|menciona)|no (puedo|pude) (responder|encontrar))/i.test(texto);
    return negativa && texto.length <= 400 && !/\d/.test(texto) ? MENSAJE_NO_ENCONTRADO : null;
  }

  // Oraciones: se corta después de . ! ? o en un salto de línea; una que son solo citas se une a la anterior.
  const oraciones: string[] = [];
  for (const o of texto.split(/(?<=[.!?])\s+|\n+/).map((x) => x.trim()).filter(Boolean)) {
    if (/^(?:[\[【][^\]】]*[\]】][\s.,;:]*)+$/.test(o) && oraciones.length) oraciones[oraciones.length - 1] += ' ' + o;
    else oraciones.push(o);
  }
  for (const o of oraciones) {
    const sinCitas = o.replace(/[\[【][^\]】]*[\]】]/g, '').replace(/[\s.,;:!?¿¡()"«»-]/g, '');
    if (sinCitas.length >= 20 && !/[\[【]/.test(o)) return null;
  }

  const citado = [...citadas].map((n) => pasajes[n - 1]).join('\n');
  const citadoPlano = sinSeparadores(citado);
  const sinCorchetes = texto.replace(/[\[【][^\]】]*[\]】]/g, ' ');
  for (const n of numerosDe(sinCorchetes)) {
    if (!citado.includes(n) && !citadoPlano.includes(sinSeparadores(n))) return null;
  }
  return texto;
}
