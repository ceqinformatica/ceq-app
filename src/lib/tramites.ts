/**
 * Guía de trámites: tipos y funciones puras (búsqueda, agrupado por
 * categoría y validación del formulario del panel de admin).
 */

export type Modalidad = 'presencial' | 'etramite' | 'mixto';

/** Lo que se guarda de un trámite (sin id ni orden). */
export type TramiteNuevo = {
  clave: string | null;
  categoria: string;
  nombre: string;
  descripcion: string | null;
  pasos: string[];
  requisitos: string[];
  costo: string | null;
  donde: string | null;
  plazo: string | null;
  contacto: string | null;
  modalidad: Modalidad | null;
  formulario_url: string | null;
  fuente_url: string | null;
};

export const CATEGORIAS_TRAMITE = [
  'Inscripciones y matrícula',
  'Exámenes',
  'Certificados y constancias',
  'Cambios de carrera y equivalencias',
  'Becas y exoneraciones',
  'Egreso y título',
  'Servicios',
  'Otros',
] as const;

export const TEXTO_MODALIDAD: Record<Modalidad, string> = {
  presencial: 'Presencial',
  etramite: 'En línea (e-Trámite)',
  mixto: 'Presencial o por correo',
};

export const LIMITE_NOMBRE_TRAMITE = 120;
export const LIMITE_TEXTO_TRAMITE = 4000;

/** Solo se abren enlaces https completos (sin espacios). */
export function esHttps(url: string | null | undefined): url is string {
  return typeof url === 'string' && /^https:\/\/\S+$/i.test(url.trim());
}

/** Minúsculas y sin tildes, para buscar "inscripcion" y encontrar "Inscripción". */
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/** Para los que piden pagar un arancel (y el pago mismo). */
const PAGO = 'pagar cuanto cuesta sale precio plata';

/**
 * Cómo lo dice un estudiante, por trámite (su clave). Solo suma palabras para
 * encontrarlo: no se muestran ni cambian el trámite. Los que el CEQ agrega desde
 * el panel no tienen clave y se buscan por su propio texto.
 */
export const PALABRAS_DE_ESTUDIANTE: Readonly<Record<string, string>> = {
  'matriculacion': 'anotarme anotarse matricularme inscribirme materias semestre',
  'pago-aranceles': `${PAGO} cuotas deuda vencimiento`,
  'arancel-cero': 'gratis no pagar',
  'agregado': 'anotarme sumar otra materia',
  'desmatriculacion': 'dejar materia abandonar salir sacarme borrarme',
  'inscripcion-finales': 'anotarme final rendir',
  'regularizacion': 'falte a un parcial no fui no rendi regu',
  'recuperatorio': 'recu recuperar desaprobe',
  'revision-examen': 'reclamo reclamar nota mal corregido',
  'justificacion-ausencia': 'falte falta me enferme enfermo enferma enfermedad reposo medico no fui',
  'certificado-estudios': `${PAGO} notas`,
  'constancia-general': PAGO,
  'homologacion': PAGO,
  'convalidacion': PAGO,
  'traslado-carrera': `${PAGO} cambiarme cambiar pasarme de carrera`,
  'traslado-externo': `${PAGO} cambiarme pasarme de facultad universidad`,
  'traslado-plan': 'cambiarme cambiar pasarme de plan',
  'prorroga-readmision': `${PAGO} volver reincorporarme`,
  'titulo-grado': PAGO,
};

/** Palabras que no dicen qué se busca ("me enfermé", "falté a un parcial"): no hace falta que estén en el trámite. */
const DE_RELLENO = new Set('a al como con de del donde el en es esta hago la las lo los me mi mis o para pedir por puedo que quiero se si tengo un una unas unos y'.split(' '));

type Buscable = Pick<TramiteNuevo, 'nombre' | 'categoria' | 'descripcion' | 'pasos' | 'requisitos'> & { clave?: string | null };

/** Filtra por todas las palabras de la búsqueda (en cualquier orden y campo), también como las diría un estudiante. */
export function filtrarTramites<T extends Buscable>(tramites: T[], busqueda: string, categoria: string | null = null): T[] {
  const todas = normalizar(busqueda).replace(/[¿?¡!.,;:]+/g, ' ').split(/\s+/).filter(Boolean);
  const conSentido = todas.filter((p) => !DE_RELLENO.has(p));
  const palabras = conSentido.length ? conSentido : todas;
  return tramites.filter((t) => {
    if (categoria && t.categoria !== categoria) return false;
    if (!palabras.length) return true;
    const texto = normalizar([t.nombre, t.categoria, t.descripcion ?? '', ...t.pasos, ...t.requisitos].join(' '));
    // Las de estudiante se comparan desde el principio de la palabra: "nota" no es "anotarme".
    const deEstudiante = ` ${PALABRAS_DE_ESTUDIANTE[t.clave ?? ''] ?? ''}`;
    return palabras.every((p) => texto.includes(p) || deEstudiante.includes(` ${p}`));
  });
}

/** Agrupa respetando el orden de CATEGORIAS_TRAMITE; las desconocidas van al final. */
export function agruparPorCategoria<T extends { categoria: string }>(tramites: T[]): { categoria: string; tramites: T[] }[] {
  const grupos = new Map<string, T[]>();
  for (const t of tramites) {
    const lista = grupos.get(t.categoria) ?? [];
    lista.push(t);
    grupos.set(t.categoria, lista);
  }
  const orden = (c: string) => {
    const i = (CATEGORIAS_TRAMITE as readonly string[]).indexOf(c);
    return i === -1 ? CATEGORIAS_TRAMITE.length - 1 : i;
  };
  return [...grupos.entries()]
    .sort(([a], [b]) => orden(a) - orden(b) || a.localeCompare(b, 'es'))
    .map(([categoria, lista]) => ({ categoria, tramites: lista }));
}

/** Un renglón por elemento: así se cargan pasos y requisitos en el panel. */
export function lineas(texto: string): string[] {
  return texto.split('\n').map((l) => l.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, '').trim()).filter(Boolean);
}

const vacioANull = (s: string | null | undefined) => {
  const t = (s ?? '').trim();
  return t ? t : null;
};

export interface FormularioTramite {
  nombre: string;
  categoria: string;
  descripcion: string;
  pasos: string;
  requisitos: string;
  costo: string;
  donde: string;
  plazo: string;
  contacto: string;
  modalidad: Modalidad | null;
  formulario_url: string;
  fuente_url: string;
}

/** Valida el formulario del panel y lo convierte en lo que se guarda. */
export function validarTramite(f: FormularioTramite, clave: string | null = null): { tramite: TramiteNuevo } | { error: string } {
  const nombre = f.nombre.trim();
  if (nombre.length < 3) return { error: 'Poné un nombre de al menos 3 letras.' };
  if (nombre.length > LIMITE_NOMBRE_TRAMITE) return { error: `El nombre puede tener hasta ${LIMITE_NOMBRE_TRAMITE} caracteres.` };
  const categoria = f.categoria.trim() || 'Otros';
  const pasos = lineas(f.pasos);
  if (!pasos.length) return { error: 'Escribí al menos un paso (uno por renglón).' };
  const largos = [f.descripcion, f.pasos, f.requisitos, f.costo, f.donde, f.plazo, f.contacto];
  if (largos.some((t) => t.length > LIMITE_TEXTO_TRAMITE)) return { error: `Cada campo puede tener hasta ${LIMITE_TEXTO_TRAMITE} caracteres.` };
  for (const [etiqueta, url] of [['formulario', f.formulario_url], ['fuente', f.fuente_url]] as const) {
    const u = url.trim();
    if (u && !esHttps(u)) return { error: `El enlace del ${etiqueta} tiene que empezar con https://` };
  }
  return {
    tramite: {
      clave,
      categoria,
      nombre,
      descripcion: vacioANull(f.descripcion),
      pasos,
      requisitos: lineas(f.requisitos),
      costo: vacioANull(f.costo),
      donde: vacioANull(f.donde),
      plazo: vacioANull(f.plazo),
      contacto: vacioANull(f.contacto),
      modalidad: f.modalidad,
      formulario_url: vacioANull(f.formulario_url),
      fuente_url: vacioANull(f.fuente_url),
    },
  };
}

/** Lo inverso: un trámite guardado como texto editable. */
export function aFormulario(t: TramiteNuevo): FormularioTramite {
  return {
    nombre: t.nombre,
    categoria: t.categoria,
    descripcion: t.descripcion ?? '',
    pasos: t.pasos.join('\n'),
    requisitos: t.requisitos.join('\n'),
    costo: t.costo ?? '',
    donde: t.donde ?? '',
    plazo: t.plazo ?? '',
    contacto: t.contacto ?? '',
    modalidad: t.modalidad,
    formulario_url: t.formulario_url ?? '',
    fuente_url: t.fuente_url ?? '',
  };
}

/** Escapa un texto para SQL ('...'). */
function sqlTexto(s: string | null): string {
  return s == null ? 'null' : `'${s.replace(/'/g, "''")}'`;
}

function sqlArreglo(a: string[]): string {
  return a.length ? `array[${a.map(sqlTexto).join(', ')}]::text[]` : `'{}'::text[]`;
}

/**
 * Genera el INSERT de los datos iniciales. ON CONFLICT (clave) DO NOTHING:
 * re-ejecutar la migración no pisa lo que el CEQ editó desde el panel.
 */
export function sqlSemilla(tramites: TramiteNuevo[]): string {
  const filas = tramites.map((t, i) =>
    `  (${[
      sqlTexto(t.clave), sqlTexto(t.categoria), sqlTexto(t.nombre), sqlTexto(t.descripcion), sqlArreglo(t.pasos), sqlArreglo(t.requisitos),
      sqlTexto(t.costo), sqlTexto(t.donde), sqlTexto(t.plazo), sqlTexto(t.contacto), sqlTexto(t.modalidad), sqlTexto(t.formulario_url),
      sqlTexto(t.fuente_url), String(i * 10),
    ].join(', ')})`,
  );
  return [
    'insert into public.tramites (clave, categoria, nombre, descripcion, pasos, requisitos, costo, donde, plazo, contacto, modalidad, formulario_url, fuente_url, orden) values',
    filas.join(',\n'),
    'on conflict (clave) do nothing;',
  ].join('\n');
}

/**
 * Dice si todas las fechas con día que figuran en el plazo ya pasaron.
 * `hoy` es la fecha de Paraguay como AAAA-MM-DD (hoyPy()).
 * El plazo es texto libre que carga el CEQ, así que ante la duda no avisa:
 *  - dd/mm/aaaa se lee tal cual;
 *  - dd/mm toma el año de la línea, solo si en la línea figura un único año;
 *    si no hay año, o hay más de uno, devuelve false;
 *  - las fechas de una línea van en orden: una sin año que queda antes de la
 *    anterior ("del 15/12 al 15/01") es del año siguiente;
 *  - con una fecha en otro formato, o un "desde" sin cierre, devuelve false.
 * Sin ninguna fecha legible, o con alguna que no pasó (hoy cuenta como no
 * vencida), devuelve false.
 */
export function plazoVencido(plazo: string | null, hoy: string): boolean {
  if (!plazo) return false;
  let hay = false;
  // Fechas en otro formato ("5 de marzo", 05-03-2026, 5/3/26): no se leen, así que no se puede afirmar nada.
  if (/\b\d{1,2}\s+de\s+(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\b|\b\d{1,2}[-.]\d{1,2}[-.]\d{2,4}\b|(?<![\d/])\d{1,2}\/\d{1,2}\/\d{2}(?![\d/])/i.test(plazo)) return false;
  for (const linea of plazo.split('\n')) {
    // "Desde el 10/03" sin cierre: sigue abierto.
    if (/\bdesde\b/i.test(linea) && !/\bdesde\b.*\b(?:hasta|al)\b/i.test(linea)) return false;
    const anios = new Set([...linea.matchAll(/\b(20\d\d)\b/g)].map((m) => Number(m[1])));
    let anterior: { iso: string } | null = null;
    for (const m of linea.matchAll(/(?<![\d/])(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?(?![\d/])/g)) {
      const [d, me] = [Number(m[1]), Number(m[2])];
      let anio: number;
      if (m[3]) anio = Number(m[3]);
      else {
        if (anios.size !== 1) return false;
        anio = [...anios][0];
        // Las fechas de una línea van en orden: una sin año que queda antes de la anterior
        // ("del 15/12 al 15/01") es del año siguiente.
        const mmdd = `${String(me).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        if (anterior && `${anio}-${mmdd}` < anterior.iso) {
          anio = Number(anterior.iso.slice(0, 4));
          if (`${anio}-${mmdd}` < anterior.iso) anio += 1;
        }
      }
      const fecha = new Date(Date.UTC(anio, me - 1, d));
      if (fecha.getUTCMonth() !== me - 1 || fecha.getUTCDate() !== d) continue;
      const iso = fecha.toISOString().slice(0, 10);
      anterior = { iso };
      hay = true;
      if (iso >= hoy) return false;
    }
  }
  return hay;
}

/** ¿El plazo nombra un mes sin día ("a fines de enero")? Ese período puede seguir vigente. */
export function mencionaPeriodoSinDia(plazo: string | null): boolean {
  return /\b(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\b/i.test(plazo ?? '');
}

export const TEXTO_PLAZO_VENCIDO =
  'Las fechas con día que figuran acá ya pasaron. Para el próximo plazo, confirmá en la Mesa de Entrada o en el calendario académico de la FCQ.';
export const TEXTO_OTRO_PERIODO = ' Si el plazo menciona otro período sin día exacto, ese puede seguir vigente.';
