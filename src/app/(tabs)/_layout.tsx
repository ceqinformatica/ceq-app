import { router, usePathname } from 'expo-router';
import TopTabs from 'expo-router/js-top-tabs';
import { useMemo, useRef } from 'react';
import { PanResponder, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ANCHO_BARRA_LATERAL, BarraPestanas, HuecoBarraPestanas } from '../../components/BarraPestanas';
import { useDisposicion } from '../../components/disposicion';
import { useReducido } from '../../components/movimiento';
import { VentanasDelCeq } from '../../components/Ventana';
import { useTema } from '../../context/TemaProvider';
import { textoApp } from '../../lib/ajustes-app';
import { medidasCapsula } from '../../lib/barra-flotante';
import { esDeslizamientoHorizontal, pestanaAlSoltar, pestanaVecina, zonaHorizontal } from '../../lib/deslizar-pestanas';
import { fondos } from '../../tema';

const RUTAS = ['/', '/carrera', '/firma', '/agenda', '/ceq'] as const;
const indiceDe = (ruta: string) => {
  const i = RUTAS.findIndex((r) => (r === '/' ? ruta === '/' || ruta === '/index' : ruta === r));
  return i < 0 ? 0 : i;
};

/**
 * Pestañas como páginas una al lado de la otra: se pasa de Inicio a Mi
 * carrera (y así) deslizando el dedo a los costados, o tocando la barra.
 * El deslizador es nativo (react-native-pager-view), así que la página sigue
 * al dedo sin trabarse y nunca se ven dos pantallas superpuestas.
 */
export default function TabsLayout() {
  useTema();
  // Tablet en horizontal: las pestañas van en una barra a la izquierda.
  const { barraLateral } = useDisposicion();
  // Abajo, la barra es una cápsula flotante: cada pantalla deja este hueco al final
  // para que lo último se pueda llevar por encima de ella.
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const hueco = barraLateral ? 0 : medidasCapsula(width, insets.bottom, RUTAS.length, insets.left, insets.right).hueco;
  const quieto = useReducido();
  // El deslizador nativo cambiaba con el mínimo roce y le ganaba a las listas
  // de costado (como "Hoy"): el gesto es propio, con umbrales más exigentes.
  const pathname = usePathname();
  const actual = useRef(0);
  actual.current = indiceDe(pathname);
  const gesto = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => !zonaHorizontal.activa && esDeslizamientoHorizontal(g.dx, g.dy),
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_e, g) => {
          const paso = pestanaAlSoltar(g.dx, g.dy, g.vx);
          const destino = pestanaVecina(actual.current, paso, RUTAS.length);
          if (paso !== 0 && destino !== actual.current) router.navigate(RUTAS[destino]);
        },
      }),
    [],
  );
  return (
    <View
      style={{ flex: 1 }}
      {...gesto.panHandlers}
      onTouchEndCapture={() => { zonaHorizontal.activa = false; }}
      onTouchCancelCapture={() => { zonaHorizontal.activa = false; }}
    >
      <HuecoBarraPestanas.Provider value={hueco}>
      <TopTabs
        tabBarPosition="bottom"
        tabBar={(props) => <BarraPestanas {...props} lateral={barraLateral} />}
        // Con la barra a la izquierda, el deslizador ocupa el resto del ancho
        // (así cada página mide lo que debe) y la barra se dibuja en el margen.
        style={[{ backgroundColor: fondos.fondo }, barraLateral && { marginLeft: ANCHO_BARRA_LATERAL, overflow: 'visible' }]}
        keyboardDismissMode="on-drag"
        screenOptions={{
          swipeEnabled: false,
          animationEnabled: !quieto,
          sceneStyle: { backgroundColor: fondos.fondo },
        }}
      >
        <TopTabs.Screen name="index" options={{ title: textoApp('pestana.inicio') }} />
        <TopTabs.Screen name="carrera" options={{ title: textoApp('pestana.carrera') }} />
        <TopTabs.Screen name="firma" options={{ title: textoApp('pestana.firma') }} />
        <TopTabs.Screen name="agenda" options={{ title: textoApp('pestana.agenda') }} />
        <TopTabs.Screen name="ceq" options={{ title: textoApp('pestana.ceq') }} />
      </TopTabs>
      </HuecoBarraPestanas.Provider>
      {/* Carteles que arma el CEQ desde el panel. */}
      <VentanasDelCeq />
    </View>
  );
}
