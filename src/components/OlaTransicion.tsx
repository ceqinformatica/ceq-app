import { memo } from 'react';
import { Animated, StyleSheet, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';

/**
 * Cortina de ondas del acceso (la transición de los reels de referencia): tres
 * capas de celeste suben desde abajo hasta cubrir toda la pantalla (`ola` de 0 a
 * 0,5), ahí se cambia de pantalla, y las mismas ondas siguen subiendo y se van por
 * arriba (`ola` de 0,5 a 1) dejando ver la pantalla nueva. Solo translateY con
 * driver nativo. Colores fijos: el acceso va siempre en tema claro.
 */

const CAPAS = [
  { color: '#299DE1', entrada: [0, 0.45, 0.9] },
  { color: '#8FCDF1', entrada: [0.06, 0.5, 0.95] },
  { color: '#D6EBF9', entrada: [0.12, 0.55, 1] },
] as const;

/** Onda en la punta de cada capa: borde superior ondulado y cuerpo liso. */
const D = 'M0 40 C 90 0, 210 0, 300 30 S 480 60, 600 30 V 2000 H 0 Z';

export const OlaTransicion = memo(function OlaTransicion({ ola, activa }: { ola: Animated.Value; activa: boolean }) {
  const { height: alto } = useWindowDimensions();
  // La capa mide el alto de la pantalla más la onda (y un margen) para no dejar huecos al subir.
  const lado = alto + 80;
  return (
    <>
      {CAPAS.map((c, i) => (
        <Animated.View
          key={i}
          pointerEvents={activa && i === 0 ? 'auto' : 'none'}
          style={[
            StyleSheet.absoluteFill,
            { zIndex: 10 + i, height: lado, bottom: undefined, top: 0 },
            { transform: [{ translateY: ola.interpolate({ inputRange: [...c.entrada], outputRange: [lado + 20, 0, -lado - 20], extrapolate: 'clamp' }) }] },
          ]}
        >
          <Svg width="100%" height={lado} viewBox="0 0 600 2000" preserveAspectRatio="none">
            <Path d={D} fill={c.color} />
          </Svg>
        </Animated.View>
      ))}
    </>
  );
});
