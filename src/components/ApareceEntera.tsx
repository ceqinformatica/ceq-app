import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { CURVA_ENTERA, DURACION_ENTERA } from '../lib/transformacion';
import { movimientoReducido } from './movimiento';

/**
 * Versión web: abrir una pantalla. En Android la mueve el sistema (plugins/entrar-pantalla); el navegador no anima las
 * pantallas, así que acá se hace con una animación de estilos: el mismo fundido corto y la misma subida mínima.
 * Arranca a medio ver y no en cero: en Android la pantalla anterior queda atrás, pero el navegador ya la sacó y se vería
 * el fondo vacío hasta que el teléfono termina de armar la nueva.
 * Al terminar no queda nada puesto. Volver es directo: la pantalla que se va ya no está para fundirla.
 */
export function ApareceEntera({ children }: { children: ReactNode }) {
  const [entra] = useState(() => !movimientoReducido());
  return <View style={est.marco}><View style={[est.llena, entra && est.entrada]}>{children}</View></View>;
}

// La animación tiene que estar acá: puesta directo en el componente, react-native-web no la arma.
const est = StyleSheet.create({
  marco: { flex: 1, overflow: 'hidden' },
  llena: { flex: 1 },
  entrada: {
    animationKeyframes: { '0%': { opacity: 0.4, transform: 'translateY(4%)' }, '50%': { opacity: 1 }, '100%': { opacity: 1, transform: 'translateY(0)' } },
    animationDuration: `${DURACION_ENTERA}ms`,
    animationTimingFunction: `cubic-bezier(${CURVA_ENTERA.join(',')})`,
  } as ViewStyle,
});
