import { createStandardRouterNavigator, TabRouter, unstable_useReconcileTabHistory, type NavigatorContentProps } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, PanResponder, Platform, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets, type EdgeInsets } from 'react-native-safe-area-context';
import { esDeslizamientoHorizontal, pestanaAlSoltar, pestanaVecina, zonaHorizontal } from '../lib/deslizar-pestanas';
import { alArrastrar, DURACION_LLEGAR, DURACION_PESTANA, DURACION_RECOGER, ESPERA_LLEGAR } from '../lib/transformacion';
import { posicionAlArrastrar } from '../lib/transiciones';
import { fondos } from '../tema';
import { CURVA_CRECER, Fuera, movimientoReducido, useReducido } from './movimiento';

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
  viaje: { desde: number; hasta: number };
};

/**
 * Las cinco pestañas, una encima de la otra. Al cambiar, la que se va se recoge (el título se estira
 * y se angosta, las tarjetas bajan) y la que llega sube por partes, como al pasar de un formulario a
 * otro en el acceso. Con el dedo, ese mismo movimiento lo sigue. Arranca al tocar y corre en el hilo
 * de la interfaz: no espera a que la pestaña termine de actualizar sus datos.
 *
 * Cada página tiene dos valores fijos: `fuera` (0 puesta, 1 recogida) y `vista` (su opacidad). Se
 * mueven solos, sin volver a dibujar las páginas.
 */
function Contenido({ state, descriptors, emitter, precargar, irA, barra, estilo }: Args) {
  unstable_useReconcileTabHistory();
  const insets = useSafeAreaInsets();
  const reducido = useReducido();
  const ventana = useWindowDimensions();
  const rutas = state.routes;

  // Las que todavía no se abrieron se arman después de la primera, así pasar a ellas es inmediato.
  const armada = (clave: string) => (descriptors[clave] as unknown as { route?: { key?: string } } | undefined)?.route?.key !== undefined;
  const faltan = rutas.filter((r) => !armada(r.key)).map((r) => r.name).join('|');
  useEffect(() => {
    if (faltan) faltan.split('|').forEach(precargar);
  }, [faltan, precargar]);

  const posicion = useRef(new Animated.Value(state.index)).current;
  const paginas = useRef(rutas.map((_r, i) => ({
    fuera: new Animated.Value(i === state.index ? 0 : 1),
    vista: new Animated.Value(i === state.index ? 1 : 0),
  }))).current;
  // De cuál a cuál, para que la lente de la barra se estire una sola vez en un salto largo.
  const [viaje, setViaje] = useState({ desde: state.index, hasta: state.index });
  const destino = useRef(state.index);
  const turno = useRef(0);
  const irDespues = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  /** `velocidad` (pestañas por segundo) solo si se soltó el dedo: ahí lo nuevo ya está llegando y no se espera. */
  const mover = useCallback((hasta: number, velocidad?: number) => {
    const desde = destino.current;
    const mio = ++turno.current;
    destino.current = hasta;
    setViaje((v) => (v.desde === desde && v.hasta === hasta ? v : { desde, hasta }));
    const quedar = () => paginas.forEach((p, i) => { p.fuera.setValue(i === hasta ? 0 : 1); p.vista.setValue(i === hasta ? 1 : 0); });
    if (movimientoReducido()) { posicion.setValue(hasta); quedar(); return; }
    const ir = (v: Animated.Value, toValue: number, duration: number, delay = 0, easing = Easing.out(Easing.cubic)) =>
      Animated.timing(v, { toValue, duration, delay, easing, useNativeDriver: nativo });
    const conDedo = velocidad !== undefined;
    const espera = conDedo || desde === hasta ? 0 : ESPERA_LLEGAR;
    (conDedo
      ? Animated.spring(posicion, { toValue: hasta, velocity: velocidad, stiffness: 260, damping: 32, mass: 1, overshootClamping: true, useNativeDriver: nativo })
      : ir(posicion, hasta, DURACION_PESTANA, 0, CURVA_CRECER)).start();
    paginas.forEach((p, i) => {
      if (i === hasta) return;
      ir(p.fuera, 1, DURACION_RECOGER, 0, Easing.in(Easing.quad)).start();
      // La que queda atrás de la nueva sigue entera hasta que la nueva la tape; la de adelante se funde.
      if (i > hasta) ir(p.vista, 0, 70, espera, Easing.linear).start();
    });
    // La nueva, si va atrás, ya está entera: la descubre la de adelante al fundirse.
    if (desde > hasta) paginas[hasta].vista.setValue(1);
    else ir(paginas[hasta].vista, 1, 70, espera, Easing.linear).start();
    ir(paginas[hasta].fuera, 0, DURACION_LLEGAR, espera).start(({ finished }) => { if (finished && turno.current === mio) quedar(); });
  }, [paginas, posicion]);

  // Si se activa "Reducir movimiento" con la app abierta, lo que se estaba moviendo queda en su lugar.
  useEffect(() => { if (reducido) mover(destino.current); }, [reducido, mover]);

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

  const vivo = useRef({ ancho: ventana.width, total: rutas.length, reducido, cambiar, mover });
  vivo.current = { ancho: ventana.width, total: rutas.length, reducido, cambiar, mover };
  const inicio = useRef(0);
  const gesto = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => !zonaHorizontal.activa && esDeslizamientoHorizontal(g.dx, g.dy),
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (_e, g) => {
      inicio.current = g.dx;
      turno.current++;
      const a = destino.current;
      setViaje({ desde: a, hasta: a });
      if (vivo.current.reducido) return;
      posicion.setValue(a);
      paginas.forEach((p, i) => { p.fuera.setValue(i === a ? 0 : 1); p.vista.setValue(i === a ? 1 : 0); });
    },
    onPanResponderMove: (_e, g) => {
      const v = vivo.current;
      if (v.reducido) return;
      const a = destino.current;
      const pos = posicionAlArrastrar(a, a, g.dx - inicio.current, v.ancho, v.total);
      posicion.setValue(pos);
      for (let i = Math.max(0, a - 1); i <= Math.min(v.total - 1, a + 1); i++) {
        const { fuera, vista } = alArrastrar(i, a, pos);
        paginas[i].fuera.setValue(fuera);
        paginas[i].vista.setValue(vista);
      }
    },
    onPanResponderRelease: (_e, g) => {
      const v = vivo.current;
      const hasta = pestanaVecina(destino.current, pestanaAlSoltar(g.dx, g.dy, g.vx), v.total);
      const velocidad = (-g.vx * 1000) / v.ancho;
      if (hasta !== destino.current) v.cambiar(hasta, velocidad);
      else v.mover(hasta, 0);
    },
    onPanResponderTerminate: () => vivo.current.mover(destino.current, 0),
  }), [paginas, posicion]);

  // El contenido no depende del movimiento: empezar un viaje no vuelve a dibujar las pestañas.
  const escenas = useMemo(
    () => rutas.map((r) => ({ nombre: r.name, contenido: armada(r.key) ? descriptors[r.key].render() : null })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rutas, descriptors],
  );

  return (
    <View style={[{ flex: 1 }, estilo]}>
      <View style={est.paginas} {...gesto.panHandlers}>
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
              needsOffscreenAlphaCompositing
              style={[StyleSheet.absoluteFill, { backgroundColor: fondos.fondo, opacity: paginas[i].vista }]}
            >
              <Fuera.Provider value={paginas[i].fuera}>{contenido}</Fuera.Provider>
            </Animated.View>
          );
        })}
      </View>
      {barra({
        state, descriptors, emitter, insets, position: posicion, viaje,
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
    // En orden: si se entra directo a otra (un enlace, recargar la página), el navegador pone esa primero.
    if (estado.routes.length === estado.routeNames.length && estado.routeNames.every((n, i) => estado.routes[i].name === n)) return estado;
    const actual = estado.routes[estado.index]?.key;
    const routes = estado.routeNames.map((n) => estado.routes.find((r) => r.name === n) ?? { key: n, name: n });
    return { ...estado, routes, index: Math.max(0, routes.findIndex((r) => r.key === actual)) } as typeof estado;
  },
});
