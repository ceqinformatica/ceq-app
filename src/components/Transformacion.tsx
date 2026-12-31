import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';
import { abreDosVeces, DURACION_ENTERA, vuelveDosVeces, type Apertura } from '../lib/transformacion';

/**
 * Abrir y volver. Toda pantalla aparece entera, con un fundido corto y una subida mínima, y al volver
 * lo mismo al revés. La mueve el sistema (plugins/entrar-pantalla y `animacionDePantalla`), así que
 * acá solo se cuida que un toque repetido no abra o vuelva dos veces.
 *
 * - `abrirPantalla(ruta)` reemplaza a `router.push`, y `volverA(ruta)` a "atrás, o a esa ruta si no hay atrás".
 * - `irA(ruta)` va a una pestaña desde otra pantalla.
 * - `FrenaToques` va una sola vez, encima de las pantallas (src/app/_layout.tsx).
 */

/** Los tiempos salen de un reloj que no cambia aunque se corrija la hora del celular. */
let ultima: Apertura | null = null;
let ultimaVuelta: number | null = null;
let frenarToques: (() => void) | null = null;

/** Abre una pantalla encima de esta, o en su lugar. */
export function abrirPantalla(ruta: Href, enLugarDeEsta = false) {
  // Un segundo toque mientras se está abriendo no la abre dos veces.
  const esta = { ruta: JSON.stringify(ruta), cuando: performance.now() };
  if (abreDosVeces(ultima, esta)) return;
  ultima = esta;
  Keyboard.dismiss();
  frenarToques?.();
  if (enLugarDeEsta) router.replace(ruta); else router.push(ruta);
}

/** Cambia de lugar sin abrir una pantalla encima: a Inicio después de cambiar de carrera, a Sugerencias. */
export function irA(ruta: Href, como: 'replace' | 'navigate' = 'replace') {
  Keyboard.dismiss();
  frenarToques?.();
  router[como](ruta);
}

/** Vuelve a la pantalla de antes; si no hay ninguna, va a `ruta`. */
export function volverA(ruta: Href) {
  // Tocar dos veces la flecha no vuelve dos pantallas.
  const ahora = performance.now();
  if (vuelveDosVeces(ultimaVuelta, ahora)) return;
  ultimaVuelta = ahora;
  Keyboard.dismiss();
  if (router.canGoBack()) router.back(); else router.replace(ruta);
}

/** Mientras una pantalla aparece: el segundo toque de un doble toque no cae sobre algo de ella. */
export function FrenaToques() {
  const [frenados, setFrenados] = useState(0);
  useEffect(() => {
    const frenar = () => setFrenados((n) => n + 1);
    frenarToques = frenar;
    return () => { if (frenarToques === frenar) frenarToques = null; };
  }, []);
  useEffect(() => {
    if (!frenados) return;
    const t = setTimeout(() => setFrenados(0), DURACION_ENTERA);
    return () => clearTimeout(t);
  }, [frenados]);
  if (!frenados) return null;
  // Sin `collapsable`, Android descarta una vista vacía y los toques pasan de largo.
  return <View collapsable={false} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill} />;
}
