// Revisa lo que contestó la IA antes de mostrarlo. Sin dependencias, para probarlo con node --test.

export const MENSAJE_NO_ENCONTRADO =
  'No encontré eso en los reglamentos cargados. Consultalo en Secretaría Académica o escribile al CEQ.';

/**
 * Devuelve el texto listo para mostrar, o null si no hay que fiarse de él (se muestran los pasajes).
 *  - Texto plano (se sacan asteriscos, numerales y comillas invertidas).
 *  - Con citas: TODAS tienen que remitir a un pasaje que existe ([1], [2], [1, 2]).
 *  - Sin citas: solo vale si es una negativa corta ("no lo encontré") sin números; en ese caso se
 *    muestra un mensaje fijo y no el texto de la IA, que podría traer un dato inventado.
 */
export function validarRespuesta(crudo: string, cantidadFuentes: number): string | null {
  const texto = crudo.replace(/[*#`_]{1,3}/g, '').trim().slice(0, 3000);
  if (!texto) return null;
  const grupos = [...texto.matchAll(/\[(\d{1,2}(?:\s*[,;y]\s*\d{1,2})*)\]/g)];
  if (grupos.length) {
    const numeros = grupos.flatMap((g) => g[1].split(/[^\d]+/).filter(Boolean).map(Number));
    return numeros.every((n) => n >= 1 && n <= cantidadFuentes) ? texto : null;
  }
  const negativa = /^\W{0,3}(\S+\s+){0,2}?(no (lo |la |los |las )?(encontr|figura|aparece|esta en|está en|hay informaci|surge|se indica|se menciona|menciona)|no (puedo|pude) (responder|encontrar))/i.test(texto);
  return negativa && texto.length <= 400 && !/\d/.test(texto) ? MENSAJE_NO_ENCONTRADO : null;
}
