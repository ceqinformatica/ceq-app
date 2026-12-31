import { Pressable, Text, View } from 'react-native';
import { colores, crearEstilos, espacio, fuentes } from '../tema';
import { useTema } from '../context/TemaProvider';
import { abrirPantalla } from './Transformacion';

/**
 * "Política de privacidad - Términos y condiciones", al pie del acceso, como enlaces de
 * texto subrayados (no botones). Abren pantallas de la app, no la web. Sin fondo, pero
 * cada enlace conserva 44 px de alto tocable para que se toque bien con el dedo.
 */
export function EnlacesLegales() {
  useTema();
  return (
    <View style={est.fila}>
      <Enlace texto="Política de privacidad" onPress={() => abrirPantalla('/privacidad')} />
      <Text style={est.separador} accessible={false} importantForAccessibility="no">-</Text>
      <Enlace texto="Términos y condiciones" onPress={() => abrirPantalla('/terminos')} />
    </View>
  );
}

function Enlace({ texto, onPress }: { texto: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={texto}
      accessibilityHint="Se abre dentro de la app"
      hitSlop={{ left: 4, right: 4 }}
      style={({ pressed }) => [est.zona, pressed && { opacity: 0.55 }]}
    >
      <Text style={est.enlace}>{texto}</Text>
    </Pressable>
  );
}

const est = crearEstilos(() => ({
  fila: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', columnGap: espacio.s, marginTop: espacio.s },
  zona: { minHeight: 44, justifyContent: 'center' },
  enlace: { fontFamily: fuentes.medium, fontSize: 13, color: colores.marinoOscuro, textDecorationLine: 'underline' },
  separador: { fontFamily: fuentes.regular, fontSize: 13, color: colores.marinoOscuro },
}));
