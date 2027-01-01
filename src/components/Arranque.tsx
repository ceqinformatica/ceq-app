import { createContext, useEffect, useRef } from 'react';
import { Animated, Easing, Image, useWindowDimensions, Platform, Text, View } from 'react-native';
import { movimientoReducido, useReducido } from './movimiento';
import { cargas, esquemaActual, fuentes, type Esquema } from '../tema';
import { useTema } from '../context/TemaProvider';
import { logoCeq } from './ui';

// La ruta de acceso se prepara debajo del arranque para evitar un cuadro vacío.
export const ArranqueActivo = createContext(false);
export const cieloCEQ = cargas.claro.fondo;
/** Un color de la pantalla de carga con el modo que se está viendo. */
export const colorCarga = (c: keyof typeof cargas.claro) => cargas[esquemaActual()][c];
const nativo = Platform.OS !== 'web';

/** `alInstante`: sin el fundido con que Android muestra las imágenes. Al abrir, el logo ya estaba en la primera imagen y no tiene que irse y volver. */
export function Emblema({ esquema = esquemaActual(), alInstante = false }: { esquema?: Esquema; alInstante?: boolean }) {
  return <Image fadeDuration={alInstante ? 0 : undefined} accessibilityLabel="Logo del CEQ" source={logoCeq} style={{ width: 100, height: 100, tintColor: esquema === 'oscuro' ? cargas.oscuro.logo : undefined }} />;
}

export function Marca({ progreso }: { progreso?: Animated.Value }) {
  const { width } = useWindowDimensions();
  const size = Math.min(58, width * .152);
  return <View accessible accessibilityRole="header" accessibilityLabel="Portal FCQ"
    style={{ flexDirection: 'row', justifyContent: 'center', overflow: 'hidden' }}>
    {Array.from('PortalFCQ').map((letra, i) => {
      const inicio = .08 + i * .068;
      return <Animated.Text allowFontScaling={false} key={i} style={{
        fontFamily: fuentes.bold, fontSize: size, lineHeight: size * 1.24, letterSpacing: -size * .055,
        marginLeft: i === 6 ? 12 : 0, color: colorCarga(i < 6 ? 'portal' : 'fcq'),
        transform: progreso ? [{ translateY: progreso.interpolate({
          inputRange: [inicio, inicio + .24, inicio + .35], outputRange: [size * 1.3, -3, 0], extrapolate: 'clamp',
        }) }] : [],
      }}>{letra}</Animated.Text>;
    })}
  </View>;
}

export function Arranque() {
  useTema();
  const reducido = useReducido();
  const entrada = useRef(new Animated.Value(movimientoReducido() ? 1 : 0)).current;
  const barra = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reducido) {
      entrada.setValue(1);
      barra.setValue(0.5);
      return;
    }
    const revelar = Animated.timing(entrada, {
      toValue: 1, duration: 1080, easing: Easing.inOut(Easing.sin), useNativeDriver: nativo,
    });
    const paso = (toValue: number) => Animated.timing(barra, {
      toValue, duration: 690, easing: Easing.inOut(Easing.sin), useNativeDriver: nativo, isInteraction: false,
    });
    const animacion = Animated.loop(Animated.sequence([paso(1), paso(0)]));
    revelar.start();
    animacion.start();
    return () => {
      revelar.stop();
      animacion.stop();
    };
  }, [entrada, barra, reducido]);

  return (
    <View style={{ flex: 1, backgroundColor: colorCarga('fondo'), alignItems: 'center', justifyContent: 'center' }}
      accessible accessibilityRole="progressbar" accessibilityLabel="Cargando Portal FCQ">
      <Animated.View style={{ transform: [
        { translateY: entrada.interpolate({ inputRange: [0, .5, 1], outputRange: [0, -76, -76] }) },
        { scale: entrada.interpolate({ inputRange: [0, .55, 1], outputRange: [1, 1.22, 1.15] }) },
      ] }}>
        <Emblema alInstante />
      </Animated.View>
      <View style={{ position: 'absolute', top: '50%', width: '100%' }}><Marca progreso={entrada} /></View>
      <Animated.View style={{ position: 'absolute', top: '50%', marginTop: 106, alignItems: 'center', opacity: entrada }}>
        <View style={{ width: 114, height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: colorCarga('pista') }}>
          <Animated.View style={{ width: 46, height: 4, backgroundColor: colorCarga('barra'), borderRadius: 2,
            transform: [{ translateX: barra.interpolate({ inputRange: [0, 1], outputRange: [0, 68] }) }] }} />
        </View>
        <Text style={{ color: colorCarga('portal'), fontSize: 14, marginTop: 12 }}>Cargando…</Text>
      </Animated.View>
    </View>
  );
}
