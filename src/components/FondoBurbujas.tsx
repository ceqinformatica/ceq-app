import { memo, useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useReducido } from './movimiento';

/**
 * Fondo de la pantalla de acceso: degradado celeste y burbujas que suben
 * despacio, como la efervescencia de un tubo de ensayo. Cada burbuja es un
 * círculo con translateY y opacidad en el driver nativo (sin trabajo de JS
 * entre cuadros). Con "Reducir movimiento" quedan quietas. El acceso va
 * siempre en tema claro, por eso los colores son fijos.
 */

const nativo = Platform.OS !== 'web';

/** x (fracción del ancho), diámetro, duración (ms) y arranque (fracción del recorrido ya hecho). */
const BURBUJAS: { x: number; d: number; ms: number; ini: number }[] = [
  { x: 0.08, d: 22, ms: 15000, ini: 0.15 },
  { x: 0.22, d: 54, ms: 21000, ini: 0.7 },
  { x: 0.36, d: 14, ms: 12000, ini: 0.4 },
  { x: 0.5, d: 36, ms: 18000, ini: 0.05 },
  { x: 0.63, d: 18, ms: 13500, ini: 0.85 },
  { x: 0.75, d: 64, ms: 24000, ini: 0.45 },
  { x: 0.88, d: 28, ms: 16500, ini: 0.25 },
  { x: 0.95, d: 12, ms: 11000, ini: 0.6 },
];

const Burbuja = memo(function Burbuja({ x, d, ms, ini, alto, ancho }: { x: number; d: number; ms: number; ini: number; alto: number; ancho: number }) {
  const reducido = useReducido();
  const v = useRef(new Animated.Value(ini)).current;
  useEffect(() => {
    if (reducido) {
      v.stopAnimation();
      return;
    }
    // Primero termina el recorrido que ya traía; después repite desde abajo (el 0 se fija a mano: así
    // el bucle no vuelve al valor de arranque).
    const subir = (hasta: number, dur: number) => Animated.timing(v, { toValue: hasta, duration: dur, easing: Easing.linear, useNativeDriver: nativo });
    const a = Animated.sequence([
      subir(1, ms * (1 - ini)),
      Animated.loop(Animated.sequence([Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: nativo }), subir(1, ms)])),
    ]);
    a.start();
    return () => a.stop();
  }, [v, ms, ini, reducido]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute', left: x * ancho - d / 2, top: 0, width: d, height: d, borderRadius: d / 2,
        backgroundColor: '#FFFFFF',
        opacity: v.interpolate({ inputRange: [0, 0.1, 0.8, 1], outputRange: [0, 0.5, 0.35, 0] }),
        transform: [
          { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [alto, -d] }) },
          { translateX: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, d * 0.4, 0] }) },
        ],
      }}
    />
  );
});

let contador = 0;

export const FondoBurbujas = memo(function FondoBurbujas() {
  const { width: ancho, height: alto } = useWindowDimensions();
  const id = useRef(`fb${++contador}`).current;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%" style={[StyleSheet.absoluteFill, { flexShrink: 0 }]} preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0.35" y2="1">
            <Stop offset="0" stopColor="#E3F2FC" />
            <Stop offset="0.55" stopColor="#A8DAF5" />
            <Stop offset="1" stopColor="#5DB8EC" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill={`url(#${id})`} />
      </Svg>
      {BURBUJAS.map((b, i) => (
        <Burbuja key={i} {...b} alto={alto} ancho={ancho} />
      ))}
    </View>
  );
});
