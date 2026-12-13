import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { glosario } from '../lib/textos-app';
import { colores, espacio, fondos, fuentes, radio } from '../tema';
import { BotonIcono, Hoja, s } from './ui';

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
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${texto}. Abrir el glosario`}
        onPress={() => setAbierto(true)}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: espacio.s, minHeight: 44, paddingHorizontal: espacio.m, borderRadius: radio.l, backgroundColor: fondos.relleno, marginTop: espacio.s, opacity: pressed ? 0.6 : 1 })}
      >
        <Ionicons name="help-circle-outline" size={20} color={colores.textoSuave} />
        <Text style={{ flex: 1, fontFamily: fuentes.semibold, fontSize: 14, color: colores.texto }}>{texto}</Text>
        <Ionicons name="chevron-forward" size={16} color={colores.textoSuave} />
      </Pressable>
      <HojaGlosario visible={abierto} onCerrar={() => setAbierto(false)} />
    </>
  );
}

/** Botón "Glosario" para la barra superior: no flota sobre el contenido, así nunca tapa texto. */
export function BotonGlosario() {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <BotonIcono icono="book-outline" etiqueta="Glosario de términos" onPress={() => setAbierto(true)} />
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
      {/* Redondo y chico para tapar lo menos posible; mientras la hoja está abierta se oculta. */}
      {!abierto && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Glosario de términos"
          onPress={() => setAbierto(true)}
          style={({ pressed }) => ({
            position: 'absolute', right: espacio.m, bottom: espacio.m + insets.bottom, width: 44, height: 44, alignItems: 'center', justifyContent: 'center',
            backgroundColor: colores.azul, borderRadius: 22, opacity: pressed ? 0.8 : 0.92,
          })}
        >
          <Ionicons name="book-outline" size={20} color="#FFFFFF" />
        </Pressable>
      )}
      <HojaGlosario visible={abierto} onCerrar={() => setAbierto(false)} />
    </>
  );
}
