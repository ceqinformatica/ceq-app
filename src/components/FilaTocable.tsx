import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Platform, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { crearEstilos, fondos } from '../tema';
import { CURVA_SALIDA, PressableAnimado, useReducido, vibrar } from './movimiento';

/**
 * Lo que espera el resalte antes de aparecer. Si en ese rato el dedo empieza a desplazar la lista, no se ve nada:
 * así no parpadean las filas. Un toque más corto que esto igual se marca, porque React Native avisa que se soltó
 * recién a los 130 ms. La espera va acá y no en `unstable_pressDelay`: con esa, dos toques seguidos podían dejar
 * la pastilla puesta.
 */
const ESPERA = 80;

const nativo = Platform.OS !== 'web';

/** Lleva `v` a 0 o 1, con una espera opcional; con "Reducir movimiento" cambia de una. */
function llevar(v: Animated.Value, a: 0 | 1, quieto: boolean, espera = 0) {
  if (quieto && !espera) { v.stopAnimation(); v.setValue(a); return; }
  // Entra rápido, con el dedo; se va más despacio y parejo, para que se note cómo se suelta.
  Animated.timing(v, { toValue: a, delay: espera, duration: quieto ? 0 : a ? 130 : 280, easing: a ? CURVA_SALIDA : Easing.out(Easing.quad), useNativeDriver: nativo }).start();
}

/** La pastilla celeste. Se estira un poquito al aparecer. */
function Pastilla({ v, quieto, estilo }: { v: Animated.Value; quieto: boolean; estilo?: ViewStyle }) {
  return (
    <Animated.View
      pointerEvents="none"
      style={[est.pastilla, estilo, { opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [quieto ? 1 : 0.96, 1] }) }] }]}
    />
  );
}

/**
 * Fila de una lista que responde al dedo: aparece una pastilla celeste redondeada, un poco hacia adentro de la
 * tarjeta, y el contenido cede apenas. Al soltar, los dos vuelven suaves. El fondo de la fila no se toca, así que
 * no pinta de borde a borde ni deja huecos con las filas vecinas.
 */
export function FilaTocable({ children, onPress, marcada, estilo, estiloContenido, estiloPastilla, ...resto }: {
  children: ReactNode; onPress: () => void;
  /** Para elegir varias: true deja la pastilla puesta. undefined si la fila no se elige. */
  marcada?: boolean;
  /** De la zona que se toca (fondo, línea separadora, animación de entrada). */
  estilo?: Animated.WithAnimatedValue<StyleProp<ViewStyle>>;
  estiloContenido?: StyleProp<ViewStyle>;
  /** Para ajustar los márgenes o las esquinas de la pastilla a la tarjeta donde está. */
  estiloPastilla?: ViewStyle;
} & Pick<PressableProps, 'accessibilityRole' | 'accessibilityLabel' | 'accessibilityState'>) {
  const quieto = useReducido();
  const toque = useRef(new Animated.Value(0)).current;
  const marca = useRef(new Animated.Value(marcada ? 1 : 0)).current;
  const primera = useRef(true);
  useEffect(() => {
    if (primera.current) { primera.current = false; return; }
    llevar(marca, marcada ? 1 : 0, quieto);
  }, [marca, marcada, quieto]);
  return (
    <PressableAnimado
      {...resto}
      onPress={() => { vibrar(); onPress(); }}
      onPressIn={() => llevar(toque, 1, quieto, ESPERA)}
      onPressOut={() => llevar(toque, 0, quieto)}
      // La lista se llevó el toque para desplazarse: onPressOut llega recién a los 130 ms y la pastilla alcanzaría a verse.
      onTouchCancel={() => llevar(toque, 0, quieto)}
      style={estilo}
    >
      <Pastilla v={marca} quieto={quieto} estilo={estiloPastilla} />
      <Pastilla v={toque} quieto={quieto} estilo={estiloPastilla} />
      <Animated.View style={[est.contenido, estiloContenido, { transform: [{ scale: toque.interpolate({ inputRange: [0, 1], outputRange: [1, quieto ? 1 : 0.985] }) }] }]}>
        {children}
      </Animated.View>
    </PressableAnimado>
  );
}

const est = crearEstilos(() => ({
  // A 5 del borde de una tarjeta de 20 de radio: con 15, las curvas quedan parejas en la primera y la última fila.
  pastilla: { position: 'absolute', top: 5, bottom: 5, left: 5, right: 5, borderRadius: 15, backgroundColor: fondos.cielo },
  contenido: { flexGrow: 1, flexDirection: 'row', alignItems: 'center' },
}));
