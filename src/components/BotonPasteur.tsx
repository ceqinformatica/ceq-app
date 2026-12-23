import { Ionicons } from '@expo/vector-icons';
import { router, usePathname } from 'expo-router';
import { Pressable, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDisposicion } from './disposicion';
import { medidasCapsula } from '../lib/barra-flotante';
import { funcionActiva } from '../lib/ajustes-app';
import { ALTO_BOTON_AGENDA, esPestana, mostrarBotonPasteur, NOMBRE_ASISTENTE } from '../lib/pasteur';
import { useTema } from '../context/TemaProvider';
import { colores, espacio, fondos, sombras } from '../tema';

const CANTIDAD_PESTANAS = 5;

/** Botón flotante para hablar con Pasteur desde cualquier pantalla (con sesión iniciada y carrera elegida). */
export function BotonPasteur() {
  useTema();
  const ruta = usePathname();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { barraLateral } = useDisposicion();
  if (!mostrarBotonPasteur(ruta) || !funcionActiva('asistente')) return null;
  const hueco = esPestana(ruta) && !barraLateral ? medidasCapsula(width, insets.bottom, CANTIDAD_PESTANAS, insets.left, insets.right).hueco : insets.bottom;
  return (
    <Pressable
      onPress={() => router.push('/asistente')}
      accessibilityRole="button"
      accessibilityLabel={`Preguntale a ${NOMBRE_ASISTENTE}`}
      style={({ pressed }) => ({
        position: 'absolute', right: espacio.l + insets.right, bottom: hueco + espacio.m + (ruta === '/agenda' ? ALTO_BOTON_AGENDA : 0), width: 54, height: 54, borderRadius: 27,
        alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? fondos.marinoProfundo : colores.marinoFijo, ...sombras.fuerte,
      })}
    >
      <Ionicons name="chatbubble-ellipses" size={26} color={colores.blanco} />
    </Pressable>
  );
}
