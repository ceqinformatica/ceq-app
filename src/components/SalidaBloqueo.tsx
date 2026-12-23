import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LogoAcceso } from './LogoAcceso';
import { useReducido } from './movimiento';

const nativo = Platform.OS !== 'web';
/** Mismo fondo claro que la pantalla de bloqueo (siempre en claro). */
const FONDO_BLOQUEO = '#EFF7FD';

/**
 * Al desbloquear (con PIN o con huella, al abrir de cero o al volver de segundo plano)
 * la pantalla de bloqueo se transforma en la app: el logo sube hacia la cabecera
 * mientras el fondo se disuelve y deja ver la app, que ya está montada debajo.
 * Con "reducir movimiento" no se muestra.
 */
export function SalidaBloqueo({ terminar }: { terminar: () => void }) {
  const { height } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const reducido = useReducido();
  const paso = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reducido) { terminar(); return; }
    const anim = Animated.timing(paso, { toValue: 1, duration: 560, easing: Easing.bezier(0.32, 0.72, 0, 1), useNativeDriver: nativo });
    const id = requestAnimationFrame(() => anim.start(({ finished }) => { if (finished) terminar(); }));
    return () => { cancelAnimationFrame(id); anim.stop(); };
  }, [paso, reducido, terminar]);
  const curva = (entrada: number[], salida: number[]) => paso.interpolate({ inputRange: entrada, outputRange: salida, extrapolate: 'clamp' });
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: FONDO_BLOQUEO, opacity: curva([0, 0.2, 1], [1, 1, 0]) }]} />
      <Animated.View
        style={{
          position: 'absolute', left: 0, right: 0, top: height / 2 - 40, alignItems: 'center',
          opacity: curva([0, 0.7, 1], [1, 1, 0]),
          transform: [
            { translateY: curva([0, 1], [0, top + 40 - height / 2]) },
            { scale: curva([0, 1], [1, 0.45]) },
          ],
        }}
      >
        <LogoAcceso tamano={80} />
      </Animated.View>
    </View>
  );
}
