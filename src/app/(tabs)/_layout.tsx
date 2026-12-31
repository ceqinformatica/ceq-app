import { useEffect } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ANCHO_BARRA_LATERAL, BarraPestanas, EnPestanas, HuecoBarraPestanas } from '../../components/BarraPestanas';
import { useDisposicion } from '../../components/disposicion';
import { Pestanas } from '../../components/Pestanas';
import { VentanasDelCeq } from '../../components/Ventana';
import { useSesion } from '../../context/SesionProvider';
import { useTema } from '../../context/TemaProvider';
import { adelantarFinales } from '../../datos/academico';
import { adelantarApuntes } from '../../datos/apuntes';
import { leerCache } from '../../datos/cache';
import { textoApp } from '../../lib/ajustes-app';
import { medidasCapsula } from '../../lib/barra-flotante';
import { zonaHorizontal } from '../../lib/deslizar-pestanas';
import { fondos } from '../../tema';

/** Las que se ven en la barra, en orden. */
const CANTIDAD = 5;

/** Las claves con que guardan lo suyo las pantallas que se abren desde las pestañas. */
const LO_GUARDADO = ['avisos', 'tramites', 'tutorias', 'calendario', 'homologaciones', 'carnet'];

/**
 * Pestañas como páginas una al lado de la otra: se pasa de Inicio a Mi
 * carrera (y así) deslizando el dedo a los costados, o tocando la barra.
 * Cómo se mueven está en components/Pestanas.
 */
export default function TabsLayout() {
  useTema();
  // Tablet en horizontal: las pestañas van en una barra a la izquierda.
  const { barraLateral } = useDisposicion();
  const { perfil } = useSesion();
  const quien = perfil?.id;
  useEffect(() => {
    if (!quien) return;
    // Después de lo primero que pide Inicio.
    const t = setTimeout(() => {
      void adelantarApuntes();
      void adelantarFinales().catch(() => {});
      // Lo que ya está guardado en el celular pasa a memoria: así esas pantallas se abren con su contenido puesto.
      LO_GUARDADO.forEach((clave) => { void leerCache(clave); });
    }, 1500);
    return () => clearTimeout(t);
  }, [quien]);
  // Abajo, la barra es una cápsula flotante: cada pantalla deja este hueco al final
  // para que lo último se pueda llevar por encima de ella.
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const hueco = barraLateral ? 0 : medidasCapsula(width, insets.bottom, CANTIDAD, insets.left, insets.right).hueco;
  return (
    <View
      style={{ flex: 1 }}
      onTouchEndCapture={() => { zonaHorizontal.activa = false; }}
      onTouchCancelCapture={() => { zonaHorizontal.activa = false; }}
    >
      <EnPestanas.Provider value>
      <HuecoBarraPestanas.Provider value={hueco}>
      <Pestanas
        barra={(props) => <BarraPestanas {...props} lateral={barraLateral} />}
        // Con la barra a la izquierda, las páginas ocupan el resto del ancho
        // (así cada una mide lo que debe) y la barra se dibuja en el margen.
        estilo={[{ backgroundColor: fondos.fondo }, barraLateral && { marginLeft: ANCHO_BARRA_LATERAL }]}
      >
        <Pestanas.Screen name="index" options={{ title: textoApp('pestana.inicio') }} />
        <Pestanas.Screen name="carrera" options={{ title: textoApp('pestana.carrera') }} />
        <Pestanas.Screen name="firma" options={{ title: textoApp('pestana.firma') }} />
        <Pestanas.Screen name="agenda" options={{ title: textoApp('pestana.agenda') }} />
        <Pestanas.Screen name="ceq" options={{ title: textoApp('pestana.ceq') }} />
      </Pestanas>
      </HuecoBarraPestanas.Provider>
      </EnPestanas.Provider>
      {/* Carteles que arma el CEQ desde el panel. */}
      <VentanasDelCeq />
    </View>
  );
}
