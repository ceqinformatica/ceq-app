// Revisa lo que contestó la IA antes de mostrarlo. Sin dependencias, para probarlo con node --test.
// Ante cualquier duda devuelve null: la app muestra entonces los pasajes tal cual, que siempre son seguros.

export const MENSAJE_NO_ENCONTRADO =
  'No encontré eso en los reglamentos cargados. Consultalo en Secretaría Académica o escribile al CEQ.';

const CITA = /^\d{1,2}(?:\s*(?:,|;|y)\s*\d{1,2})*$/;
const CORCHETE = /[\[【]([^\]】]*)[\]】]/g;
const NUMERO = /\d+(?:[.,]\d+)*/g;
const PALABRAS_NUMERO = /\b(cero|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|mil|primer[oa]?|segund[oa]|tercer[oa]?|cuart[oa]|quint[oa]|mitad|doble|triple)\b/i;
const ABREVIATURAS = /\b(Arts?|Res|Resol|inc|incs|N[º°]|n[º°]|núm|pág|etc|ej|Sr|Sra|Dr|Dra|Lic|Ing)\./g;
/** Marcas de una negación o excepción: si una oración así no se puede verificar, no se muestra nada de la IA. */
const SENTIDO = /\b(no|ni|nunca|jam[aá]s|sin|salvo|excepto|excepci[oó]n|solo si|[uú]nicamente|siempre que|siempre y cuando|a menos que|pero|aunque|sin embargo|except\w+|excluy\w+)\b/i;
/** Oraciones que se apoyan en la anterior: si la anterior se sacó, esta queda sin sentido. */
const DEPENDE = /^(salvo|excepto|a menos que|pero|aunque|sin embargo|en cambio|por otro lado|ahora bien|solo si|esto|eso|ese|esa|esos|esas|en ese caso|en tal caso|por eso|por lo tanto|entonces|adem[aá]s|tambi[eé]n|asimismo|igualmente|as[ií]|de lo contrario|si no)\b/i;
const AVISO_PARCIAL = 'Puede faltar algún detalle: confirmalo en Secretaría Académica.';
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

  // Cada oración se verifica por separado. Las que no se pueden verificar se sacan y se avisa; si sacarlas pudiera cambiar el
  // sentido de lo que queda (una negación, una excepción, una oración que depende de la anterior), no se muestra el texto de la IA.
  const buenas: string[] = [];
  let sacadas = 0;
  let sacadaPendiente = false;
  for (const original of oraciones) {
    const o = original.replace(/\u0001/g, '.');
    const citas = [...o.matchAll(CORCHETE)].flatMap((c) => c[1].split(/[^\d]+/).filter(Boolean).map(Number));
    const sinCitas = o.replace(CORCHETE, ' ');
    const cifras = sinCitas.match(NUMERO) ?? [];
    let valida = true;
    if (!citas.length) {
      const exenta = (o.trimEnd().endsWith(':') || DERIVACION.test(o)) && !cifras.length && !PALABRAS_NUMERO.test(o);
      const corta = sinCitas.replace(/[\s.,;:!?¿¡()"«»-]/g, '').length < 20 && !cifras.length && !PALABRAS_NUMERO.test(o);
      valida = exenta || corta;
    } else {
      const permitidos = numerosDe(citas.map((n) => pasajes[n - 1]).join('\n'));
      valida = cifras.every((n) => formas(n).some((f) => permitidos.has(f)));
    }
    if (!valida) {
      if (SENTIDO.test(sinCitas)) return null; // una negación o excepción no verificada: mejor mostrar los textos oficiales
      sacadas++;
      sacadaPendiente = true;
      continue;
    }
    if (sacadaPendiente && DEPENDE.test(sinCitas.trim())) return null; // seguía a una oración que se sacó
    sacadaPendiente = false;
    buenas.push(o);
  }
  if (!sacadas) return texto;
  // Tiene que quedar algo con contenido citado, y no menos de la mitad de lo que dijo la IA.
  const conContenido = buenas.filter((o) => /[\[【]/.test(o));
  if (!conContenido.length || sacadas > buenas.length) return null;
  const resultado = buenas.join(' ');
  return DERIVACION.test(buenas[buenas.length - 1] ?? '') ? resultado : `${resultado} ${AVISO_PARCIAL}`;
}
