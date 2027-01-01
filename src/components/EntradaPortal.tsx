import { createContext, useEffect, useLayoutEffect, useRef } from 'react';
import { ActivityIndicator, Animated, Easing, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Emblema } from './Arranque';
import { barraEstado } from './barra-estado';
import { useDisposicion } from './disposicion';
import { useReducido } from './movimiento';
import { useTema } from '../context/TemaProvider';
import { cargas, espacio, fuentes } from '../tema';

export const InicioVisible = createContext<(() => void) | undefined>(undefined);

const nativo = Platform.OS !== 'web';

// Permanece sobre el navegador mientras se resuelve el perfil de la cuenta nueva.
// La pantalla de destino se monta debajo antes de empezar a descubrirla.
// `siempreClara`: viene del acceso, que es claro aunque la app esté en oscuro. Empieza igual que lo que se estaba
// viendo y se funde con la app, así el paso a oscuro no es un salto.
export function EntradaPortal({ esperando, terminar, siempreClara }: { esperando: boolean; terminar: () => void; siempreClara: boolean }) {
  const { esquema: elegido } = useTema();
  const esquema = siempreClara ? 'claro' : elegido;
  const c = cargas[esquema];
  const { width, height, fontScale } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const { anchoMaximo } = useDisposicion();
  const reducido = useReducido();
  const paso = useRef(new Animated.Value(0)).current;
  const borde = Math.max(0, (width - (anchoMaximo || width)) / 2);
  const origen = top + 203 + Math.max(0, fontScale - 1) * 240 + (width < 370 ? 40 : 0);
  const destino = borde + espacio.l + 17 - width / 2;
  // La hora y la batería siguen oscuras mientras lo de atrás sigue celeste, aunque debajo ya esté la app en oscuro.
  useLayoutEffect(() => {
    if (!siempreClara) return;
    barraEstado.fijar('dark');
    return () => barraEstado.fijar(null);
  }, [siempreClara]);
  useEffect(() => {
    if (esperando) return;
    if (reducido) { terminar(); return; }
    const mitad = setTimeout(() => barraEstado.fijar(null), 300);
    const salida = Animated.timing(paso, {
      toValue: 1, duration: 690, easing: Easing.bezier(.38, 0, .18, 1), useNativeDriver: nativo,
    });
    const id = requestAnimationFrame(() => salida.start(({ finished }) => { if (finished) terminar(); }));
    return () => { clearTimeout(mitad); cancelAnimationFrame(id); salida.stop(); };
  }, [paso, esperando, reducido, terminar]);
  const curva = (inputRange: number[], outputRange: number[]) =>
    paso.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal accessible
      accessibilityRole="progressbar" accessibilityLabel="Abriendo Portal FCQ">
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.fondo,
        opacity: curva([0, .15, .7], [1, 1, 0]) }]} />
      <Animated.View style={{ position: 'absolute', left: 0, right: 0, top: origen, height,
        backgroundColor: c.hoja, borderTopLeftRadius: 38, borderTopRightRadius: 38,
        opacity: curva([0, .28, .84], [1, 1, 0]), transform: [{ translateY: curva([0, .72], [0, top + 146 - origen]) }] }}>
        {esperando && <ActivityIndicator color={c.barra} style={{ marginTop: 48 }} />}
      </Animated.View>
      <Animated.View style={{ position: 'absolute', width: '100%', top: origen - 84,
        alignItems: 'center', opacity: curva([0, .35], [1, 0]),
        transform: [{translateY: curva([0, .5], [0, -22])}] }}>
        <Text style={{ fontFamily: fuentes.bold, fontSize: 25, color: c.portal }}>Abriendo Portal FCQ</Text>
        <View style={{ height: 4, width: 78, borderRadius: 2, marginTop: 14, backgroundColor: c.barra }} />
      </Animated.View>
      <Animated.View style={{ position: 'absolute', top: top + 12, alignSelf: 'center',
        opacity: curva([0, .82, 1], [1, 1, 0]),
        transform: [
          { translateX: curva([0, .94], [0, destino]) },
          { translateY: curva([0, .3, .94], [0, 5, espacio.s + 22 - 62]) },
          { scale: curva([0, .2, .94], [.59, .65, .34]) },
        ] }}>
        <Emblema esquema={esquema} />
      </Animated.View>
    </View>
  );
}
