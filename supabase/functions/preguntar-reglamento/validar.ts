// Revisa lo que contestó la IA antes de mostrarlo. Sin dependencias, para probarlo con node --test.
// Ante cualquier duda devuelve null: la app muestra entonces los pasajes tal cual, que siempre son seguros.

export const MENSAJE_NO_ENCONTRADO =
  'No encontré eso en los reglamentos cargados. Consultalo en Secretaría Académica o escribile al CEQ.';

const CITA = /^\d{1,2}(?:\s*(?:,|;|y)\s*\d{1,2})*$/;
const CORCHETE = /[\[【]([^\]】]*)[\]】]/g;
const NUMERO = /\d+(?:[.,]\d+)*/g;
const PALABRAS_NUMERO = /\b(cero|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|mil|primer[oa]?|segund[oa]|tercer[oa]?|cuart[oa]|quint[oa]|mitad|doble|triple)\b/i;
const ABREVIATURAS = /\b(Arts?|Res|Resol|inc|incs|N[º°]|n[º°]|núm|pág|etc|ej|Sr|Sra|Dr|Dra|Lic|Ing)\./g;
const DERIVACION = /\b(consult|confirm|escrib|acerc|pregunt|comunic|recurr|contact)\w*\b[^.]*\b(Secretar[ií]a|CEQ|Direcci[oó]n|Centro de Estudiantes|facultad)/i;

/** Un número en una forma comparable: "0,40" y "0.40" son iguales; "100.000" y "100000" también. */
function formas(n: string): string[] {
  const sinSep = n.replace(/[.,]/g, '');
  const decimal = n.replace(',', '.');
  return [...new Set([n, decimal, sinSep])];
}

/** Los números (completos, no pedazos de otros) que aparecen en un texto. */
function numerosDe(texto: string): Set<string> {
  const todos = new Set<string>();
  for (const n of texto.match(NUMERO) ?? []) for (const f of formas(n)) todos.add(f);
  return todos;
}

/**
 * Devuelve el texto listo para mostrar, o null si no hay que fiarse de él.
 *  - Texto plano (se sacan asteriscos, numerales y comillas invertidas).
 *  - Todo corchete tiene que ser una cita ([1], [2], [1, 2]) que remita a un pasaje que existe.
 *  - Cada oración con contenido lleva su cita (una oración que son solo citas se pega a la anterior).
 *    Se exceptúan la que termina en ":" (presenta una lista) y la que deriva a Secretaría o al CEQ, si no traen cifras.
 *  - Cada número de una oración (en cifras) tiene que estar, igual y completo, en los pasajes que esa oración cita.
 *    Una cantidad en letras ("cinco") también obliga a citar.
 *  - Sin citas: solo vale una negativa corta que abre la respuesta ("No lo encontré…") sin números;
 *    en ese caso se muestra un mensaje fijo y no el texto de la IA, que podría traer un dato inventado.
 */
export function validarRespuesta(crudo: string, pasajes: string[]): string | null {
  const texto = crudo.replace(/[*#`_]{1,3}/g, '').trim().slice(0, 3000);
  if (!texto) return null;

  const corchetes = [...texto.matchAll(CORCHETE)];
  for (const c of corchetes) {
    const dentro = c[1].trim();
    if (!CITA.test(dentro)) return null;
    for (const n of dentro.split(/[^\d]+/).filter(Boolean).map(Number)) if (n < 1 || n > pasajes.length) return null;
  }
  if (/[\[\]【】]/.test(texto.replace(CORCHETE, ''))) return null;

  if (!corchetes.length) {
    const negativa = /^\W{0,3}(\S+\s+){0,3}?(no (se )?(lo |la |los |las )?(encontr|encuentr|figura|aparece|esta en|está en|hay informaci|surge|se indica|se menciona|menciona)|no (puedo|pude) (responder|encontrar))/i.test(texto);
    const sobreElTema = /\b(informaci[oó]n|datos?|respuesta|eso|esto|tema)\b[^.]{0,40}\bno (se )?(encontr|encuentr|figura|aparece|esta|está|hay|surge|indica|menciona)/i.test(texto);
    return (negativa || sobreElTema) && texto.length <= 400 && !/\d/.test(texto) ? MENSAJE_NO_ENCONTRADO : null;
  }

  // Oraciones: se corta después de . ! ? o en un salto de línea (no tras "Art." y similares);
  // una que son solo citas se une a la anterior.
  const protegido = texto.replace(ABREVIATURAS, (m) => m.slice(0, -1) + '\u0001');
  const oraciones: string[] = [];
  for (const o of protegido.split(/(?<=[.!?])\s+|\n+/).map((x) => x.trim()).filter(Boolean)) {
    if (/^(?:[\[【][^\]】]*[\]】][\s.,;:]*)+$/.test(o) && oraciones.length) oraciones[oraciones.length - 1] += ' ' + o;
    else oraciones.push(o);
  }

  for (const original of oraciones) {
    const o = original.replace(/\u0001/g, '.');
    const citas = [...o.matchAll(CORCHETE)].flatMap((c) => c[1].split(/[^\d]+/).filter(Boolean).map(Number));
    const sinCitas = o.replace(CORCHETE, ' ');
    const cifras = sinCitas.match(NUMERO) ?? [];
    if (!citas.length) {
      const exenta = (o.trimEnd().endsWith(':') || DERIVACION.test(o)) && !cifras.length && !PALABRAS_NUMERO.test(o);
      const corta = sinCitas.replace(/[\s.,;:!?¿¡()"«»-]/g, '').length < 20 && !cifras.length && !PALABRAS_NUMERO.test(o);
      if (!exenta && !corta) return null;
      continue;
    }
    const permitidos = numerosDe(citas.map((n) => pasajes[n - 1]).join('\n'));
    for (const n of cifras) if (!formas(n).some((f) => permitidos.has(f))) return null;
  }
  return texto;
}
