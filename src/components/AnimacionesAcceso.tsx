import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Platform, type StyleProp, type ViewStyle } from 'react-native';
import { movimientoReducido, useReducido, vibrar } from './movimiento';

/**
 * Animaciones de la pantalla de acceso. Solo mueven opacidad y transform con
 * el driver nativo: corren en el hilo de la interfaz y no cargan el de JS, así
 * andan fluidas también en celulares de gama baja. Con "Reducir movimiento"
 * activado no se mueve nada.
 */

const nativo = Platform.OS !== 'web';

/** Entra con un resorte suave (escala + opacidad). Para el logo de la portada. */
export function Resorte({ children, retraso = 0, estilo }: { children: ReactNode; retraso?: number; estilo?: StyleProp<ViewStyle> }) {
  const r = useReducido();
  const v = useRef(new Animated.Value(movimientoReducido() ? 1 : 0)).current;
  useEffect(() => {
    if (r) {
      v.stopAnimation();
      v.setValue(1);
      return;
    }
    const a = Animated.sequence([
      Animated.delay(retraso),
      Animated.spring(v, { toValue: 1, damping: 14, stiffness: 140, mass: 0.9, useNativeDriver: nativo }),
    ]);
    a.start();
    return () => a.stop();
  }, [v, retraso, r]);
  return (
    <Animated.View style={[estilo, { opacity: v.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/** Sube y baja despacio, sin parar. Para el logo: da vida a la portada sin costo. */
export function Flota({ children, alto = 6, estilo }: { children: ReactNode; alto?: number; estilo?: StyleProp<ViewStyle> }) {
  const r = useReducido();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (r) {
      v.stopAnimation();
      v.setValue(0);
      return;
    }
    const a = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: nativo }),
        Animated.timing(v, { toValue: 0, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: nativo }),
      ]),
    );
    a.start();
    return () => a.stop();
  }, [v, r]);
  return <Animated.View style={[estilo, { transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -alto] }) }] }]}>{children}</Animated.View>;
}

/**
 * Sacudida horizontal cuando algo sale mal. Cambiar `disparo` (por ejemplo, el
 * texto del error) la repite; null o vacío no hace nada.
 */
export function Sacudir({ children, disparo, estilo }: { children: ReactNode; disparo: string | number | null; estilo?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!disparo) return;  // null, '' o 0: sin sacudida
    vibrar('toque');
    if (movimientoReducido()) return;
    v.setValue(0);
    const t = (toValue: number) => Animated.timing(v, { toValue, duration: 55, easing: Easing.linear, useNativeDriver: nativo });
    const a = Animated.sequence([t(1), t(-1), t(0.6), t(-0.6), t(0)]);
    a.start();
    return () => {
      a.stop();
      v.setValue(0);
    };
  }, [disparo, v]);
  return <Animated.View style={[estilo, { transform: [{ translateX: v.interpolate({ inputRange: [-1, 1], outputRange: [-9, 9] }) }] }]}>{children}</Animated.View>;
}
