// Revisa lo que contestó la IA antes de mostrarlo. Sin dependencias, para probarlo con node --test.
// Ante cualquier duda devuelve null: la app muestra entonces los pasajes tal cual, que siempre son seguros.

export const MENSAJE_NO_ENCONTRADO =
  'No encontré eso en los reglamentos cargados. Consultalo en Secretaría Académica o escribile al CEQ.';

const CITA = /^\d{1,2}(?:\s*(?:,|;|y)\s*\d{1,2})*$/;
const CORCHETE = /[\[【]([^\]】]*)[\]】]/g;
const NUMERO = /\d+(?:[.,]\d+)*/g;
const PALABRAS_NUMERO = /\b(cero|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|mil|primer[oa]?|segund[oa]|tercer[oa]?|cuart[oa]|quint[oa]|mitad|doble|triple)\b/i;
const ABREVIATURAS = /\b(Arts?|Res|Resol|inc|incs|N[º°]|n[º°]|núm|pág|etc|ej|Sr|Sra|Dr|Dra|Lic|Ing)\./g;
/** Marcas normativas (deber, requisito, límite, condición, negación, excepción): una oración sin cita que las tenga NO se saca nunca. Sin tildes y en minúscula. */
const NORMATIVO = /\b(tene[sr]?|tienen?|debes?|deben|deber|hace[n]? falta|necesit\w*|requisit\w*|requier\w*|oblig\w*|solo|solamente|unicamente|si|hasta|antes|hay que|afuera|aplica\w*|rige\w*|rigen|exig\w*|exclusiv\w*|exclu\w*|derog\w*|vari\w*|depend\w*|correspond\w*|despues|salvo|excepto|excepcion\w*|no|ni|nunca|jamas|sin|tampoco|ningun\w*|prohib\w*|perd\w*|pierd\w*|fuera|plazo|venc\w*|minim\w*|maxim\w*|menos|cuando|mientras|siempre|todos?|todas?|cada|alcanza\w*|basta\w*|suficiente|habilit\w*|permit\w*|podes|puedes?|pueden)\b/;
/** Cortesías sin contenido: se pueden sacar aunque no tengan cita. */
const CORTESIA = /^(espero que|cualquier duda|si (tenes|tienes|necesitas|queres|quieres) (mas|otra|alguna)|avisame|suerte|exitos|saludos|de nada|con gusto|hola|buen[ao]s)/;
/** Oraciones que se apoyan en la anterior: si antes se sacó una, estas quedan sin sentido (se mira todas las que siguen). */
const DEPENDE = /^(?:y|e|salvo|excepto|a menos que|pero|aunque|sin embargo|en cambio|por otro lado|ahora bien|solo si|este|esta|esto|eso|ese|esa|esos|esas|estos|estas|el mismo|la misma|lo mismo|su|sus|en ella|en el|para eso|para este|para esto|se la|se lo|aquel\w*|ambos|ambas|ellos|ellas|en ese caso|en tal caso|en ambos casos|en esos casos|con eso|con todo eso|con esto|por eso|por lo tanto|entonces|ademas|tambien|asimismo|igualmente|asi|dicho|dicha|dichos|dichas|de lo contrario|caso contrario|si no|quienes|ahi|alli|aca)(?![\p{L}\p{N}])/iu;
const CIERRE_FIJO = /^eso no figura en los textos cargados, confirmalo en secretaria academica\.?$/;
const AVISO_PARCIAL = 'Saqué lo que no pude comprobar en los textos oficiales: confirmá lo demás en Secretaría Académica.';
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
/** `parcial`: si una oración suelta no se puede verificar, se la saca (con reglas de seguridad) en vez de descartar todo. Solo en el reintento. */
export function validarRespuesta(crudo: string, pasajes: string[], opciones: { parcial?: boolean } = {}): string | null {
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

  // Cada oración se verifica por separado. En el modo parcial (solo en el reintento) se pueden sacar oraciones sueltas sin cita, y solo
  // si eso no puede cambiar el sentido de lo que queda; una oración CON cita que trae un dato no verificable invalida todo.
  const sinTildes = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const hayLista = oraciones.some((o) => /^\s*(?:[-•*]|\d+[.)])\s/.test(o) || o.trimEnd().endsWith(':'));
  const buenas: string[] = [];
  let sacadas = 0;
  for (const original of oraciones) {
    const o = original.replace(/\u0001/g, '.');
    const citas = [...o.matchAll(CORCHETE)].flatMap((c) => c[1].split(/[^\d]+/).filter(Boolean).map(Number));
    const sinCitas = o.replace(CORCHETE, ' ');
    const cifras = sinCitas.match(NUMERO) ?? [];
    let valida = true;
    if (!citas.length) {
      const limpia0 = sinTildes(sinCitas).replace(/[^a-zñ0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
      const exenta = (o.trimEnd().endsWith(':') || DERIVACION.test(o)) && !cifras.length && !PALABRAS_NUMERO.test(o);
      const corta = sinCitas.replace(/[\s.,;:!?¿¡()"«»-]/g, '').length < 20 && !cifras.length && !PALABRAS_NUMERO.test(o) && CORTESIA.test(limpia0);
      valida = exenta || corta;
      if (!valida) {
        const limpia = limpia0;
        const sacable = opciones.parcial === true && !hayLista && !cifras.length && !PALABRAS_NUMERO.test(o) && (CORTESIA.test(limpia) || !NORMATIVO.test(limpia));
        if (!sacable) return null;
        sacadas++;
        continue;
      }
    } else {
      const permitidos = numerosDe(citas.map((n) => pasajes[n - 1]).join('\n'));
      if (!cifras.every((n) => formas(n).some((f) => permitidos.has(f)))) return null;
    }
    // Solo se puede sacar al final: una oración con cita que viene después de una sacada podría apoyarse en ella (sujeto omitido, "este", etc.).
    if (sacadas && citas.length) return null;
    // Después de sacar algo, ninguna oración que siga puede apoyarse en lo anterior (salvo el cierre fijo del prompt).
    if (sacadas && !CIERRE_FIJO.test(sinTildes(sinCitas).trim()) && DEPENDE.test(sinTildes(sinCitas).replace(/^[\s\-•*\d.)]+/, ''))) return null;
    buenas.push(o);
  }
  if (!sacadas) return texto;
  // Tiene que quedar algo con contenido citado, y más de lo que se sacó.
  if (!buenas.some((o) => /[\[【]/.test(o)) || sacadas > buenas.length) return null;
  const resultado = buenas.join(' ');
  return `${resultado} ${AVISO_PARCIAL}`;
}

/**
 * De los turnos que manda la app, las respuestas de Curie y las preguntas que ella contestó. Las versiones viejas mandan también las
 * preguntas que se contestaron en el celular con datos de la persona, sin su respuesta: una pregunta suelta no llega a la IA.
 */
export function soloContestadas(turnos: unknown[]): unknown[] {
  const deCurie = (t: unknown) => (t as { de?: unknown } | null | undefined)?.de === 'curie';
  return turnos.filter((t, i) => deCurie(t) || deCurie(turnos[i + 1]));
}
