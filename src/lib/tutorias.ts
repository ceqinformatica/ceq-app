/**
 * Tutorías entre estudiantes: lógica pura (sin React ni Supabase) con pruebas.
 * Una persona publica UNA oferta (nombre, materias, modalidad, WhatsApp, descripción);
 * los demás la buscan, le escriben por WhatsApp, la comparten, la reportan o la bloquean.
 */
import { celularParaWhatsApp } from './contactos.ts';
import { CORREO_CONTACTO } from './legal.ts';

export type Modalidad = 'virtual' | 'presencial' | 'ambas';
export const MODALIDADES: { valor: Modalidad; texto: string }[] = [
  { valor: 'presencial', texto: 'Presencial' },
  { valor: 'virtual', texto: 'Virtual' },
  { valor: 'ambas', texto: 'Las dos' },
];
export const TEXTO_MODALIDAD: Record<Modalidad, string> = { virtual: 'Virtual', presencial: 'Presencial', ambas: 'Virtual y presencial' };

export type MotivoReporte = 'datos_falsos' | 'ofensivo' | 'spam' | 'otro';
export const MOTIVOS_REPORTE: { valor: MotivoReporte; texto: string }[] = [
  { valor: 'datos_falsos', texto: 'Datos falsos o engañosos' },
  { valor: 'ofensivo', texto: 'Contenido ofensivo' },
  { valor: 'spam', texto: 'Publicidad o spam' },
  { valor: 'otro', texto: 'Otro motivo' },
];
export const TEXTO_MOTIVO: Record<MotivoReporte, string> = Object.fromEntries(MOTIVOS_REPORTE.map((m) => [m.valor, m.texto])) as Record<MotivoReporte, string>;

export const MAX_MATERIAS = 8;
export const MAX_DESCRIPCION = 300;
export const MAX_NOMBRE = 60;
export const MAX_LARGO_MATERIA = 60;

/**
 * Una publicación como la ven los demás (vista tutorias_publicas): sin el id de la persona y sin su
 * número, que se pide al tocar WhatsApp o Compartir (así nadie se lleva la lista entera de celulares).
 */
export type TutoriaPublica = {
  id: string; nombre: string; materias: string[]; modalidad: Modalidad; descripcion: string; created_at: string; es_mia: boolean;
};

/** Mi propia publicación, con su estado (la tabla solo la lee su dueño). */
export type MiTutoria = {
  id: string; nombre: string; materias: string[]; modalidad: Modalidad; whatsapp: string; descripcion: string;
  pausada: boolean; moderacion: 'pendiente' | 'aprobada' | 'quitada'; motivo_quitada: string | null; created_at: string;
};

export type FormTutoria = { nombre: string; materias: string[]; modalidad: Modalidad; telefono: string; descripcion: string };
export type TutoriaGuardable = { nombre: string; materias: string[]; modalidad: Modalidad; whatsapp: string; descripcion: string };

/** Sin tildes, en minúscula y con espacios simples: para buscar sin que importe cómo se escribió. */
export const normalizar = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

const ROMANOS: Record<string, string> = { 1: 'i', 2: 'ii', 3: 'iii', 4: 'iv', 5: 'v', 6: 'vi' };
const ES_NUMERO = /^(i|ii|iii|iv|v|vi)$/;
/** Las palabras de un texto para comparar: sin tildes y con 1, 2, 3 como I, II, III ("calculo 1" es Cálculo I). */
const palabrasDe = (t: string) => normalizar(t).split(/[^a-z0-9]+/).filter(Boolean).map((p) => ROMANOS[p] ?? p);
/** Dos nombres de materia escritos distinto que son la misma ("Cálculo 1" y "calculo I"). */
const claveMateria = (t: string) => palabrasDe(t).join(' ') || normalizar(t);
/** ¿Están todas las palabras buscadas? El número va entero (I no es II); el resto alcanza con una parte ("fisico"). */
const estanTodas = (buscadas: string[], en: string[]) => buscadas.every((b) => en.some((p) => (ES_NUMERO.test(b) ? p === b : p.includes(b))));

export const limpiarMateria = (t: string) => t.replace(/\s+/g, ' ').trim();

/** Suma una materia a la lista si es válida y no está repetida (sin importar mayúsculas ni tildes). */
export function agregarMateria(lista: readonly string[], texto: string): { lista: string[] } | { error: string } {
  const m = limpiarMateria(texto);
  if (m.length < 2) return { error: 'Escribí el nombre de la materia.' };
  if (m.length > MAX_LARGO_MATERIA) return { error: `El nombre de la materia puede tener hasta ${MAX_LARGO_MATERIA} letras.` };
  if (lista.some((x) => claveMateria(x) === claveMateria(m))) return { error: 'Esa materia ya está en la lista.' };
  if (lista.length >= MAX_MATERIAS) return { error: `Podés ofrecer hasta ${MAX_MATERIAS} materias.` };
  return { lista: [...lista, m] };
}

export function validarTutoria(f: FormTutoria): { valor: TutoriaGuardable } | { error: string } {
  const nombre = limpiarMateria(f.nombre);
  if (nombre.length < 2) return { error: 'Escribí tu nombre.' };
  if (nombre.length > MAX_NOMBRE) return { error: `El nombre puede tener hasta ${MAX_NOMBRE} letras.` };
  if (!f.materias.length) return { error: 'Sumá al menos una materia que enseñes.' };
  const whatsapp = celularParaWhatsApp(f.telefono);
  if (!whatsapp) return { error: 'Poné un celular de Paraguay con WhatsApp, por ejemplo 0981 123 456.' };
  const descripcion = f.descripcion.trim();
  if (descripcion.length > MAX_DESCRIPCION) return { error: `La descripción puede tener hasta ${MAX_DESCRIPCION} letras.` };
  return { valor: { nombre, materias: f.materias.map(limpiarMateria), modalidad: f.modalidad, whatsapp, descripcion } };
}

/** El número guardado (595981123456) como se escribe en Paraguay: 0981 123 456. */
export function telefonoLegible(whatsapp: string): string {
  const m = /^595(9\d{2})(\d{3})(\d{3})$/.exec(whatsapp);
  return m ? `0${m[1]} ${m[2]} ${m[3]}` : whatsapp;
}

/** El mensaje que arma la app al tocar WhatsApp. */
export function mensajeWhatsApp(tutor: string, estudiante: string | null | undefined, materia: string): string {
  const yo = limpiarMateria(estudiante ?? '') || 'un estudiante';
  return `Hola, ${tutor}. Te escribe ${yo}. Encontré tu número en Portal FCQ y me interesan tus clases particulares de ${materia}.`;
}

/** Enlace de wa.me con el mensaje ya escrito; `materia` es la que se buscó, o la primera. */
export function enlaceWhatsApp(t: Pick<TutoriaPublica, 'nombre' | 'materias'> & { whatsapp: string }, estudiante: string | null | undefined, materia?: string): string {
  const elegida = (materia && t.materias.find((x) => claveMateria(x) === claveMateria(materia))) || t.materias[0];
  return `https://wa.me/${t.whatsapp}?text=${encodeURIComponent(mensajeWhatsApp(t.nombre, estudiante, elegida))}`;
}

/** Texto para compartir la publicación por fuera de la app (lleva el enlace de WhatsApp de quien la publicó). */
export function textoCompartir(t: Pick<TutoriaPublica, 'nombre' | 'materias' | 'modalidad' | 'descripcion'> & { whatsapp: string }): string {
  const lineas = [
    `Clases particulares en Portal FCQ: ${t.nombre}`,
    `Materias: ${t.materias.join(', ')}`,
    `Modalidad: ${TEXTO_MODALIDAD[t.modalidad]}`,
  ];
  if (t.descripcion) lineas.push(t.descripcion);
  lineas.push(`Escribile: https://wa.me/${t.whatsapp}`);
  return lineas.join('\n');
}

/** Filtra por lo escrito, palabra por palabra y en cualquier orden (materia, nombre o descripción), y por modalidad; "ambas" también sirve a quien busca una sola. */
export function buscarTutorias<T extends Pick<TutoriaPublica, 'nombre' | 'materias' | 'modalidad' | 'descripcion'>>(lista: readonly T[], busqueda: string, modalidad: Modalidad | 'todas' = 'todas'): T[] {
  const q = palabrasDe(busqueda);
  return lista.filter((t) => {
    if (modalidad !== 'todas' && t.modalidad !== modalidad && t.modalidad !== 'ambas') return false;
    if (!q.length) return true;
    // Materia por materia: "calculo 1" no tiene que encontrar a quien da Cálculo II y Física I.
    const resto = palabrasDe(`${t.nombre} ${t.descripcion}`);
    return t.materias.some((m) => estanTodas(q, [...palabrasDe(m), ...resto]));
  });
}

/** La materia que se buscó entre las del tutor (para armar el mensaje), si la hay. */
export function materiaBuscada(t: Pick<TutoriaPublica, 'materias'>, busqueda: string): string | undefined {
  const q = palabrasDe(busqueda);
  return q.length ? t.materias.find((m) => estanTodas(q, palabrasDe(m))) : undefined;
}

/** Materias que hay en la lista, sin repetir, de la más ofrecida a la menos (para los atajos de búsqueda). */
export function materiasOfrecidas(lista: readonly Pick<TutoriaPublica, 'materias'>[], max = 12): string[] {
  const cuenta = new Map<string, { texto: string; n: number }>();
  for (const t of lista) for (const m of t.materias) {
    const k = claveMateria(m);
    const e = cuenta.get(k);
    if (e) e.n++; else cuenta.set(k, { texto: m, n: 1 });
  }
  return [...cuenta.values()].sort((a, b) => b.n - a.n || a.texto.localeCompare(b.texto, 'es')).slice(0, max).map((e) => e.texto);
}

/** Cómo se ve mi publicación: lo que dice el cartel de estado. */
export function estadoMiTutoria(t: Pick<MiTutoria, 'pausada' | 'moderacion'>): { texto: string; detalle: string; tono: 'ok' | 'aviso' | 'error' } {
  if (t.moderacion === 'quitada') return { texto: 'Quitada por el CEQ', detalle: `Ya no la ve nadie. Si querés que la revisen de nuevo o que la borren, escribí a ${CORREO_CONTACTO}.`, tono: 'error' };
  if (t.moderacion === 'pendiente') return { texto: 'En revisión del CEQ', detalle: 'Hasta que el CEQ la revise no la ve nadie. Podés borrarla o esperar su respuesta.', tono: 'aviso' };
  if (t.pausada) return { texto: 'En pausa', detalle: 'Nadie la ve. Tocá "Mostrar de nuevo" cuando quieras volver a dar clases.', tono: 'aviso' };
  return { texto: 'Visible para todos', detalle: 'Los demás estudiantes la ven en "Busco tutor".', tono: 'ok' };
}

export const TOPE_REPORTES = 'Ya mandaste muchos reportes hoy. Probá de nuevo mañana.';
