import { createStandardRouterNavigator, TabRouter, unstable_useReconcileTabHistory, type NavigatorContentProps } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, Platform, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets, type EdgeInsets } from 'react-native-safe-area-context';
import { esDeslizamientoHorizontal, pestanaAlSoltar, pestanaVecina, zonaHorizontal } from '../lib/deslizar-pestanas';
import { DURACION_PANTALLA, lugarDePestana, posicionAlArrastrar } from '../lib/transiciones';
import { fondos } from '../tema';
import { CURVA_LATERAL, useReducido } from './movimiento';

const nativo = Platform.OS !== 'web';

type Opciones = { title?: string };
type Eventos = {
  tabPress: { data: undefined; canPreventDefault: true };
  tabLongPress: { data: undefined; canPreventDefault: false };
};
type Propias = { barra: (p: PropsBarra) => ReactNode; estilo?: StyleProp<ViewStyle> };
type DelRouter = { precargar: (nombre: string) => void; irA: (nombre: string, params?: object) => void };
type Args = NavigatorContentProps<Opciones, Eventos, Propias, DelRouter>;

/** Lo que recibe la barra de pestañas. `position` va de 0 a la última, con todos los valores intermedios. */
export type PropsBarra = Pick<Args, 'state' | 'descriptors' | 'emitter'> & {
  jumpTo: (clave: string) => void; position: Animated.Value; insets: EdgeInsets;
};

/** De qué pestaña a cuál se está yendo. `velocidad` (pestañas por segundo) solo si se soltó el dedo. */
type Viaje = { desde: number; hasta: number; velocidad?: number; quieto?: boolean };

/**
 * Las cinco pestañas, una al lado de la otra. La página se mueve hacia el lado en que está la
 * pestaña, sigue al dedo mientras se arrastra y, en un salto largo, pasa directo sin mostrar las
 * del medio. El movimiento arranca al tocar y corre en el hilo de la interfaz: no espera a que la
 * pestaña termine de actualizar sus datos.
 *
 * El deslizador anterior (react-native-pager-view) no dejaba elegir ni la duración ni la curva,
 * mostraba las pestañas del medio al pasar y recién se movía al soltar el dedo.
 */
function Contenido({ state, descriptors, emitter, precargar, irA, barra, estilo }: Args) {
  unstable_useReconcileTabHistory();
  const insets = useSafeAreaInsets();
  const reducido = useReducido();
  const ventana = useWindowDimensions();
  const [medido, medir] = useState(0);
  const ancho = medido || ventana.width;
  const rutas = state.routes;

  // Las que todavía no se abrieron se arman después de la primera, así pasar a ellas es inmediato.
  const armada = (clave: string) => (descriptors[clave] as unknown as { route?: { key?: string } } | undefined)?.route?.key !== undefined;
  const faltan = rutas.filter((r) => !armada(r.key)).map((r) => r.name).join('|');
  useEffect(() => {
    if (faltan) faltan.split('|').forEach(precargar);
  }, [faltan, precargar]);

  const posicion = useRef(new Animated.Value(state.index)).current;
  // Con el driver nativo, el valor de este lado se atrasa: escucharlo lo mantiene al día para tomarlo con el dedo.
  const valor = useRef(state.index);
  useEffect(() => {
    const id = posicion.addListener(({ value }) => { valor.current = value; });
    return () => posicion.removeListener(id);
  }, [posicion]);

  const [viaje, setViaje] = useState<Viaje>({ desde: state.index, hasta: state.index, quieto: true });
  // Mientras se mueven, las páginas a la vista se dibujan una vez y se trasladan como una imagen (como hacen las pantallas).
  const [capa, setCapa] = useState(false);
  const destino = useRef(state.index);
  const saltando = useRef(false);
  const irDespues = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const mover = useCallback((hasta: number, velocidad?: number) => {
    const desde = destino.current;
    // Si se corta un salto largo por la mitad, se lo da por llegado: a mitad de camino no hay una página entera.
    if (saltando.current) { posicion.setValue(desde); saltando.current = false; }
    destino.current = hasta;
    setCapa(true);
    setViaje({ desde, hasta, velocidad });
  }, [posicion]);

  useLayoutEffect(() => {
    if (viaje.quieto) return;
    if (reducido) { posicion.setValue(viaje.hasta); setCapa(false); return; }
    saltando.current = Math.abs(viaje.hasta - viaje.desde) > 1;
    const anim = viaje.velocidad === undefined
      ? Animated.timing(posicion, { toValue: viaje.hasta, duration: DURACION_PANTALLA, easing: CURVA_LATERAL, useNativeDriver: nativo })
      : Animated.spring(posicion, { toValue: viaje.hasta, velocity: viaje.velocidad, stiffness: 260, damping: 32, mass: 1, overshootClamping: true, useNativeDriver: nativo });
    anim.start(({ finished }) => { if (finished) { saltando.current = false; setCapa(false); } });
    // Sin limpieza: el movimiento siguiente reemplaza a este desde donde está.
  }, [viaje, posicion, reducido]);

  // Cambios que no salieron de acá: Curie, un aviso, el recorrido de bienvenida o el botón Atrás.
  useLayoutEffect(() => {
    if (state.index !== destino.current) { clearTimeout(irDespues.current); mover(state.index); }
  }, [state.index, mover]);
  useEffect(() => () => clearTimeout(irDespues.current), []);

  const cambiar = (i: number, velocidad?: number) => {
    mover(i, velocidad);
    const ruta = rutas[i];
    clearTimeout(irDespues.current);
    // Primero arranca el movimiento y en el turno siguiente se cambia de pestaña, que es lo que cuesta.
    irDespues.current = setTimeout(() => irA(ruta.name, ruta.params), 0);
  };

  const vivo = useRef({ ancho, total: rutas.length, reducido, cambiar, mover });
  vivo.current = { ancho, total: rutas.length, reducido, cambiar, mover };
  const dedo = useRef({ base: 0, inicio: 0 });
  const gesto = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => !zonaHorizontal.activa && esDeslizamientoHorizontal(g.dx, g.dy),
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (_e, g) => {
      if (vivo.current.reducido) return;
      const lejos = saltando.current;
      saltando.current = false;
      const base = lejos ? destino.current : valor.current;
      dedo.current = { base, inicio: g.dx };
      posicion.setValue(base);
      setCapa(true);
      setViaje({ desde: destino.current, hasta: destino.current, quieto: true });
    },
    onPanResponderMove: (_e, g) => {
      const v = vivo.current;
      if (!v.reducido) posicion.setValue(posicionAlArrastrar(dedo.current.base, destino.current, g.dx - dedo.current.inicio, v.ancho, v.total));
    },
    onPanResponderRelease: (_e, g) => {
      const v = vivo.current;
      const hasta = pestanaVecina(destino.current, pestanaAlSoltar(g.dx, g.dy, g.vx), v.total);
      const velocidad = (-g.vx * 1000) / v.ancho;
      if (hasta !== destino.current) v.cambiar(hasta, velocidad);
      else v.mover(hasta, 0);
    },
    onPanResponderTerminate: () => vivo.current.mover(destino.current, 0),
  }), [posicion]);

  // El contenido no depende del movimiento: empezar un viaje no vuelve a dibujar las pestañas.
  const escenas = useMemo(
    () => rutas.map((r) => ({ nombre: r.name, contenido: armada(r.key) ? descriptors[r.key].render() : null })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rutas, descriptors],
  );
  const { desde, hasta } = viaje;
  const lugares = useMemo(
    () => rutas.map((_r, i) => ({ transform: [{ translateX: posicion.interpolate(lugarDePestana(i, desde, hasta, ancho)) }] })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [posicion, rutas.length, desde, hasta, ancho],
  );

  return (
    <View style={[{ flex: 1 }, estilo]}>
      <View style={est.paginas} onLayout={(e) => medir(e.nativeEvent.layout.width)} {...gesto.panHandlers}>
        {escenas.map(({ nombre, contenido }, i) => {
          const elegida = i === state.index;
          return (
            <Animated.View
              key={nombre}
              // Las que no se ven no existen para el lector de pantalla ni para el dedo.
              aria-hidden={!elegida}
              accessibilityElementsHidden={!elegida}
              importantForAccessibility={elegida ? 'auto' : 'no-hide-descendants'}
              pointerEvents={elegida ? 'auto' : 'none'}
              renderToHardwareTextureAndroid={capa && (i === desde || i === hasta || (desde === hasta && Math.abs(i - hasta) === 1))}
              style={[StyleSheet.absoluteFill, { backgroundColor: fondos.fondo }, lugares[i]]}
            >
              {contenido}
            </Animated.View>
          );
        })}
      </View>
      {barra({
        state, descriptors, emitter, insets, position: posicion,
        jumpTo: (clave) => {
          const i = rutas.findIndex((r) => r.key === clave);
          if (i >= 0 && i !== destino.current) cambiar(i);
        },
      })}
    </View>
  );
}

const est = StyleSheet.create({ paginas: { flex: 1, overflow: 'hidden' } });

export const Pestanas = createStandardRouterNavigator(Contenido, TabRouter, {
  createProps: ({ dispatch, dispatchSync }): DelRouter => ({
    precargar: (name) => dispatch({ type: 'PRELOAD', payload: { name } }),
    irA: (name, params) => dispatchSync({ type: 'NAVIGATE', payload: { name, params } }),
  }),
  // El navegador solo conoce las pestañas que ya se abrieron: las que faltan se agregan vacías, en su lugar.
  processDescriptors: (descriptores, estado, describir) => {
    const faltan = estado.routeNames.filter((n) => !estado.routes.some((r) => r.name === n));
    if (!faltan.length) return descriptores;
    return { ...descriptores, ...Object.fromEntries(faltan.map((n) => [n, describir({ key: undefined, name: n } as never)])) };
  },
  processState: (estado) => {
    if (estado.routeNames.every((n) => estado.routes.some((r) => r.name === n))) return estado;
    const actual = estado.routes[estado.index]?.key;
    const routes = estado.routeNames.map((n) => estado.routes.find((r) => r.name === n) ?? { key: n, name: n });
    return { ...estado, routes, index: Math.max(0, routes.findIndex((r) => r.key === actual)) } as typeof estado;
  },
});
