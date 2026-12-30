import * as Haptics from 'expo-haptics';
import { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, Text, View, type StyleProp, type TextStyle, type ViewProps, type ViewStyle } from 'react-native';
import { CURVA_PANTALLA, DURACION_FUNDIDO, DURACION_PANTALLA } from '../lib/transiciones';

/**
 * Movimiento de la app. Un solo lenguaje, corto y con el driver nativo:
 * - Las pantallas y las pestañas se mueven de costado, ida y vuelta por el mismo camino.
 * - Las hojas y ventanas suben y bajan.
 * - Lo que ya viene con su pantalla (o con su hoja) no se anima aparte: solo se funde lo que
 *   aparece después, cuando la pantalla ya está quieta.
 * Todo respeta "Reducir movimiento" del teléfono: si está activado, las cosas aparecen directamente.
 */

/** Curva de salida fuerte para lo que entra o responde al toque. */
export const CURVA_SALIDA = Easing.bezier(0.23, 1, 0.32, 1);
/** Curva de las hojas de iOS (abrir y cerrar). */
export const CURVA_HOJA = Easing.bezier(0.32, 0.72, 0, 1);
/** Curva de las pantallas y las pestañas (la misma que usa la animación nativa entre pantallas). */
export const CURVA_LATERAL = Easing.bezier(...CURVA_PANTALLA);

let reducido = false;
const avisar = new Set<() => void>();
const fijarReducido = (r: boolean) => {
  if (r === reducido) return;
  reducido = r;
  avisar.forEach((f) => f());
};
AccessibilityInfo.isReduceMotionEnabled?.().then(fijarReducido).catch(() => {});
AccessibilityInfo.addEventListener?.('reduceMotionChanged', fijarReducido);
const escucharReducido = (f: () => void) => {
  avisar.add(f);
  return () => { avisar.delete(f); };
};

/** true si el teléfono pide reducir el movimiento (último valor conocido). */
export const movimientoReducido = () => reducido;

/**
 * Lo mismo como estado de React: la primera lectura del sistema es
 * asíncrona, así que una pantalla que ya empezó a animar se detiene y
 * queda en su lugar en cuanto se sabe que hay que reducir el movimiento.
 * Se lee una sola vez para toda la app: antes lo pedía cada fila de cada lista.
 */
export const useReducido = () => useSyncExternalStore(escucharReducido, movimientoReducido, movimientoReducido);

/** Si lo de alrededor ya llegó. Mientras una pantalla o una hoja está entrando, lo de adentro viaja con ella. */
const Llegada = createContext<{ lista: boolean }>({ lista: true });

/**
 * Envuelve algo que entra con su propio movimiento (una pantalla, una hoja, una tarjeta): lo que
 * se dibuja adentro en ese rato no se anima de nuevo. Pasado ese rato, lo que aparezca se funde.
 */
export function Entrando({ children, durante = DURACION_PANTALLA + 100 }: { children: ReactNode; durante?: number }) {
  const llegada = useMemo(() => ({ lista: false }), []);
  useEffect(() => {
    const t = setTimeout(() => { llegada.lista = true; }, durante);
    return () => clearTimeout(t);
  }, [llegada, durante]);
  return <Llegada.Provider value={llegada}>{children}</Llegada.Provider>;
}

/** true si lo que se está montando viene con algo que ya se mueve. Se decide una vez, al montarse. */
function useVieneConLaPantalla() {
  const llegada = useContext(Llegada);
  const [viene] = useState(() => !llegada.lista);
  return viene;
}

/** Vibración corta al tocar algo importante (no hace nada en la web). */
export function vibrar(tipo: 'toque' | 'exito' = 'toque') {
  if (Platform.OS === 'web') return;
  const p = tipo === 'exito' ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success) : Haptics.selectionAsync();
  p.catch(() => {});
}

/** Estilo animado de entrada (opacidad y desplazamiento), para combinar con otros. */
export function useAparecer(retraso = 0, distancia = 8) {
  const r = useReducido();
  const viene = useVieneConLaPantalla();
  const v = useRef(new Animated.Value(reducido || viene ? 1 : 0)).current;
  useEffect(() => {
    if (r || viene) {
      v.stopAnimation();
      v.setValue(1);
      return;
    }
    const a = Animated.timing(v, { toValue: 1, duration: DURACION_FUNDIDO, delay: retraso, easing: CURVA_SALIDA, useNativeDriver: Platform.OS !== 'web' });
    a.start();
    return () => a.stop();
  }, [v, retraso, r, viene]);
  return { opacity: v, translateY: v.interpolate({ inputRange: [0, 1], outputRange: [distancia, 0] }) };
}

type PropsAparecer = { children: ReactNode; retraso?: number; estilo?: StyleProp<ViewStyle>; distancia?: number; onLayout?: ViewProps['onLayout'] };

/** Aparece subiendo un poco y ganando opacidad, salvo que venga con su pantalla. `retraso` en ms para escalonar. */
export function Aparecer({ animar = true, ...props }: PropsAparecer & {
  /** false: se muestra de una (para elementos que se vuelven a montar a propósito, como el campo que toma el foco). */
  animar?: boolean;
}) {
  const viene = useVieneConLaPantalla();
  // Sin animación es una vista común: en una lista larga, montar cada fila cuesta bastante menos.
  if (!animar || viene) return <View onLayout={props.onLayout} style={props.estilo}>{props.children}</View>;
  return <ApareceSolo {...props} />;
}

function ApareceSolo({ children, retraso = 0, estilo, distancia, onLayout }: PropsAparecer) {
  const { opacity, translateY } = useAparecer(retraso, distancia);
  return (
    <Animated.View onLayout={onLayout} style={[estilo, { opacity, transform: [{ translateY }] }]}>
      <Entrando durante={retraso + DURACION_FUNDIDO}>{children}</Entrando>
    </Animated.View>
  );
}

/** Pressable que acepta estilos animados (rebote al tocar). */
export const PressableAnimado = Animated.createAnimatedComponent(Pressable);

/** Escala para el rebote al tocar: usar `escala` en un Animated.View y los dos manejadores en el Pressable. */
export function usePresion(hasta = 0.96) {
  const escala = useRef(new Animated.Value(1)).current;
  const nativo = Platform.OS !== 'web';
  return {
    escala,
    onPressIn: () => {
      if (reducido) return;
      // Respuesta inmediata al apoyar el dedo (curva de salida fuerte, 120 ms).
      Animated.timing(escala, { toValue: hasta, duration: 120, easing: CURVA_SALIDA, useNativeDriver: nativo }).start();
    },
    onPressOut: () => {
      if (reducido) return;
      // Vuelve con un resorte casi sin rebote, como los botones de iOS.
      Animated.spring(escala, { toValue: 1, stiffness: 420, damping: 30, mass: 1, useNativeDriver: nativo }).start();
    },
  };
}

/** Valor de 0 al número pedido, para animar rellenos (anillo, barras). */
export function useLlenado(destino: number, duracion = 900, retraso = 120) {
  const r = useReducido();
  // Si viene con la pantalla ya está lleno: contar desde cero mientras la pantalla entra la trababa y se veía doble.
  const viene = useVieneConLaPantalla();
  const primero = useRef(viene);
  const v = useRef(new Animated.Value(reducido || viene ? destino : 0)).current;
  useEffect(() => {
    if (r || primero.current) {
      primero.current = false;
      v.stopAnimation();
      v.setValue(destino);
      return;
    }
    const a = Animated.timing(v, { toValue: destino, duration: duracion, delay: retraso, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    a.start();
    return () => a.stop();
  }, [v, destino, duracion, retraso, r]);
  return v;
}

/** Número que cuenta desde 0 hasta `valor` (coma decimal, como en la app). */
export function NumeroAnimado({ valor, decimales = 0, estilo, sufijo = '', children }: {
  valor: number; decimales?: number; estilo?: StyleProp<TextStyle>;
  /** Lo que se lee después del número (ej. "%"), para el lector de pantalla. */
  sufijo?: string; children?: ReactNode;
}) {
  const viene = useVieneConLaPantalla();
  const v = useLlenado(valor, 900);
  const [mostrado, setMostrado] = useState(reducido || viene ? valor : 0);
  useEffect(() => {
    const id = v.addListener(({ value }) => setMostrado(value));
    return () => v.removeListener(id);
  }, [v]);
  const formato = (x: number) => (decimales ? x.toFixed(decimales).replace('.', ',') : String(Math.round(x)));
  const n = Math.abs(mostrado - valor) < 1e-6 ? valor : mostrado;
  return (
    <Text style={estilo} accessibilityLabel={`${formato(valor)}${sufijo}`}>
      {formato(n)}
      {children}
    </Text>
  );
}

/**
 * Para ventanas flotantes (Modal con animationType="none"): el velo se
 * funde y la ventana entra por su cuenta, en vez de deslizar todo junto.
 * `montado` sigue en true mientras corre la salida, para que se vea cerrar.
 * `progreso` va de 0 (cerrada) a 1 (abierta).
 */
export function useEntradaFlotante(visible: boolean) {
  const r = useReducido();
  const progreso = useRef(new Animated.Value(0)).current;
  const [montado, setMontado] = useState(visible);
  useEffect(() => {
    const nativo = Platform.OS !== 'web';
    if (visible) {
      setMontado(true);
      if (r) { progreso.setValue(1); return; }
      // Resorte críticamente amortiguado (sin pasarse), con la respuesta de las hojas de iOS.
      const a = Animated.spring(progreso, { toValue: 1, stiffness: 320, damping: 36, mass: 1, overshootClamping: true, useNativeDriver: nativo });
      a.start();
      return () => a.stop();
    }
    if (r) { progreso.setValue(0); setMontado(false); return; }
    let vivo = true;
    const a = Animated.timing(progreso, { toValue: 0, duration: 240, easing: CURVA_HOJA, useNativeDriver: nativo });
    a.start(({ finished }) => { if (finished && vivo) setMontado(false); });
    return () => { vivo = false; a.stop(); };
  }, [visible, r, progreso]);
  return { montado, progreso };
}

/**
 * Transición al abrir o cerrar pantallas: en Android la pantalla entra de costado y la de atrás
 * acompaña (con la duración y la curva de plugins/transiciones.js); al volver, lo mismo al revés.
 * En iOS queda la del sistema, que es ese mismo movimiento. Con "Reducir movimiento", solo un fundido corto.
 */
export function animacionDePantallas(reducido: boolean): 'fade' | 'ios_from_right' | 'default' {
  if (reducido) return 'fade';
  return Platform.OS === 'android' ? 'ios_from_right' : 'default';
}
