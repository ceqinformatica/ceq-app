import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { colores, crearEstilos, espacio, fondos, fuentes, radio } from '../tema';
import { useTema } from '../context/TemaProvider';

/**
 * "Política de privacidad" y "Términos y condiciones", al pie del acceso. Abren pantallas
 * de la app, no la web. Cápsulas de 44 px de alto para que se toquen bien con el dedo.
 * `sobre`: color de lo que queda detrás (la portada es blanca y los formularios, celestes).
 */
export function EnlacesLegales({ sobre = 'blanco' }: { sobre?: 'blanco' | 'celeste' }) {
  useTema();
  const fondo = sobre === 'blanco' ? fondos.cabeceraAcceso : fondos.superficieBlanca;
  return (
    <View style={est.fila}>
      <Capsula texto="Política de privacidad" fondo={fondo} onPress={() => router.push('/privacidad')} />
      <Capsula texto="Términos y condiciones" fondo={fondo} onPress={() => router.push('/terminos')} />
    </View>
  );
}

function Capsula({ texto, fondo, onPress }: { texto: string; fondo: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={texto}
      accessibilityHint="Se abre dentro de la app"
      style={({ pressed }) => [est.capsula, { backgroundColor: fondo }, pressed && { opacity: 0.6 }]}
    >
      <Text style={est.texto}>{texto}</Text>
    </Pressable>
  );
}

const est = crearEstilos(() => ({
  fila: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: espacio.s, marginTop: espacio.l },
  capsula: { minHeight: 44, paddingHorizontal: espacio.l, borderRadius: radio.pill, alignItems: 'center', justifyContent: 'center' },
  texto: { fontFamily: fuentes.medium, fontSize: 13, color: colores.marinoOscuro },
}));
