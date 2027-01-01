import { requireOptionalNativeModule } from 'expo';
import type { PreferenciaTema } from './tema-al-abrir';

/** modules/tema-al-abrir (solo Android). En la web no existe. */
const Nativo = requireOptionalNativeModule<{
  anotar: (modo: PreferenciaTema) => Promise<void>;
  sacarPrimeraImagen: () => Promise<void>;
  botonesDelCelular: (oscuro: boolean) => Promise<void>;
}>('TemaAlAbrir');

/**
 * Le deja dicho a Android cómo pintar la primera imagen la próxima vez que se abra la app: la dibuja el sistema
 * antes de que corra una sola línea de la app, así que hay que avisarle de antes.
 */
export function anotarPrimeraImagen(modo: PreferenciaTema) {
  // Si fallara, como mucho la primera imagen queda con el modo de antes.
  Nativo?.anotar(modo).catch(() => {});
}

/** La app ya dibujó lo suyo: en Android 11 o menos, donde la primera imagen la pone la app, se la saca. */
export function sacarPrimeraImagen() {
  Nativo?.sacarPrimeraImagen().catch(() => {});
}

/** La barra de abajo de los celulares con tres botones, del modo que se está viendo y no del que tenga el celular. */
export function pintarBotonesDelCelular(oscuro: boolean) {
  Nativo?.botonesDelCelular(oscuro).catch(() => {});
}
