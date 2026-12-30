import { usePathname } from 'expo-router';
import { Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { funcionActiva } from '../lib/ajustes-app';
import { esPestana, mostrarBotonCurie, NOMBRE_ASISTENTE } from '../lib/curie';
import { useTema } from '../context/TemaProvider';
import { colores, espacio, fondos, sombras } from '../tema';
import { IconoCurie } from './IconoCurie';
import { useEntradaFlotante } from './movimiento';
import { abrirPantalla } from './Transformacion';
import { Tocable } from './toque';

/**
 * Acceso flotante a Curie en las pantallas secundarias (con sesión iniciada y carrera elegida).
 * En las cinco pestañas principales el acceso está en la cabecera (BarraPortal).
 * Aparece y se va con la pantalla: antes saltaba de golpe mientras la otra todavía se movía.
 */
export function BotonCurie() {
  useTema();
  const ruta = usePathname();
  const insets = useSafeAreaInsets();
  const visible = !esPestana(ruta) && mostrarBotonCurie(ruta) && funcionActiva('asistente');
  const { montado, progreso } = useEntradaFlotante(visible);
  if (!montado) return null;
  return (
    <Animated.View
      pointerEvents={visible ? 'box-none' : 'none'}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
      accessibilityElementsHidden={!visible}
      style={{ position: 'absolute', right: espacio.l + insets.right, bottom: insets.bottom + espacio.m, opacity: progreso, transform: [{ scale: progreso.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }] }}
    >
      <Tocable
        onPress={() => abrirPantalla('/asistente')}
        accessibilityRole="button"
        accessibilityLabel={`Preguntale a ${NOMBRE_ASISTENTE}`}
        style={({ pressed }) => ({
          width: 54, height: 54, borderRadius: 19, transform: [{ scale: pressed ? 0.94 : 1 }],
          alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? fondos.relleno : fondos.superficieBlanca, borderWidth: 1, borderColor: colores.lineaSuave, ...sombras.fuerte,
        })}
      >
        <IconoCurie tamano={36} />
      </Tocable>
    </Animated.View>
  );
}
