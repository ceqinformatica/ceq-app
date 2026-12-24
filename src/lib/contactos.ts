/**
 * Contactos del CEQ y de los representantes estudiantiles, y link al buzón de
 * sugerencias de la facultad. Todo lo carga y cambia el CEQ desde el panel
 * (textos_app, clave 'contactos'); sin nada guardado solo está el buzón oficial.
 * Sin dependencias de React ni de Supabase.
 */
export const BUZON_FACULTAD = 'https://www.qui.una.py/buzon-de-sugerencias/';

export type GrupoContacto = 'repres' | 'ceq';
/** `seccion` es opcional y libre ("Consejo Superior Universitario", "Finanzas"…); los contactos viejos no la tienen. */
export type Contacto = { grupo: GrupoContacto; seccion: string; nombre: string; cargo: string; correo: string; telefono: string; enlace: string };
export type SeccionContactos = { titulo: string; contactos: Contacto[] };
export type DatosContactos = { buzon: string; contactos: Contacto[] };

export const MAX_CONTACTOS = 80;
export const TITULO_GRUPO: Record<GrupoContacto, string> = { repres: 'Representantes estudiantiles', ceq: 'Comisión directiva del CEQ' };
/** Para el selector de arriba de la pantalla Contactos, donde el título entero no entra. */
export const NOMBRE_CORTO_GRUPO: Record<GrupoContacto, string> = { repres: 'Representantes', ceq: 'CEQ' };
/** Cómo se llama en la lista el área de los contactos que no tienen sección. */
export const TITULO_SIN_SECCION: Record<GrupoContacto, string> = { repres: 'Representantes', ceq: 'Comisión Directiva' };

const texto = (v: unknown, max: number): string => (typeof v === 'string' && v.trim().length <= max ? v.trim() : '');
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TELEFONO = /^\+?[0-9][0-9 ()\-]{5,24}$/;

/** Solo https válidos: nada de javascript: ni esquemas raros. */
export function enlaceValido(v: string): boolean {
  if (!/^https:\/\/[^\s\\]+$/i.test(v) || v.length > 300) return false;
  try {
    const u = new URL(v);
    // Sin usuario ni clave: https://instagram.com@otro.com parece una cosa y abre otra.
    return !u.username && !u.password && u.hostname.includes('.') && !u.hostname.endsWith('.');
  } catch {
    return false;
  }
}

let guardados: DatosContactos | null = null;

/** Lo que llegó de la base: lo roto se ignora. */
export function fijarContactos(valor: unknown) {
  guardados = null;
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return;
  const v = valor as { buzon?: unknown; contactos?: unknown };
  const buzon = typeof v.buzon === 'string' && enlaceValido(v.buzon.trim()) ? v.buzon.trim() : BUZON_FACULTAD;
  const lista: Contacto[] = [];
  if (Array.isArray(v.contactos)) {
    for (const x of v.contactos.slice(0, MAX_CONTACTOS)) {
      if (!x || typeof x !== 'object') continue;
      const c = validarContacto(x as Partial<Contacto>);
      if ('contacto' in c) lista.push(c.contacto);
    }
  }
  guardados = { buzon, contactos: lista };
}

export const datosContactos = (): DatosContactos => guardados ?? { buzon: BUZON_FACULTAD, contactos: [] };
export const hayContactosPropios = () => guardados != null;

export function validarContacto(c: Partial<Contacto>): { contacto: Contacto } | { error: string } {
  const nombre = texto(c.nombre, 80);
  if (!nombre) return { error: 'Escribí el nombre (hasta 80 letras).' };
  const cargo = texto(c.cargo, 80);
  const seccion = texto(c.seccion, 60);
  const correo = texto(c.correo, 120);
  const telefono = texto(c.telefono, 30);
  const enlace = texto(c.enlace, 300);
  if (correo && !CORREO.test(correo)) return { error: 'El correo no parece válido.' };
  if (telefono && !TELEFONO.test(telefono)) return { error: 'El teléfono no parece válido (solo números, espacios, + y guiones).' };
  if (enlace && !enlaceValido(enlace)) return { error: 'El enlace no es válido: copialo completo, empezando con https://' };
  if (!correo && !telefono && !enlace) return { error: 'Poné al menos un medio de contacto: correo, teléfono o enlace.' };
  const grupo: GrupoContacto = c.grupo === 'ceq' ? 'ceq' : 'repres';
  return { contacto: { grupo, seccion, nombre, cargo, correo, telefono, enlace } };
}

export function validarBuzon(v: string): { buzon: string } | { error: string } {
  const t = v.trim();
  if (!t) return { buzon: BUZON_FACULTAD };
  return enlaceValido(t) ? { buzon: t } : { error: 'El enlace del buzón tiene que empezar con https://' };
}

/** Lo que se guarda en la base. */
export const valorGuardable = (d: DatosContactos): DatosContactos => ({ buzon: d.buzon, contactos: d.contactos });

export const contactosDe = (d: DatosContactos, grupo: GrupoContacto) => d.contactos.filter((c) => c.grupo === grupo);

export const telefonoParaLlamar = (t: string) => t.replace(/[^\d+]/g, '');

/**
 * El celular paraguayo como lo pide wa.me (595 y nueve cifras), escrito como
 * sea: "0981 000 000", "+595 981 000 000" o "981000000". Con un teléfono fijo,
 * un número de otro país o uno incompleto da null: ahí no se ofrece WhatsApp.
 */
export function celularParaWhatsApp(telefono: string): string | null {
  const n = telefonoParaLlamar(telefono);
  const m = /^(?:(?:\+|00)?5950?|0)?(9\d{8})$/.exec(n);
  return m ? `595${m[1]}` : null;
}

/**
 * Un enlace que abre la charla con una persona: tiene que traer el número (o
 * ser un enlace corto de WhatsApp Business, wa.me/message/…). Uno incompleto,
 * como "https://wa.me/", no cuenta: si contara, taparía un celular que sirve.
 * Los de grupos (chat.whatsapp.com) tampoco.
 */
const esEnlaceWhatsApp = (enlace: string) =>
  /^https:\/\/wa\.me\/(\+?\d{7,15}|(message|qr)\/\w+)([/?#]|$)/i.test(enlace) ||
  /^https:\/\/(api|www)\.whatsapp\.com\/send\/?\?([^#]*&)?phone=(\+|%2B)?\d{7,15}(&|#|$)/i.test(enlace);

/**
 * Por dónde escribirle por WhatsApp: el enlace que cargó el CEQ si es de
 * WhatsApp y, si no, el que sale del celular. `otro` es el enlace que queda
 * para mostrar aparte (Instagram, una web).
 */
export function enlacesDe(c: Contacto): { whatsapp: string | null; otro: string | null } {
  if (esEnlaceWhatsApp(c.enlace)) return { whatsapp: c.enlace, otro: null };
  const celular = celularParaWhatsApp(c.telefono);
  return { whatsapp: celular && `https://wa.me/${celular}`, otro: c.enlace || null };
}

const clave = (t: string) => t.trim().toLowerCase();
const sinAcentos = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Palabras que no ayudan a encontrar a nadie ("secretaría de deportes" es "secretaría" y "deportes"). */
const DE_RELLENO = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'a']);

/** Los grupos que tienen a alguien cargado, en el orden en que se muestran. */
export const gruposConContactos = (d: DatosContactos): GrupoContacto[] =>
  (['repres', 'ceq'] as const).filter((g) => d.contactos.some((c) => c.grupo === g));

export const cuantosContactos = (n: number) => `${n} ${n === 1 ? 'contacto' : 'contactos'}`;

/**
 * Busca en los dos grupos por nombre, cargo o área, sin distinguir tildes ni
 * mayúsculas: tienen que estar todas las palabras escritas, cada una desde el
 * principio de una palabra ("ana" no encuentra a "Adriana").
 */
export function buscarContactos(d: DatosContactos, busqueda: string): Contacto[] {
  const partir = (t: string) => sinAcentos(t).split(/[^a-z0-9ñ°]+/).filter(Boolean);
  const todas = partir(busqueda);
  const conSentido = todas.filter((p) => !DE_RELLENO.has(p));
  const pedidas = conSentido.length ? conSentido : todas;
  if (!pedidas.length) return [];
  return gruposConContactos(d).flatMap((g) => contactosDe(d, g)).filter((c) => {
    const suyas = partir([c.nombre, c.cargo, areaDe(c), TITULO_GRUPO[c.grupo]].join(' '));
    return pedidas.every((p) => suyas.some((s) => s.startsWith(p)));
  });
}

/**
 * Los contactos de un grupo partidos en secciones, en el orden en que aparece
 * cada una. Los que no tienen sección van primero, sin título. "Finanzas" y
 * "finanzas " son la misma sección (se usa la escritura de la primera).
 */
export function seccionesDe(d: DatosContactos, grupo: GrupoContacto): SeccionContactos[] {
  const sin: Contacto[] = [];
  const mapa = new Map<string, SeccionContactos>();
  for (const c of contactosDe(d, grupo)) {
    if (!c.seccion) { sin.push(c); continue; }
    const k = clave(c.seccion);
    const sec = mapa.get(k);
    if (sec) sec.contactos.push(c);
    else mapa.set(k, { titulo: c.seccion, contactos: [c] });
  }
  return [...(sin.length ? [{ titulo: '', contactos: sin }] : []), ...mapa.values()];
}

/** El área con la que se muestra un contacto. */
export const areaDe = (c: Contacto): string => c.seccion || TITULO_SIN_SECCION[c.grupo];

/**
 * Las áreas de un grupo como se ven en la app, todas con título: los que no
 * tienen sección van en TITULO_SIN_SECCION, junto con los que tengan una
 * sección que ya se llame así (si no, saldrían dos filas con el mismo título).
 */
export function areasDe(d: DatosContactos, grupo: GrupoContacto): SeccionContactos[] {
  const [primera, ...resto] = seccionesDe(d, grupo);
  if (!primera) return [];
  if (primera.titulo) return [primera, ...resto];
  const titulo = TITULO_SIN_SECCION[grupo];
  const misma = resto.find((x) => clave(sinAcentos(x.titulo)) === clave(sinAcentos(titulo)));
  return [{ titulo, contactos: [...primera.contactos, ...(misma?.contactos ?? [])] }, ...resto.filter((x) => x !== misma)];
}

/** Los nombres de sección ya usados en un grupo (para elegirlos al cargar otro contacto). */
export const nombresDeSeccion = (d: DatosContactos, grupo: GrupoContacto): string[] =>
  seccionesDe(d, grupo).map((x) => x.titulo).filter(Boolean);
