import Ionicons from '@expo/vector-icons/Ionicons';
import { createContext, useContext, type ComponentProps } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { medidasCapsula, RELLENO_CAPSULA } from '../lib/barra-flotante';
import { estirarLente } from '../lib/transformacion';
import { colores, esquemaActual, fondos, fuentes } from '../tema';
import type { PropsBarra } from './Pestanas';
import { useReducido, vibrar } from './movimiento';

type Icono = ComponentProps<typeof Ionicons>['name'];

/** Ícono de cada pestaña (sin "-outline"; el contorno se usa cuando no está elegida). */
export const ICONOS_PESTANAS: Record<string, string> = {
  index: 'home',
  carrera: 'school',
  firma: 'calculator',
  agenda: 'calendar',
  ceq: 'people',
};

export const ANCHO_BARRA_LATERAL = 104;

/**
 * Lo que cada pantalla de las pestañas deja libre abajo para que la cápsula
 * flotante no tape lo último (0 fuera de las pestañas o con la barra lateral).
 * Lo provee src/app/(tabs)/_layout.tsx y lo usa `Pantalla`.
 */
export const HuecoBarraPestanas = createContext(0);
export const useHuecoBarraPestanas = () => useContext(HuecoBarraPestanas);

/** true en las cinco pestañas; false en las pantallas que se abren encima. */
export const EnPestanas = createContext(false);

/** Sombra de la cápsula: suave y difusa, como el vidrio de iOS. */
function sombraCapsula(): ViewStyle {
  const oscuro = esquemaActual() === 'oscuro';
  const sombra = oscuro
    ? '0px 8px 24px rgba(0, 0, 0, 0.55)'
    : '0px 8px 24px rgba(0, 0, 0, 0.10), 0px 1px 4px rgba(0, 0, 0, 0.06)';
  // boxShadow (arquitectura nueva) no se dibuja debajo de un fondo semitransparente,
  // a diferencia de `elevation`, que en Android ensucia el material.
  return { boxShadow: sombra } as ViewStyle;
}

/**
 * Barra de pestañas.
 *
 * En el celular (y la tablet en vertical) es una cápsula flotante, separada
 * de los bordes y por encima de la barra de gestos o de botones de Android:
 * el contenido pasa por debajo y se adivina a través del material casi
 * opaco. La pestaña elegida lleva una "lente" gris clara con el ícono y el
 * texto en celeste; las demás van en el color del texto. La lente y el
 * cambio de ícono siguen al dedo al deslizar entre páginas (leen
 * `position` del deslizador).
 *
 * En la tablet horizontal va a la izquierda, como la barra lateral del iPad,
 * con la pestaña elegida resaltada.
 */
export function BarraPestanas({ state, descriptors, emitter, jumpTo, position, viaje, insets, lateral }: PropsBarra & { lateral: boolean }) {
  const { width } = useWindowDimensions();
  const cantidad = state.routes.length;
  const capsula = medidasCapsula(width, insets.bottom, cantidad, insets.left, insets.right);
  const altoLente = capsula.alto - RELLENO_CAPSULA * 2;
  const quieto = useReducido();
  // La lente se estira de una pestaña hacia la otra y recupera su forma al llegar, como el botón del acceso.
  const estirada = position.interpolate({ ...estirarLente(cantidad, viaje.desde, viaje.hasta), extrapolate: 'clamp' });
  const estirar = cantidad > 1 && !quieto ? [
    { scaleX: estirada.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) },
    { scaleY: estirada.interpolate({ inputRange: [0, 1], outputRange: [1, 0.8] }) },
  ] : [];
  const deslizar = cantidad > 1
    ? position.interpolate({ inputRange: [0, cantidad - 1], outputRange: [0, capsula.anchoPestana * (cantidad - 1)], extrapolate: 'clamp' })
    : 0;

  return (
    <View
      accessibilityRole="tablist"
      style={
        lateral
          ? { position: 'absolute', left: -ANCHO_BARRA_LATERAL, top: 0, bottom: 0, width: ANCHO_BARRA_LATERAL, zIndex: 2, paddingTop: insets.top + 12, gap: 6, borderColor: colores.linea, borderRightWidth: StyleSheet.hairlineWidth }
          : [
              {
                position: 'absolute',
                left: capsula.x,
                width: capsula.ancho,
                bottom: capsula.separacion,
                height: capsula.alto,
                flexDirection: 'row',
                padding: RELLENO_CAPSULA,
                borderRadius: capsula.alto / 2,
                backgroundColor: fondos.barraFlotante,
                borderWidth: Platform.OS === 'web' ? 1 : StyleSheet.hairlineWidth,
                borderColor: fondos.bordeBarra,
              },
              sombraCapsula(),
            ]
      }
    >
      {lateral ? (
        // Opaca: si no, las pestañas vecinas se ven a través de la barra.
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: fondos.fondo }]}>
          <View style={[StyleSheet.absoluteFill, { backgroundColor: fondos.barra }]} />
        </View>
      ) : null}
      {lateral ? null : (
        // Una sola lente que se desliza de una pestaña a otra.
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: RELLENO_CAPSULA,
            top: RELLENO_CAPSULA,
            width: capsula.anchoPestana,
            height: altoLente,
            borderRadius: altoLente / 2,
            backgroundColor: fondos.lente,
            transform: [{ translateX: deslizar }, ...estirar],
          }}
        />
      )}
      {state.routes.map((route, i) => {
        const { options } = descriptors[route.key];
        const titulo = typeof options.title === 'string' ? options.title : route.name;
        const elegida = state.index === i;
        // 1 en la página propia y 0 en las vecinas, con todos los valores intermedios al deslizar.
        const cerca = position.interpolate({ inputRange: [i - 1, i, i + 1], outputRange: [0, 1, 0], extrapolate: 'clamp' });
        const base = ICONOS_PESTANAS[route.name] ?? 'ellipse';
        const apagado = colores.textoSuave;
        const tocar = () => {
          const ev = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          vibrar();
          if (!elegida && !ev.defaultPrevented) jumpTo(route.key);
        };
        return (
          <Pressable
            key={route.key}
            onPress={tocar}
            onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
            accessibilityRole="tab"
            accessibilityState={{ selected: elegida }}
            accessibilityLabel={titulo}
            style={({ pressed }) => [lateral ? { alignItems: 'center', paddingVertical: 8 } : { width: capsula.anchoPestana, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.6 }]}
          >
            <Animated.View style={{ transform: quieto ? [] : [
              { translateY: cerca.interpolate({inputRange: [0, .55, 1], outputRange: [0, -4, 0]}) },
              { scale: cerca.interpolate({inputRange: [0, .65, 1], outputRange: [1, 1.2, 1]}) },
            ], width: 56, height: lateral ? 34 : 26, alignItems: 'center', justifyContent: 'center' }}>
              {lateral ? (
                <Animated.View
                  style={{ position: 'absolute', width: 56, height: 34, borderRadius: 10, backgroundColor: fondos.relleno, opacity: cerca }}
                />
              ) : null}
              {/* Contorno y relleno superpuestos: el relleno aparece a medida que la página llega. */}
              <Animated.View style={{ position: 'absolute', opacity: cerca.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }}>
                <Ionicons name={`${base}-outline` as Icono} color={elegida && !lateral ? colores.blanco : apagado} size={lateral ? 24 : 23} />
              </Animated.View>
              <Animated.View style={{ opacity: cerca }}>
                <Ionicons name={base as Icono} color={lateral ? colores.marino : colores.blanco} size={lateral ? 24 : 23} />
              </Animated.View>
            </Animated.View>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              style={{ fontFamily: elegida ? fuentes.semibold : fuentes.medium, fontSize: 10.5, letterSpacing: 0.1, marginTop: lateral ? 1 : 2, color: elegida ? lateral ? colores.marino : colores.blanco : apagado }}
            >
              {titulo}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
