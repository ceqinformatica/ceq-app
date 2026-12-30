import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Platform, type StyleProp, type ViewStyle } from 'react-native';
import { DURACION_LLEGAR, DURACION_RECOGER } from '../lib/transformacion';
import { espacio } from '../tema';
import { Fuera, movimientoReducido } from './movimiento';

/**
 * Lo que cambia dentro de una pantalla al tocar un selector (Materias / Diagrama, un nivel, un
 * filtro, el paso siguiente): igual que al cambiar de pestaña, lo de antes se recoge y lo nuevo
 * sube por partes. El selector responde en el momento; lo de abajo cambia cuando ya no se ve, así
 * que si lo nuevo tarda en armarse (el Diagrama) no se nota un tirón.
 */

const nativo = Platform.OS !== 'web';

/** `visto` sigue a `valor` recién cuando lo anterior ya se fue. `recogido`: 0 puesto, 1 recogido. */
export function useCambio<T>(valor: T) {
  const [visto, setVisto] = useState(valor);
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
export function Cambia({ clave, estilo, justo, children }: { clave: string | number | boolean | null | undefined; estilo?: StyleProp<ViewStyle>; justo?: boolean; children: ReactNode }) {
  const { visto, recogido } = useCambio(clave);
  // Mientras lo de antes se va, se sigue viendo como estaba.
  const antes = useRef(children);
  if (clave === visto) antes.current = children;
  return <Recogible recogido={recogido} estilo={estilo} justo={justo}>{clave === visto ? children : antes.current}</Recogible>;
}
