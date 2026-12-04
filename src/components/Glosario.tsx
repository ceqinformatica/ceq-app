import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { glosario } from '../lib/textos-app';
import { colores, espacio, fuentes } from '../tema';
import { Hoja, s } from './ui';

/** Botón flotante "Glosario" que abre una hoja con los términos explicados. */
export function Glosario() {
  const [abierto, setAbierto] = useState(false);
  const insets = useSafeAreaInsets();
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Glosario de términos"
        onPress={() => setAbierto(true)}
        style={({ pressed }) => ({
          position: 'absolute', right: espacio.l, bottom: espacio.l + insets.bottom, flexDirection: 'row', alignItems: 'center', gap: 6,
          backgroundColor: colores.azul, borderRadius: 999, paddingVertical: 10, paddingHorizontal: 14, opacity: pressed ? 0.8 : 1,
        })}
      >
        <Ionicons name="book-outline" size={18} color="#FFFFFF" />
        <Text style={{ fontFamily: fuentes.semibold, fontSize: 14, color: '#FFFFFF' }}>Glosario</Text>
      </Pressable>
      <Hoja visible={abierto} titulo="Glosario de términos" onCerrar={() => setAbierto(false)}>
        {glosario().map((g, i) => (
          <View key={`${i}-${g.termino}`} style={{ marginBottom: espacio.m }}>
            <Text style={[s.cuerpo, { fontFamily: fuentes.semibold }]}>{g.termino}</Text>
            <Text style={[s.filaDetalle, { marginTop: 2 }]}>{g.texto}</Text>
          </View>
        ))}
      </Hoja>
    </>
  );
}
