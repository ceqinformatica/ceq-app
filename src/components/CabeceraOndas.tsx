import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Platform, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useReducido } from './movimiento';

/**
 * Cabecera con ondas de la pantalla de acceso (como la de los reels de
 * referencia, pero en el celeste del CEQ). Tres capas de ondas se corren
 * despacio de lado a lado; el movimiento es solo un translateX con driver
 * nativo, así que casi no cuesta JS. El acceso va siempre en tema claro:
 * por eso los colores son fijos.
 */

/** Color de la franja de la barra de estado: el mismo que arranca el degradado. */
export const FONDO_CABECERA = '#D6EBF9';
/** Celeste medio para las ondas que pasan detrás del texto. */
const CELESTE_PROFUNDO = '#A9D8F3';
const CELESTE_CLARO = '#BFE3F7';
const CELESTE_INTENSO = '#299DE1';
const BLANCO = '#FFFFFF';

/** Ancho del dibujo de las ondas respecto de la pantalla: sobra para poder correrlo. */
const ANCHO_REL = 1.6;
/** Ancho del dibujo de cada onda. */
const VB_W = 1200;

const nativo = Platform.OS !== 'web';

/** `rango`: de cuánto a cuánto (fracción del recorrido) se corre; así cada capa va desfasada y el bucle siempre arranca en 0. */
export const Capa = memo(function Capa({ alto, color, opacidad, y, amp, rango, duracion }: { alto: number; color: string; opacidad: number; y: number; amp: number; rango: [number, number]; duracion: number }) {
  const reducido = useReducido();
  const { width: ancho } = useWindowDimensions();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reducido) {
      v.stopAnimation();
      return;
    }
    const a = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: duracion, easing: Easing.inOut(Easing.sin), useNativeDriver: nativo }),
        Animated.timing(v, { toValue: 0, duration: duracion, easing: Easing.inOut(Easing.sin), useNativeDriver: nativo }),
      ]),
    );
    a.start();
    return () => a.stop();
  }, [v, duracion, reducido]);
  // Onda senoidal con dos crestas por ancho de dibujo.
  const d = `M0 ${y} C ${VB_W * 0.125} ${y - amp}, ${VB_W * 0.375} ${y - amp}, ${VB_W * 0.5} ${y} S ${VB_W * 0.875} ${y + amp}, ${VB_W} ${y} L ${VB_W} 400 L 0 400 Z`;
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, { width: `${ANCHO_REL * 100}%`, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-ancho * ANCHO_REL * rango[0], -ancho * ANCHO_REL * rango[1]] }) }] }]}
      pointerEvents="none"
    >
      <Svg width="100%" height={alto} viewBox={`0 0 ${VB_W} 400`} preserveAspectRatio="none">
        <Path d={d} fill={color} fillOpacity={opacidad} />
      </Svg>
    </Animated.View>
  );
});

/**
 * `alto` = alto mínimo de la cabecera (crece si el texto es grande). Lo de adentro (logo, título) va encima.
 * La onda blanca de abajo es estática y empalma con la hoja blanca del cuerpo.
 */
let contador = 0;

export const CabeceraOndas = memo(function CabeceraOndas({ alto, children, estilo }: { alto: number; children?: ReactNode; estilo?: ViewStyle }) {
  // Id único por cabecera (si hubiera dos montadas a la vez, un id repetido las mezclaría).
  const [id] = useState(() => `cab${++contador}`);
  return (
    <View style={[{ minHeight: alto, overflow: 'hidden', backgroundColor: FONDO_CABECERA }, estilo]}>
      <Svg width="100%" height="100%" style={[StyleSheet.absoluteFill, { flexShrink: 0 }]} preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0.2" y2="1">
            <Stop offset="0" stopColor={FONDO_CABECERA} />
            <Stop offset="0.85" stopColor={FONDO_CABECERA} />
            <Stop offset="1" stopColor={CELESTE_CLARO} />
          </LinearGradient>
        </Defs>
        <Path d="M0 0H100V100H0Z" fill={`url(#${id})`} />
      </Svg>
      {/* Las ondas más profundas van detrás del texto (contraste); las claras, solo abajo. */}
      <View style={[StyleSheet.absoluteFill, { top: '38%' }]} pointerEvents="none">
        <Capa alto={alto * 0.8} color={CELESTE_PROFUNDO} opacidad={0.6} y={120} amp={60} rango={[0, 0.3]} duracion={9000} />
        <Capa alto={alto * 0.8} color={CELESTE_PROFUNDO} opacidad={0.5} y={205} amp={55} rango={[0.3, 0]} duracion={11000} />
        <Capa alto={alto * 0.8} color={CELESTE_INTENSO} opacidad={0.55} y={290} amp={45} rango={[0.15, 0.3]} duracion={7000} />
      </View>
      {/* Borde inferior blanco con curva, estático. */}
      <Svg width="100%" height={36} viewBox="0 0 100 36" preserveAspectRatio="none" style={{ position: 'absolute', bottom: -1, left: 0, right: 0 }} pointerEvents="none">
        <Path d="M0 36 V22 C 25 4, 60 4, 100 20 V36 Z" fill={BLANCO} />
      </Svg>
      {children}
    </View>
  );
});

/**
 * Franja de ondas para el borde de abajo de una cabecera que se mueve (la usa el acceso): tres capas
 * de celeste que se corren despacio y, debajo, la curva blanca que empalma con la hoja del cuerpo.
 * Colores fijos: el acceso va siempre en tema claro.
 */
export const OndasBorde = memo(function OndasBorde({ alto }: { alto: number }) {
  return (
    <View style={{ height: alto }} pointerEvents="none">
      <View style={StyleSheet.absoluteFill}>
        <Capa alto={alto} color="#BFE3F7" opacidad={0.9} y={130} amp={45} rango={[0, 0.3]} duracion={9000} />
        <Capa alto={alto} color="#8FCDF1" opacidad={0.8} y={205} amp={45} rango={[0.3, 0]} duracion={11000} />
        <Capa alto={alto} color="#299DE1" opacidad={0.6} y={285} amp={35} rango={[0.15, 0.3]} duracion={7000} />
      </View>
      <Svg width="100%" height={36} viewBox="0 0 100 36" preserveAspectRatio="none" style={{ position: 'absolute', bottom: -1, left: 0, right: 0 }}>
        <Path d="M0 36 V22 C 25 4, 60 4, 100 20 V36 Z" fill={BLANCO} />
      </Svg>
    </View>
  );
});
