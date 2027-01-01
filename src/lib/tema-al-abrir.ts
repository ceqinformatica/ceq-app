/**
 * Con qué modo se ve cada cosa: la app entera, lo primero que se ve al abrir y el acceso. Sin React Native, para
 * node --test.
 */

/** Lo que elige la persona en Perfil: un modo fijo, o el que tenga el celular. */
export type PreferenciaTema = 'sistema' | 'claro' | 'oscuro';
export type Esquema = 'claro' | 'oscuro';

export const CLAVE_TEMA = 'ceq.tema';
/** Con qué modo va la pantalla de carga la próxima vez. No es la preferencia: sin sesión se abre en el acceso, que es claro. */
export const CLAVE_AL_ABRIR = 'ceq.tema.al-abrir';

export function esPreferencia(v: unknown): v is PreferenciaTema {
  return v === 'sistema' || v === 'claro' || v === 'oscuro';
}

/** Recién instalada, la app va en claro aunque el celular esté en oscuro. La web sigue a la computadora, como siempre. */
export const preferenciaGuardada = (v: unknown, enLaWeb: boolean): PreferenciaTema => (esPreferencia(v) ? v : enLaWeb ? 'sistema' : 'claro');

/** Qué queda anotado para la próxima vez que se abra. */
export const alAbrir = (haySesion: boolean, preferencia: PreferenciaTema): PreferenciaTema => (haySesion ? preferencia : 'claro');

/**
 * ¿Va en claro sin mirar lo elegido? El acceso, siempre. Mientras se carga todavía no se sabe si hay sesión: manda lo
 * anotado la última vez, que es lo mismo que miró Android para su primera imagen.
 */
export const vaSiempreEnClaro = ({ cargando, haySesion, anotado }: { cargando: boolean; haySesion: boolean; anotado: PreferenciaTema }): boolean =>
  (cargando ? anotado === 'claro' : !haySesion);

export const esquemaDe = (preferencia: PreferenciaTema, celularOscuro: boolean, siempreClaro: boolean): Esquema => {
  if (siempreClaro) return 'claro';
  if (preferencia === 'sistema') return celularOscuro ? 'oscuro' : 'claro';
  return preferencia;
};
