/**
 * Las cuentas del movimiento que copia al del acceso: lo que se toca se estira, crece y pasa a ser
 * la pantalla nueva; lo demás se recoge y lo que llega sube por partes. Todo es escala, lugar y
 * opacidad, para que corra en el hilo de la interfaz.
 */

export type Caja = { x: number; y: number; ancho: number; alto: number };

/** Lo que tarda lo tocado en crecer hasta ocupar la pantalla, y en volver a su lugar (ms). */
export const DURACION_CRECER = 230;
export const DURACION_ENCOGER = 200;
/** Cuándo se abre la pantalla de verdad: con lo tocado ya cubriendo casi todo (ms desde el toque). */
export const ESPERA_ABRIR = 80;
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

/** Movimiento y escala (desde el centro) para que algo del tamaño de la pantalla ocupe justo esa caja. */
export function enLaCaja(caja: Caja, ancho: number, alto: number) {
  return {
    x: caja.x + caja.ancho / 2 - ancho / 2,
    y: caja.y + caja.alto / 2 - alto / 2,
    escalaX: caja.ancho / ancho,
    escalaY: caja.alto / alto,
  };
}

/** false si lo tocado ya no está a la vista: ahí no se puede volver, y la pantalla solo se funde. */
export function sirveDeOrigen(caja: Caja, alto: number): boolean {
  return caja.ancho > 0 && caja.alto > 0 && caja.y + caja.alto > 0 && caja.y < alto;
}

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

/**
 * Dónde está el título en cada pantalla, que es adonde sube el nombre de lo tocado:
 * - 'barra': en el medio de la barra de arriba (casi todas).
 * - 'grande': el nombre de la materia, abajo de la barra.
 * - 'marca': el título grande de Perfil y del Panel del CEQ.
 */
export type LugarDelTitulo = 'barra' | 'grande' | 'marca';
export function lugarDelTitulo(ruta: string): LugarDelTitulo {
  const camino = ruta.split('?')[0];
  if (camino.startsWith('/materia/')) return 'grande';
  return camino === '/perfil' || camino === '/admin' ? 'marca' : 'barra';
}

/** La materia no crece desde lo tocado: aparece entera, con un fundido corto y una subida mínima (plugins/entrar-materia). */
export const apareceEntera = (ruta: string) => /^\/?materia\//.test(ruta);
/** Lo que tarda en aparecer entera (ENTRAR en plugins/entrar-materia). */
export const DURACION_ENTERA = 260;
/** Y su curva (ceq_curva_entrar en plugins/entrar-materia). */
export const CURVA_ENTERA = [0.05, 0.7, 0.1, 1] as const;
/** Una apertura: qué ruta y cuándo, en ms de un reloj que no retrocede aunque se corrija la hora del celular. */
export type Apertura = { ruta: string; cuando: number };
/** ¿Es el segundo toque de un doble toque? Solo si es la misma: entrar, volver y tocar otra enseguida la abre. */
export const abreDosVeces = (antes: Apertura | null, ahora: Apertura) => antes?.ruta === ahora.ruta && ahora.cuando - antes.cuando < 500;

/** La animación del sistema para una pantalla. La que creció desde lo tocado no lleva otra encima. */
export function animacionDePantalla(nombre: string, creciendo: boolean, reducido: boolean): 'none' | 'fade' | 'fade_from_bottom' {
  if (creciendo) return 'none';
  return apareceEntera(nombre) && !reducido ? 'fade_from_bottom' : 'fade';
}

/** La marca que lleva en la dirección una pantalla que se abrió creciendo: esa no lleva otra animación. */
export const DESDE_TOQUE = 'toque';
export const conMarca = (ruta: string) => `${ruta}${ruta.includes('?') ? '&' : '?'}desde=${DESDE_TOQUE}`;
