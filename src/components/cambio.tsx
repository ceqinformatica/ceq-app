import { Children, isValidElement, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Animated, Easing, Platform, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { alMedirDespliegue, alTerminarDespliegue, alTocarDespliegue, despliegueInicial, type PasoDespliegue } from '../lib/despliegue';
import { DURACION_DESPLEGAR, DURACION_LLEGAR, DURACION_RECOGER } from '../lib/transformacion';
import { espacio } from '../tema';
import { Fuera, movimientoReducido, useVieneConLaPantalla } from './movimiento';

/**
 * Lo que cambia dentro de una pantalla al tocar un selector (Materias / Diagrama, un nivel, un
 * filtro, el paso siguiente): igual que al cambiar de pestaña, lo de antes se recoge y lo nuevo
 * sube por partes. El selector responde en el momento; lo de abajo cambia cuando ya no se ve, así
 * que si lo nuevo tarda en armarse (el Diagrama) no se nota un tirón.
 */

const nativo = Platform.OS !== 'web';

/** `visto` sigue a `valor` recién cuando lo anterior ya se fue. `recogido`: 0 puesto, 1 recogido. */
export function useCambio<T>(valor: T, alInstante = false) {
  const [visto, setVisto] = useState(valor);
  // Todavía no lo eligió nadie (se está terminando de cargar): se pone y listo.
  if (alInstante && !Object.is(valor, visto)) setVisto(() => valor);
  const recogido = useRef(new Animated.Value(0)).current;
  const quieto = useRef(true);
  useEffect(() => {
    if (Object.is(valor, visto)) {
      if (quieto.current) return;
      const llega = Animated.timing(recogido, { toValue: 0, duration: DURACION_LLEGAR, easing: Easing.out(Easing.cubic), useNativeDriver: nativo });
      // Un cuadro después de dibujado, para que lo que tarde en armarse no se coma el principio.
      const cuadro = requestAnimationFrame(() => llega.start(({ finished }) => { if (finished) quieto.current = true; }));
      return () => { cancelAnimationFrame(cuadro); llega.stop(); };
    }
    if (movimientoReducido()) { recogido.setValue(0); quieto.current = true; setVisto(() => valor); return; }
    quieto.current = false;
    const sale = Animated.timing(recogido, { toValue: 1, duration: DURACION_RECOGER, easing: Easing.in(Easing.quad), useNativeDriver: nativo });
    sale.start(({ finished }) => { if (finished) setVisto(() => valor); });
    return () => sale.stop();
  }, [valor, visto, recogido]);
  return { visto, recogido };
}

/** Lo que se recoge con `recogido`: se funde y baja, y sus tarjetas y apartados se angostan escalonados. */
export function Recogible({ recogido, estilo, justo, children }: {
  recogido: Animated.Value; estilo?: StyleProp<ViewStyle>;
  /** Sin el margen que deja lugar a las sombras (lo que ya llega hasta los bordes). */
  justo?: boolean; children: ReactNode;
}) {
  const afuera = useContext(Fuera);
  // Si la pantalla entera también se está yendo o llegando, se suman.
  const fuera = useMemo(() => (afuera ? Animated.add(afuera, recogido) as unknown as Animated.Value : recogido), [afuera, recogido]);
  return (
    <Animated.View
      // Se funde como una sola imagen, para que no se vean las sombras a través de las tarjetas.
      needsOffscreenAlphaCompositing
      pointerEvents="box-none"
      style={[justo ? null : AIRE, estilo, {
        opacity: recogido.interpolate({ inputRange: [0, 0.85, 1], outputRange: [1, 0, 0] }),
        transform: [{ translateY: recogido.interpolate({ inputRange: [0, 1], outputRange: [0, 44] }) }],
      }]}
    >
      <Fuera.Provider value={fuera}>{children}</Fuera.Provider>
    </Animated.View>
  );
}
const AIRE: ViewStyle = { marginHorizontal: -espacio.l, paddingHorizontal: espacio.l, marginVertical: -espacio.m, paddingVertical: espacio.m };

/** Envuelve lo que cambia con `clave`: lo elegido en el selector de arriba. */
export function Cambia({ clave, estilo, justo, alInstante, alPoner, children }: {
  clave: string | number | boolean | null | undefined; estilo?: StyleProp<ViewStyle>; justo?: boolean;
  /** Mientras sea true, cambia sin movimiento: todavía no lo eligió la persona. */
  alInstante?: boolean;
  /** Lo nuevo ya está dibujado (todavía sin verse). */
  alPoner?: () => void;
  children: ReactNode;
}) {
  const { visto, recogido } = useCambio(clave, alInstante);
  const avisar = useRef(alPoner);
  useLayoutEffect(() => { avisar.current = alPoner; });
  const puesto = useRef(visto);
  useLayoutEffect(() => {
    if (Object.is(puesto.current, visto)) return;
    puesto.current = visto;
    avisar.current?.();
  }, [visto]);
  // Mientras lo de antes se va, se sigue viendo como estaba.
  const antes = useRef(children);
  if (clave === visto) antes.current = children;
  return <Recogible recogido={recogido} estilo={estilo} justo={justo}>{clave === visto ? children : antes.current}</Recogible>;
}

/**
 * Lo que está armado pero no se ve. Con `display: 'none'` solo, Android lo dibuja igual mientras la
 * pantalla se está yendo, encima de lo que sí se ve: por eso va además transparente.
 */
export const ESCONDIDO: ViewStyle = { display: 'none', opacity: 0 };

/**
 * Lo que se abre y se cierra dentro de una pantalla (los requisitos, una fila que se despliega, un
 * mensaje): crece hasta su alto y lo de abajo lo acompaña; al cerrarse, al revés. Si se toca en el
 * medio, sigue desde donde iba. Quieto no deja nada: ni un alto fijo ni una medida.
 */
export function Despliega({ abierto, estilo, montado, alMontar, children }: {
  abierto: boolean; estilo?: StyleProp<ViewStyle>;
  /** Cerrado se esconde pero no se desmonta: lo que estaba a medio cargar sigue ahí. */
  montado?: boolean;
  /** Si aparece cuando la pantalla ya estaba, también se despliega (un mensaje). */
  alMontar?: boolean;
  children: ReactNode;
}) {
  const viene = useVieneConLaPantalla();
  const [animado] = useState(() => !!alMontar && !viene && !movimientoReducido());
  const estado = useRef(despliegueInicial(abierto, animado));
  const [fase, setFase] = useState(() => despliegueInicial(abierto, animado).fase);
  const paso = useRef(new Animated.Value(fase === 'abierto' ? 1 : 0)).current;
  const alto = useRef(new Animated.Value(0)).current;
  const aplicar = useCallback((r: PasoDespliegue) => {
    estado.current = r.e;
    setFase(r.e.fase);
    if (r.alto) alto.setValue(r.alto);
    if (r.correr === undefined) { if (r.e.fase !== 'moviendo') paso.setValue(r.e.fase === 'abierto' ? 1 : 0); return; }
    // El alto no puede ir por el hilo nativo: por eso es corto y se mide una sola vez.
    Animated.timing(paso, { toValue: r.correr, duration: DURACION_DESPLEGAR, easing: Easing.out(Easing.cubic), useNativeDriver: false })
      .start(({ finished }) => {
        if (!finished) return;
        estado.current = alTerminarDespliegue(estado.current);
        setFase(estado.current.fase);
      });
  }, [paso, alto]);
  useLayoutEffect(() => {
    if (abierto !== estado.current.abierto) aplicar(alTocarDespliegue(estado.current, abierto, !!montado, movimientoReducido()));
  }, [abierto, montado, aplicar]);
  const medir = useCallback((ev: LayoutChangeEvent) => aplicar(alMedirDespliegue(estado.current, ev.nativeEvent.layout.height)), [aplicar]);
  const antes = useRef(children);
  if (abierto) antes.current = children;
  if (fase === 'cerrado' && !montado) return null;
  const moviendo = fase === 'moviendo';
  return (
    <Animated.View
      // Mientras se funde va como una sola imagen: si no, las sombras se ven grises a través de las tarjetas.
      needsOffscreenAlphaCompositing={moviendo}
      pointerEvents={abierto ? 'box-none' : 'none'}
      style={fase === 'cerrado' ? ESCONDIDO : moviendo ? { height: Animated.multiply(paso, alto), opacity: paso, overflow: 'hidden' } : null}
    >
      <View
        style={[estilo, moviendo ? { position: 'absolute', top: 0, left: 0, right: 0 } : null]}
        onLayout={medir}
      >
        {abierto ? children : antes.current}
      </View>
    </Animated.View>
  );
}

/**
 * Filas propias que se agregan, se sacan o pasan de una lista a otra (una clase, un parcial, una
 * entrega): la nueva se hace lugar y la que se va se cierra. Las que ya estaban al dibujarse por
 * primera vez salen puestas. Cada fila necesita su `key`.
 */
export function Filas({ children }: { children: ReactNode }) {
  const ahora = Children.toArray(children).filter(isValidElement);
  const antes = useRef<ReactElement[]>([]);
  const dibujada = useRef(false);
  useEffect(() => { dibujada.current = true; }, []);
  const claves = new Set(ahora.map((x) => x.key));
  const todas = [...ahora];
  // La que se va queda detrás de la que tenía arriba, y se cierra ahí.
  antes.current.forEach((x, i) => {
    if (claves.has(x.key)) return;
    const arriba = i > 0 ? todas.findIndex((t) => t.key === antes.current[i - 1].key) : -1;
    todas.splice(arriba + 1, 0, x);
  });
  antes.current = todas;
  return <>{todas.map((x) => <Despliega key={x.key} abierto={claves.has(x.key)} alMontar={dibujada.current}>{x}</Despliega>)}</>;
}
