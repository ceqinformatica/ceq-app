import { useState, type ReactNode } from 'react';
import { useWindowDimensions, View, type ViewStyle } from 'react-native';
import { CURVA_ENTERA, DURACION_ENTERA } from '../lib/transformacion';
import { movimientoReducido } from './movimiento';

/**
 * Versión web: entrar a una materia. En Android la mueve el sistema (plugins/entrar-materia); el navegador no anima las
 * pantallas, así que acá se hace con una animación de estilos: el mismo fundido corto y la misma subida mínima.
 * Al terminar no queda nada puesto. Volver es directo: la pantalla que se va ya no está para fundirla.
 */
export function ApareceEntera({ children }: { children: ReactNode }) {
  const { height } = useWindowDimensions();
  const [entrada] = useState(() => (movimientoReducido() ? null : ({
    animationKeyframes: { '0%': { opacity: 0, transform: `translateY(${Math.round(height * 0.04)}px)` }, '50%': { opacity: 1 }, '100%': { opacity: 1, transform: 'translateY(0px)' } },
    animationDuration: `${DURACION_ENTERA}ms`,
    animationTimingFunction: `cubic-bezier(${CURVA_ENTERA.join(',')})`,
  } as ViewStyle)));
  return <View style={{ flex: 1, overflow: 'hidden' }}><View style={[{ flex: 1 }, entrada]}>{children}</View></View>;
}
