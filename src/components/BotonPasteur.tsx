import { Cristal } from './Cristal';
import { router, usePathname } from 'expo-router';
import { Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { funcionActiva } from '../lib/ajustes-app';
import { esPestana, mostrarBotonPasteur, NOMBRE_ASISTENTE } from '../lib/pasteur';
import { useTema } from '../context/TemaProvider';
import { colores, espacio, fondos, sombras } from '../tema';


/** Botón flotante para hablar con Pasteur desde cualquier pantalla (con sesión iniciada y carrera elegida). */
export function BotonPasteur() {
  useTema();
  const ruta = usePathname();
  const insets = useSafeAreaInsets();
  if (esPestana(ruta) || !mostrarBotonPasteur(ruta) || !funcionActiva('asistente')) return null;
  return (
    <Pressable
      onPress={() => router.push('/asistente')}
      accessibilityRole="button"
      accessibilityLabel={`Preguntale a ${NOMBRE_ASISTENTE}`}
      style={({ pressed }) => ({
        position: 'absolute', right: espacio.l + insets.right, bottom: insets.bottom + espacio.m, width: 54, height: 54, borderRadius: 19, transform: [{scale: pressed ? 0.94 : 1}],
        alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? fondos.marinoProfundo : colores.marinoFijo, ...sombras.fuerte,
      })}
    >
      <Cristal tamano={37} inverso />
    </Pressable>
  );
}
