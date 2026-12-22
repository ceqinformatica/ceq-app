import { memo, useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Platform, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useReducido } from './movimiento';

/**
 * Cabecera con ondas de la pantalla de acceso (como la de los reels de
 * referencia, pero en el celeste del CEQ). Tres capas de ondas se corren
 * despacio de lado a lado; el movimiento es solo un translateX con driver
 * nativo, así que no cuesta nada de JS. El acceso va siempre en tema claro:
 * por eso los colores son fijos.
 */

const AZUL_PROFUNDO = '#0B4F7C';
const AZUL = '#1A7BB8';
const CELESTE = '#299DE1';
const CIAN = '#7CCBF2';
const BLANCO = '#FFFFFF';

/** Ancho del dibujo de las ondas respecto de la pantalla: sobra para poder correrlo. */
const ANCHO_REL = 1.6;
/** Ancho del dibujo de cada onda. */
const VB_W = 1200;

const nativo = Platform.OS !== 'web';

function Capa({ alto, color, opacidad, y, amp, desde, duracion }: { alto: number; color: string; opacidad: number; y: number; amp: number; desde: number; duracion: number }) {
  const reducido = useReducido();
  const { width: ancho } = useWindowDimensions();
  const v = useRef(new Animated.Value(desde)).current;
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
      style={[StyleSheet.absoluteFill, { width: `${ANCHO_REL * 100}%`, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, -ancho * ANCHO_REL * 0.3] }) }] }]}
      pointerEvents="none"
    >
      <Svg width="100%" height={alto} viewBox={`0 0 ${VB_W} 400`} preserveAspectRatio="none">
        <Path d={d} fill={color} fillOpacity={opacidad} />
      </Svg>
    </Animated.View>
  );
}

/**
 * `alto` = alto de la cabecera. Lo de adentro (logo, título) va encima.
 * La onda blanca de abajo es estática y empalma con la hoja blanca del cuerpo.
 */
export const CabeceraOndas = memo(function CabeceraOndas({ alto, children, estilo }: { alto: number; children?: ReactNode; estilo?: ViewStyle }) {
  return (
    <View style={[{ height: alto, overflow: 'hidden', backgroundColor: AZUL_PROFUNDO }, estilo]}>
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id="cab" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={AZUL_PROFUNDO} />
            <Stop offset="0.55" stopColor={AZUL} />
            <Stop offset="1" stopColor={CELESTE} />
          </LinearGradient>
        </Defs>
        <Path d="M0 0H100V100H0Z" fill="url(#cab)" />
      </Svg>
      <View style={[StyleSheet.absoluteFill, { top: '32%' }]} pointerEvents="none">
        <Capa alto={alto * 0.9} color={CIAN} opacidad={0.38} y={150} amp={70} desde={0} duracion={7000} />
        <Capa alto={alto * 0.9} color={CELESTE} opacidad={0.55} y={215} amp={60} desde={1} duracion={9000} />
        <Capa alto={alto * 0.9} color={BLANCO} opacidad={0.18} y={285} amp={50} desde={0.5} duracion={11000} />
      </View>
      {/* Borde inferior blanco con curva, estático. */}
      <Svg width="100%" height={36} viewBox="0 0 100 36" preserveAspectRatio="none" style={{ position: 'absolute', bottom: -1, left: 0, right: 0 }} pointerEvents="none">
        <Path d="M0 36 V22 C 25 4, 60 4, 100 20 V36 Z" fill={BLANCO} />
      </Svg>
      {children}
    </View>
  );
});
