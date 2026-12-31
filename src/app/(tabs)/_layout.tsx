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
import { adelantar } from '../../datos/cache';
import { cargarCalendario } from '../../datos/calendario';
import { cargarAvisos, cargarSocio } from '../../datos/ceq';
import { cargarHomologaciones } from '../../datos/homologaciones';
import { cargarTramites } from '../../datos/tramites';
import { cargarPantallaTutorias } from '../../datos/tutorias';
import type { PorAdelantar } from '../../lib/adelantar';
import { textoApp } from '../../lib/ajustes-app';
import { medidasCapsula } from '../../lib/barra-flotante';
import { zonaHorizontal } from '../../lib/deslizar-pestanas';
import { fondos } from '../../tema';

/** Las que se ven en la barra, en orden. */
const CANTIDAD = 5;

/** Lo que muestran las pantallas que se abren desde las pestañas, con la clave y la carga de cada una. */
const pantallasQueSeAbren = (uid: string): PorAdelantar => [
  ['tutorias', () => cargarPantallaTutorias(uid)],
  ['avisos', () => cargarAvisos(50)],
  ['carnet', () => cargarSocio(uid)],
  ['tramites', cargarTramites],
  ['calendario', () => cargarCalendario()],
  ['homologaciones', cargarHomologaciones],
];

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
      void adelantar(pantallasQueSeAbren(quien));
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
