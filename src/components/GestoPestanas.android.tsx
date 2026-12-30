import { requireNativeView } from 'expo';
import type { ReactNode } from 'react';
import type { NativeSyntheticEvent, StyleProp, ViewStyle } from 'react-native';
import type { PropsGesto } from '../lib/deslizar-pestanas';

type Aviso = { fase: 'empieza' | 'mueve' | 'suelta' | 'cancela'; dx: number; total: number; vertical: number; vx: number };
type PropsNativa = { style?: StyleProp<ViewStyle>; children?: ReactNode; onGesto: (e: NativeSyntheticEvent<Aviso>) => void };
/** modules/gesto-pestanas: decide si el dedo va de costado antes de que la lista de la pantalla se lo quede. */
const Nativa = requireNativeView<PropsNativa>('GestoPestanas');

export function GestoPestanas({ children, estilo, empieza, mueve, suelta, cancela }: PropsGesto) {
  return (
    <Nativa
      style={estilo}
      onGesto={({ nativeEvent: e }) => {
        if (e.fase === 'empieza') { empieza(); mueve(e.dx); }
        else if (e.fase === 'mueve') mueve(e.dx);
        else if (e.fase === 'suelta') suelta(e.total, e.vertical, e.vx);
        else cancela();
      }}
    >
      {children}
    </Nativa>
  );
}
