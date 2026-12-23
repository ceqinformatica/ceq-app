import { router, usePathname } from 'expo-router';
import { Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { funcionActiva } from '../lib/ajustes-app';
import { esPestana, mostrarBotonPasteur, NOMBRE_ASISTENTE } from '../lib/pasteur';
import { useTema } from '../context/TemaProvider';
import { colores, espacio, fondos, sombras } from '../tema';
import { IconoCurie } from './IconoCurie';

/**
 * Acceso flotante a Curie en las pantallas secundarias (con sesión iniciada y carrera elegida).
 * En las cinco pestañas principales el acceso está en la cabecera (BarraPortal).
 */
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
        position: 'absolute', right: espacio.l + insets.right, bottom: insets.bottom + espacio.m, width: 54, height: 54, borderRadius: 19, transform: [{ scale: pressed ? 0.94 : 1 }],
        alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? fondos.relleno : fondos.superficieBlanca, borderWidth: 1, borderColor: colores.lineaSuave, ...sombras.fuerte,
      })}
    >
      <IconoCurie tamano={36} />
    </Pressable>
  );
}
