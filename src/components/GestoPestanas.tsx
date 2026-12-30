import { useMemo, useRef } from 'react';
import { PanResponder, View } from 'react-native';
import { esDeslizamientoHorizontal, GESTO_PESTANAS, zonaHorizontal, type PropsGesto } from '../lib/deslizar-pestanas';

/** Las pestañas seguidas con el dedo, donde no hay parte nativa (la web y iOS). En Android es GestoPestanas.android. */
export function GestoPestanas({ children, estilo, empieza, mueve, suelta, cancela }: PropsGesto) {
  const vivo = useRef({ empieza, mueve, suelta, cancela });
  vivo.current = { empieza, mueve, suelta, cancela };
  const gesto = useMemo(() => {
    // Se cuenta desde el borde del umbral, para que lo que se ve no salte.
    const recorrido = (dx: number) => dx - Math.sign(dx) * Math.min(Math.abs(dx), GESTO_PESTANAS.inicio);
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => !zonaHorizontal.activa && esDeslizamientoHorizontal(g.dx, g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => vivo.current.empieza(),
      onPanResponderMove: (_e, g) => vivo.current.mueve(recorrido(g.dx)),
      onPanResponderRelease: (_e, g) => vivo.current.suelta(g.dx, g.dy, g.vx),
      onPanResponderTerminate: () => vivo.current.cancela(),
    });
  }, []);
  return <View style={estilo} {...gesto.panHandlers}>{children}</View>;
}
