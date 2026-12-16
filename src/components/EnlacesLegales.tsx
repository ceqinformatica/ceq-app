import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { colores, crearEstilos, espacio, fuentes } from '../tema';

/** "Política de privacidad - Términos y condiciones", al pie del acceso. Abren pantallas de la app, no la web. */
export function EnlacesLegales({ color = colores.marinoOscuro }: { color?: string }) {
  return (
    <View style={est.fila}>
      <Enlace texto="Política de privacidad" color={color} onPress={() => router.push('/privacidad')} />
      <Text style={[est.texto, { color }]} accessible={false} importantForAccessibility="no">-</Text>
      <Enlace texto="Términos y condiciones" color={color} onPress={() => router.push('/terminos')} />
    </View>
  );
}

function Enlace({ texto, color, onPress }: { texto: string; color: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={texto} hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }} style={({ pressed }) => pressed && { opacity: 0.55 }}>
      <Text style={[est.texto, est.enlace, { color }]}>{texto}</Text>
    </Pressable>
  );
}

const est = crearEstilos(() => ({
  fila: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: espacio.s, marginTop: espacio.l },
  texto: { fontFamily: fuentes.regular, fontSize: 12.5 },
  enlace: { fontFamily: fuentes.medium, textDecorationLine: 'underline' },
}));
