import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { movimientoReducido, useReducido } from './movimiento';

/** Colores propios del icono de Pasteur. Se dibuja siempre sobre un fondo blanco (ver FondoCurie). */
const AZUL_OSCURO = '#285C96';
const AZUL_MEDIO = '#4A9AD6';
const AZUL_CLARO = '#7CCBF5';
const SIMBOLO = '#1B3A5C';

const punto = (r: number, grados: number) => {
  const a = (grados * Math.PI) / 180;
  return `${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`;
};

/** Sector de anillo entre dos radios y dos ángulos (en grados, sentido horario desde la derecha). */
const aspa = (desde: number, hasta: number, rInterno: number, rExterno: number) =>
  `M ${punto(rInterno, desde)} L ${punto(rExterno, desde)} A ${rExterno} ${rExterno} 0 0 1 ${punto(rExterno, hasta)} L ${punto(rInterno, hasta)} A ${rInterno} ${rInterno} 0 0 0 ${punto(rInterno, desde)} Z`;

/** Icono de Pasteur: un núcleo y cuatro haces de energía (Marie Curie). */
export function IconoCurie({ tamano = 26 }: { tamano?: number }) {
  return (
    <Svg width={tamano} height={tamano} viewBox="0 0 100 100">
      <Path d={aspa(-80, -10, 17, 44)} fill={AZUL_OSCURO} />
      <Path d={aspa(10, 80, 17, 44)} fill={AZUL_MEDIO} />
      <Path d={aspa(100, 170, 17, 44)} fill={AZUL_OSCURO} />
      <Path d={aspa(190, 260, 17, 44)} fill={AZUL_MEDIO} />
      <Circle cx={50} cy={50} r={11} fill={AZUL_CLARO} />
    </Svg>
  );
}

/** Símbolo clásico de radiación: tres aspas de 60° y un círculo central. */
function SimboloRadiacion({ tamano }: { tamano: number }) {
  return (
    <Svg width={tamano} height={tamano} viewBox="0 0 100 100">
      <Path d={aspa(60, 120, 14, 44)} fill={SIMBOLO} />
      <Path d={aspa(180, 240, 14, 44)} fill={SIMBOLO} />
      <Path d={aspa(300, 360, 14, 44)} fill={SIMBOLO} />
      <Circle cx={50} cy={50} r={8} fill={SIMBOLO} />
    </Svg>
  );
}

/**
 * Al aparecer, el símbolo de radiación gira y se transforma en el icono de
 * Pasteur. Con "Reducir movimiento" se muestra directamente el icono.
 */
export function IconoCurieAnimado({ tamano = 88 }: { tamano?: number }) {
  const reducido = useReducido();
  const t = useRef(new Animated.Value(movimientoReducido() ? 1 : 0)).current;
  useEffect(() => {
    if (reducido) { t.setValue(1); return; }
    t.setValue(0);
    const anim = Animated.timing(t, { toValue: 1, duration: 1500, easing: Easing.inOut(Easing.cubic), useNativeDriver: Platform.OS !== 'web' });
    anim.start();
    return () => anim.stop();
  }, [reducido, t]);

  const giroSimbolo = t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '300deg'] });
  const escalaSimbolo = t.interpolate({ inputRange: [0, 0.4, 0.75, 1], outputRange: [0.85, 1, 0.55, 0.4] });
  const opacidadSimbolo = t.interpolate({ inputRange: [0, 0.45, 0.8, 1], outputRange: [1, 1, 0, 0] });
  const giroIcono = t.interpolate({ inputRange: [0, 1], outputRange: ['-120deg', '0deg'] });
  const escalaIcono = t.interpolate({ inputRange: [0, 0.4, 0.8, 1], outputRange: [0.4, 0.5, 1.08, 1] });
  const opacidadIcono = t.interpolate({ inputRange: [0, 0.4, 0.8, 1], outputRange: [0, 0, 1, 1] });
  const capa = { position: 'absolute' as const, left: 0, top: 0, width: tamano, height: tamano };

  return (
    <View style={{ width: tamano, height: tamano }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[capa, { opacity: opacidadSimbolo, transform: [{ rotate: giroSimbolo }, { scale: escalaSimbolo }] }]}>
        <SimboloRadiacion tamano={tamano} />
      </Animated.View>
      <Animated.View style={[capa, { opacity: opacidadIcono, transform: [{ rotate: giroIcono }, { scale: escalaIcono }] }]}>
        <IconoCurie tamano={tamano} />
      </Animated.View>
    </View>
  );
}

/** Disco blanco bajo la animación: así se ve igual en tema claro y oscuro. */
export function FondoCurie({ tamano = 120 }: { tamano?: number }) {
  const interno = Math.round(tamano * 0.7);
  return (
    <View style={{ width: tamano, height: tamano, borderRadius: tamano / 2, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#D3E6F4', alignItems: 'center', justifyContent: 'center' }}>
      <IconoCurieAnimado tamano={interno} />
    </View>
  );
}
