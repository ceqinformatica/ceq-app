/**
 * Las cuentas del movimiento. Las pestañas y lo que cambia adentro de una pantalla copian al acceso:
 * lo que se va se recoge y lo que llega sube por partes, todo con escala, lugar y opacidad para que
 * corra en el hilo de la interfaz. Las pantallas que se abren aparecen enteras, y las mueve el sistema.
 */

/** Lo que tardan en subir las partes de lo que llega, y en recogerse las de lo que se va (ms). */
export const DURACION_LLEGAR = 220;
export const DURACION_RECOGER = 100;
/** Lo que tarda en abrirse o cerrarse un apartado dentro de la pantalla (ms). */
export const DURACION_DESPLEGAR = 190;
/** Cambio de pestaña: cuándo empieza a llegar la nueva, y lo que tarda la lente de la barra (ms). */
export const ESPERA_LLEGAR = 60;
export const DURACION_PESTANA = 300;
/** La curva de la entrada del acceso: arranca suave y frena largo. */
export const CURVA_ACCESO = [0.32, 0, 0.15, 1] as const;

/**
 * El turno de cada tarjeta según a qué altura está: 1 la de arriba, más de 2 las de abajo, que así
 * se van primero y llegan últimas. Solo cambia cuándo se ven y unos píxeles de recorrido: si
 * bajaran mucho más que lo de al lado, se encimarían.
 */
export const TURNO_ULTIMO = 2.3;
export const turnoDeParte = (y: number) => Math.min(TURNO_ULTIMO, 1 + Math.max(0, y) / 480);

const entre01 = (n: number) => Math.min(1, Math.max(0, n)) + 0;

/**
 * Con el dedo a mitad de camino entre dos pestañas: cuánto está recogida cada una (0 puesta,
 * 1 recogida) y cuánto se ve. La de adelante es siempre la de más a la derecha, así que es la
 * única que se vuelve transparente: la de atrás queda entera y nunca se ve el fondo.
 */
export function alArrastrar(i: number, actual: number, posicion: number): { fuera: number; vista: number } {
  const camino = Math.abs(posicion - actual);
  const vecina = posicion > actual ? actual + 1 : actual - 1;
  const cruce = entre01((camino - 0.42) / 0.16);
  if (i === actual) return { fuera: entre01(camino / 0.45), vista: vecina < actual ? 1 - cruce : 1 };
  if (i === vecina && camino > 0) return { fuera: entre01((1 - camino) / 0.45), vista: vecina > actual ? cruce : 1 };
  return { fuera: 1, vista: 0 };
}

/** Los puntos en los que la lente de la barra se estira: a mitad de camino entre pestañas, o una sola vez en un salto largo. */
export function estirarLente(cantidad: number, desde: number, hasta: number): { inputRange: number[]; outputRange: number[] } {
  if (Math.abs(hasta - desde) > 1) {
    const a = Math.min(desde, hasta);
    const b = Math.max(desde, hasta);
    return { inputRange: [a, (a + b) / 2, b], outputRange: [0, 1, 0] };
  }
  const pasos = Array.from({ length: Math.max(2, cantidad * 2 - 1) }, (_, i) => i / 2);
  return { inputRange: pasos, outputRange: pasos.map((v) => (Number.isInteger(v) ? 0 : 1)) };
}

/** Las que no se abren tocando algo: el acceso, el alta, la cuenta suspendida, el enlace del correo y las pestañas. */
const SIN_ENTRADA = ['(tabs)', 'login', 'onboarding', 'vetada', 'auth/callback', 'auth/pin'];
/** Toda pantalla que se abre aparece entera, con un fundido corto y una subida mínima (plugins/entrar-pantalla). `nombre` es el de su archivo en src/app. */
export const apareceEntera = (nombre: string) => !SIN_ENTRADA.includes(nombre);
/** Lo que tarda en aparecer entera (ENTRAR en plugins/entrar-pantalla). */
export const DURACION_ENTERA = 260;
/** Y su curva (ceq_curva_entrar en plugins/entrar-pantalla). */
export const CURVA_ENTERA = [0.05, 0.7, 0.1, 1] as const;
/** Una apertura: qué ruta y cuándo, en ms de un reloj que no retrocede aunque se corrija la hora del celular. */
export type Apertura = { ruta: string; cuando: number };
/** ¿Es el segundo toque de un doble toque? Solo si es la misma: entrar, volver y tocar otra enseguida la abre. */
export const abreDosVeces = (antes: Apertura | null, ahora: Apertura) => antes?.ruta === ahora.ruta && ahora.cuando - antes.cuando < 500;
/** Lo mismo con la flecha de volver. */
export const vuelveDosVeces = (antes: number | null, ahora: number) => antes != null && ahora - antes < 300;

/** La animación del sistema para una pantalla. Con "Reducir movimiento", solo se funde. */
export const animacionDePantalla = (nombre: string, reducido: boolean): 'fade' | 'fade_from_bottom' => (apareceEntera(nombre) && !reducido ? 'fade_from_bottom' : 'fade');
