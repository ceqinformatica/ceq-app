import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { glosario } from '../lib/textos-app';
import { colores, espacio, fuentes } from '../tema';
import { Hoja, s } from './ui';

/** Hoja con los términos explicados (la usan el botón flotante y los enlaces "¿Qué significa?"). */
export function HojaGlosario({ visible, onCerrar }: { visible: boolean; onCerrar: () => void }) {
  return (
    <Hoja visible={visible} titulo="Glosario de términos" onCerrar={onCerrar}>
      {glosario().map((g, i) => (
        <View key={`${i}-${g.termino}`} style={{ marginBottom: espacio.m }}>
          <Text style={[s.cuerpo, { fontFamily: fuentes.semibold }]}>{g.termino}</Text>
          <Text style={[s.filaDetalle, { marginTop: 2 }]}>{g.texto}</Text>
        </View>
      ))}
    </Hoja>
  );
}

/** Enlace de texto que abre el glosario ahí mismo: para explicar un término sin salir de la pantalla. */
export function EnlaceGlosario({ texto = '¿Qué significa esto? Ver el glosario' }: { texto?: string }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Abrir el glosario de términos" onPress={() => setAbierto(true)} hitSlop={8} style={({ pressed }) => ({ alignSelf: 'flex-start', paddingVertical: espacio.xs, opacity: pressed ? 0.6 : 1 })}>
        <Text style={{ fontFamily: fuentes.semibold, fontSize: 13, color: colores.azul }}>{texto}</Text>
      </Pressable>
      <HojaGlosario visible={abierto} onCerrar={() => setAbierto(false)} />
    </>
  );
}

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
      <HojaGlosario visible={abierto} onCerrar={() => setAbierto(false)} />
    </>
  );
}
