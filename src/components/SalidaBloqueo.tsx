import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ANCHO_BARRA_LATERAL } from './BarraPestanas';
import { useDisposicion } from './disposicion';
import { espacio } from '../tema';
import { posicionLogo } from '../lib/posicion-logo-bloqueo';
import { useReducido } from './movimiento';
import { logoCeq } from './ui';

const nativo = Platform.OS !== 'web';
/** Mismos colores que la pantalla de bloqueo (siempre en claro). */
const FONDO_BLOQUEO = '#EFF7FD';
const FRANJA_BLOQUEO = '#CDE7F8';

/**
 * Al desbloquear (con PIN o con huella, al abrir de cero o al volver de segundo plano)
 * la pantalla de bloqueo se transforma en la app: el logo parte de donde estaba y sube
 * hacia la cabecera mientras el fondo se disuelve. Con "reducir movimiento" no se muestra.
 */
export function SalidaBloqueo({ terminar }: { terminar: () => void }) {
  const { width, height } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const reducido = useReducido();
  const { barraLateral, anchoMaximo } = useDisposicion();
  const paso = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reducido) { terminar(); return; }
    const anim = Animated.timing(paso, { toValue: 1, duration: 450, easing: Easing.bezier(0.32, 0.72, 0, 1), useNativeDriver: nativo });
    const id = requestAnimationFrame(() => anim.start(({ finished }) => { if (finished) terminar(); }));
    return () => { cancelAnimationFrame(id); anim.stop(); };
  }, [paso, reducido, terminar]);
  if (reducido) return null;
  const curva = (entrada: number[], salida: number[]) => paso.interpolate({ inputRange: entrada, outputRange: salida, extrapolate: 'clamp' });
  // Parte de la posición y el tamaño reales del logo en el bloqueo (si no se midió, del centro).
  const origen = posicionLogo() ?? { x: width / 2 - 40, y: height / 2 - 40, tamano: 80 };
  const tamano = origen.tamano;
  // Destino: donde queda el logo de la cabecera (junto a la barra lateral en tablet horizontal, dentro del ancho máximo).
  const izq = barraLateral ? ANCHO_BARRA_LATERAL : 0;
  const margen = anchoMaximo ? Math.max(0, (width - izq - anchoMaximo) / 2) : 0;
  const destinoX = izq + margen + espacio.l + 17 - (origen.x + tamano / 2);
  const destinoY = top + 32 - (origen.y + tamano / 2);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: FONDO_BLOQUEO, opacity: curva([0, 0.2, 1], [1, 1, 0]) }]} />
      <Animated.View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: top, backgroundColor: FRANJA_BLOQUEO, opacity: curva([0, 0.2, 0.6], [1, 1, 0]) }} />
      <Animated.View
        style={{
          position: 'absolute', left: origen.x, top: origen.y, width: tamano, height: tamano,
          opacity: curva([0, 0.7, 1], [1, 1, 0]),
          transform: [
            // Se mueve en curva (no en línea recta): X llega antes que Y. Toma impulso con un leve crecimiento y no rebota.
            { translateX: curva([0, 0.5, 1], [0, destinoX * 0.7, destinoX]) },
            { translateY: curva([0, 0.5, 1], [0, destinoY * 0.3, destinoY]) },
            { scale: curva([0, 0.15, 1], [1, 1.06, 34 / tamano]) },
          ],
        }}
      >
        <Image source={logoCeq} accessibilityIgnoresInvertColors style={{ width: tamano, height: tamano }} />
      </Animated.View>
    </View>
  );
}
