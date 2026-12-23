import { useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, Animated, Easing, Platform, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTema } from '../context/TemaProvider';
import { useReducido } from './movimiento';

/**
 * Curie, el asistente del Portal FCQ. Los cinco trazados son los de Curie.svg
 * (viewBox 0 0 100 100), sin tocar la geometría: cuatro segmentos y un núcleo
 * que se pueden animar por separado.
 */
const SEGMENTOS = [
  'M50 5A45 45 0 0 1 89 28L65 42A17 17 0 0 0 50 33Z',
  'M94 44A45 45 0 0 1 60 94L54 67A17 17 0 0 0 67 48Z',
  'M44 95A45 45 0 0 1 5 50L33 50A17 17 0 0 0 48 67Z',
  'M7 37A45 45 0 0 1 37 7L45 34A17 17 0 0 0 34 45Z',
] as const;
const NUCLEO = 'M50 40a10 10 0 1 0 .1 0';

/** Colores aprobados (claro) y su versión con contraste suficiente sobre negro puro (oscuro). */
const PALETA = {
  claro: { oscuro: '#075c96', medio: '#169bd9', nucleo: '#62cff8' },
  oscuro: { oscuro: '#3a97d8', medio: '#4cb7ee', nucleo: '#8fdcff' },
} as const;
const TONO = [0, 1, 0, 1] as const; // 0 = azul profundo, 1 = azul medio (como en el SVG)

function useColores() {
  const { oscuro } = useTema();
  const p = oscuro ? PALETA.oscuro : PALETA.claro;
  return { segmento: (i: number) => (TONO[i] === 0 ? p.oscuro : p.medio), nucleo: p.nucleo };
}

/** Emblema estático (cabecera, botón flotante): nunca se anima. */
export function IconoCurie({ tamano = 26 }: { tamano?: number }) {
  const c = useColores();
  return (
    <Svg width={tamano} height={tamano} viewBox="0 0 100 100" accessible={false} importantForAccessibility="no-hide-descendants">
      {SEGMENTOS.map((d, i) => <Path key={i} d={d} fill={c.segmento(i)} />)}
      <Path d={NUCLEO} fill={c.nucleo} />
    </Svg>
  );
}

/** reposo: pulso leve del núcleo · esperando: giro de los segmentos · respuesta: iluminación sucesiva (una vez). */
export type EstadoCurie = 'reposo' | 'esperando' | 'respuesta';

const nativo = Platform.OS !== 'web';

/**
 * Emblema animado según el estado real del chat. Todo se detiene al salir de la
 * pantalla, al pasar la app a segundo plano o con "Reducir movimiento".
 * `onTermino` avisa cuando terminó el ciclo de "respuesta".
 */
export function EmblemaCurie({ tamano = 88, estado, onTermino }: { tamano?: number; estado: EstadoCurie; onTermino?: () => void }) {
  const c = useColores();
  const reducido = useReducido();
  const enfocada = useIsFocused();
  const [primerPlano, setPrimerPlano] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (e) => setPrimerPlano(e === 'active'));
    return () => sub.remove();
  }, []);
  const vivo = enfocada && primerPlano && !reducido;

  const giro = useRef(new Animated.Value(0)).current;
  const nucleo = useRef(new Animated.Value(1)).current;
  const luz = useRef(SEGMENTOS.map(() => new Animated.Value(1))).current;
  const montado = useRef(true);
  const activoRef = useRef(vivo);
  activoRef.current = vivo;
  useEffect(() => { montado.current = true; return () => { montado.current = false; }; }, []);
  const alTermino = useRef(onTermino);
  alTermino.current = onTermino;

  useEffect(() => {
    const quieto = () => {
      giro.stopAnimation(); giro.setValue(0);
      nucleo.stopAnimation(); nucleo.setValue(1);
      luz.forEach((l) => { l.stopAnimation(); l.setValue(1); });
    };
    if (!vivo) {
      quieto();
      if (estado === 'respuesta') alTermino.current?.();
      return;
    }
    let anim: Animated.CompositeAnimation | null = null;
    let cancelado = false;
    if (estado !== 'respuesta') luz.forEach((l) => { l.stopAnimation(); l.setValue(1); });
    if (estado === 'reposo') {
      anim = Animated.loop(Animated.sequence([
        Animated.timing(nucleo, { toValue: 1.14, duration: 1300, easing: Easing.inOut(Easing.sin), useNativeDriver: nativo }),
        Animated.timing(nucleo, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.sin), useNativeDriver: nativo }),
      ]));
      anim.start();
    } else if (estado === 'esperando') {
      nucleo.setValue(1);
      anim = Animated.loop(Animated.timing(giro, { toValue: 1, duration: 1600, easing: Easing.linear, useNativeDriver: nativo }));
      anim.start();
    } else {
      // Iluminación sucesiva: cada segmento baja y vuelve a su brillo, uno tras otro.
      anim = Animated.parallel([
        Animated.stagger(150, luz.map((l) => Animated.sequence([
          Animated.timing(l, { toValue: 0.3, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: nativo }),
          Animated.timing(l, { toValue: 1, duration: 360, easing: Easing.out(Easing.cubic), useNativeDriver: nativo }),
        ]))),
        Animated.sequence([
          Animated.timing(nucleo, { toValue: 1.25, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: nativo }),
          Animated.timing(nucleo, { toValue: 1, duration: 600, easing: Easing.inOut(Easing.cubic), useNativeDriver: nativo }),
        ]),
      ]);
      anim.start(({ finished }) => { if (finished && !cancelado) alTermino.current?.(); });
    }
    return () => {
      cancelado = true;
      anim?.stop();
      if (estado === 'esperando' && montado.current && activoRef.current) {
        // Retorno suave: termina la vuelta que llevaba en vez de saltar a la posición inicial.
        giro.stopAnimation((v) => {
          const resto = v % 1;
          if (resto < 0.01) { giro.setValue(0); return; }
          Animated.timing(giro, { toValue: 1, duration: 450 * (1 - resto) + 150, easing: Easing.out(Easing.cubic), useNativeDriver: nativo })
            .start(() => giro.setValue(0));
        });
      }
    };
  }, [estado, vivo, giro, nucleo, luz]);

  const capa = { position: 'absolute' as const, left: 0, top: 0, width: tamano, height: tamano };
  const rotar = giro.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <View style={{ width: tamano, height: tamano }} accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Animated.View style={[capa, { transform: [{ rotate: rotar }] }]}>
        {SEGMENTOS.map((d, i) => (
          <Animated.View key={i} style={[capa, { opacity: luz[i] }]}>
            <Svg width={tamano} height={tamano} viewBox="0 0 100 100"><Path d={d} fill={c.segmento(i)} /></Svg>
          </Animated.View>
        ))}
      </Animated.View>
      <Animated.View style={[capa, { transform: [{ scale: nucleo }] }]}>
        <Svg width={tamano} height={tamano} viewBox="0 0 100 100"><Path d={NUCLEO} fill={c.nucleo} /></Svg>
      </Animated.View>
    </View>
  );
}
