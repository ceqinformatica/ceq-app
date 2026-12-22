import { memo } from 'react';
import { Animated, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

/**
 * Cortina de ondas del acceso (la transición de los reels de referencia): tres
 * capas de celeste suben desde abajo hasta cubrir toda la pantalla (`ola` de 0 a
 * 0,5), ahí se cambia de pantalla, y las capas se van por arriba (`ola` de 0,5 a 1)
 * dejando ver la pantalla nueva. Entran primero la más intensa y salen primero las
 * más claras, así en las dos mitades se ven las tres franjas. Solo translateY con
 * driver nativo. Cada capa es un cuerpo liso (View) con una franja SVG ondulada
 * arriba y otra abajo: el SVG es chico, no de pantalla completa. Colores fijos: el
 * acceso va siempre en tema claro.
 */

/** Alto de cada franja ondulada. */
const H = 90;

/**
 * `tiempos` = [empieza a subir, termina de cubrir, empieza a irse, ya se fue] (fracción de `ola`).
 * La de más arriba en la pila (zIndex mayor) es la más clara.
 */
const CAPAS = [
  { tiempos: [0, 0.4, 0.62, 1] },
  { tiempos: [0.06, 0.45, 0.56, 0.88] },
  { tiempos: [0.12, 0.5, 0.5, 0.78] },
] as const;

/** Borde de arriba (cresta) y de abajo (la misma onda al revés). */
const ARRIBA = 'M0 62 C 90 6, 210 6, 310 44 S 500 92, 600 38 V 90 H 0 Z';
const ABAJO = 'M0 0 H 600 V 52 C 500 4, 400 90, 300 48 S 100 4, 0 52 Z';

/** Colores de las tres capas (la más intensa entra primero). Por defecto, celestes del acceso. */
export const COLORES_OLA = ['#299DE1', '#8FCDF1', '#D6EBF9'] as const;

export const OlaTransicion = memo(function OlaTransicion({ ola, activa, colores = COLORES_OLA }: { ola: Animated.Value; activa: boolean; colores?: readonly [string, string, string] }) {
  const { height: alto } = useWindowDimensions();
  const total = alto + 2 * H;
  return (
    <>
      {/* Mientras corre la cortina, lo que queda a la vista no recibe toques. */}
      {activa && <View style={[StyleSheet.absoluteFill, { zIndex: 20 }]} pointerEvents="auto" />}
      {CAPAS.map((c, i) => {
        const [sube, cubre, sale, fuera] = c.tiempos;
        const color = colores[i];
        // Con `cubre` = `sale` no hay tramo quieto: se repite el valor solo si hace falta un punto más.
        const entrada = cubre === sale ? [sube, cubre, fuera] : [sube, cubre, sale, fuera];
        const salida = cubre === sale ? [alto, -H, -total] : [alto, -H, -H, -total];
        return (
          <Animated.View
            key={i}
            pointerEvents="none"
            style={{
              position: 'absolute', top: 0, left: 0, right: 0, height: total, zIndex: 10 + i,
              transform: [{ translateY: ola.interpolate({ inputRange: entrada, outputRange: salida, extrapolate: 'clamp' }) }],
            }}
          >
            <Svg width="100%" height={H} viewBox="0 0 600 90" preserveAspectRatio="none">
              <Path d={ARRIBA} fill={color} />
            </Svg>
            <View style={{ flex: 1, backgroundColor: color }} />
            <Svg width="100%" height={H} viewBox="0 0 600 90" preserveAspectRatio="none">
              <Path d={ABAJO} fill={color} />
            </Svg>
          </Animated.View>
        );
      })}
    </>
  );
});
