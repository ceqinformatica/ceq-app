import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SystemUI from 'expo-system-ui';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, Appearance, Easing, Platform, StyleSheet, View, useColorScheme } from 'react-native';
import { movimientoReducido } from '../components/movimiento';
import { crearCambioDeTema } from '../lib/cambio-tema';
import { ES_PREVIA } from '../lib/es-previa';
import { anotarPrimeraImagen, pintarBotonesDelCelular } from '../lib/primera-imagen';
import { alAbrir, CLAVE_AL_ABRIR, CLAVE_TEMA, esPreferencia, esquemaDe, preferenciaGuardada, vaSiempreEnClaro, type PreferenciaTema } from '../lib/tema-al-abrir';
import { borrarFoto, sacarFotoDe } from '../components/foto-pantalla';
import { fijarEsquema, fondos, type Esquema } from '../tema';

type ValorTema = {
  esquema: Esquema;
  oscuro: boolean;
  preferencia: PreferenciaTema;
  cambiarPreferencia: (p: PreferenciaTema) => void;
  /** Lo que se sabe de la sesión: el acceso va siempre en claro. Todo lo demás, la carga y el bloqueo incluidos, como se eligió. */
  fijarSesion: (s: { cargando: boolean; haySesion: boolean }) => void;
};

const TemaContexto = createContext<ValorTema>({
  esquema: 'claro',
  oscuro: false,
  preferencia: 'claro',
  cambiarPreferencia: () => {},
  fijarSesion: () => {},
});

/** Aparte del tema: al tocar el interruptor se vuelve a dibujar solo él, no todas las pantallas. */
const InterruptorContexto = createContext(false);

/** Lo guardado: qué modo se eligió y con cuál se anotó que había que abrir. */
type TemaGuardado = { preferencia: PreferenciaTema; anotado: PreferenciaTema };

const SIN_GUARDAR: TemaGuardado = { preferencia: preferenciaGuardada(null, Platform.OS === 'web'), anotado: 'claro' };

/** Lee lo guardado; mientras tanto no dibuja nada (es instantáneo). */
export function useCargarPreferenciaTema() {
  const [lista, setLista] = useState(false);
  const [inicial, setInicial] = useState(SIN_GUARDAR);
  useEffect(() => {
    Promise.all([AsyncStorage.getItem(CLAVE_TEMA), AsyncStorage.getItem(CLAVE_AL_ABRIR)])
      .then(([p, a]) => setInicial({ preferencia: preferenciaGuardada(p, Platform.OS === 'web'), anotado: esPreferencia(a) ? a : 'claro' }))
      .catch(() => {})
      .finally(() => setLista(true));
  }, []);
  return { lista, inicial };
}

/**
 * Decide el tema (sistema, claro u oscuro), lo fija para `colores`/`fondos`
 * antes de dibujar a los hijos y avisa a las pantallas (que llaman useTema)
 * para que se vuelvan a dibujar.
 */
export function TemaProvider({ inicial = SIN_GUARDAR, children }: { inicial?: TemaGuardado; children: ReactNode }) {
  const [preferencia, setPreferencia] = useState<PreferenciaTema>(inicial.preferencia);
  const sistema = useColorScheme();

  // Los componentes nativos (selector de fecha, alertas, teclado) siguen al
  // tema elegido. En web no hay forma de forzarlo: solo cambian los colores.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    try {
      Appearance.setColorScheme(preferencia === 'sistema' ? 'unspecified' : preferencia === 'oscuro' ? 'dark' : 'light');
    } catch {
      // Versión de React Native sin soporte: se ignora.
    }
  }, [preferencia]);

  const [cargando, setCargando] = useState(true);
  const [haySesion, setHaySesion] = useState(false);
  const esquema = esquemaDe(preferencia, sistema === 'dark', vaSiempreEnClaro({ cargando, haySesion, anotado: inicial.anotado }));
  // Se fija durante el render para que los hijos ya se dibujen con el tema nuevo.
  fijarEsquema(esquema);

  // Para la próxima vez que se abra: la pantalla de carga sale así desde la primera imagen, que la pinta Android.
  const proxima = cargando ? null : alAbrir(haySesion, preferencia);
  useEffect(() => {
    // La vista previa del editor comparte almacenamiento con el editor: no anota nada.
    if (!proxima || ES_PREVIA) return;
    AsyncStorage.setItem(CLAVE_AL_ABRIR, proxima).catch(() => {});
    anotarPrimeraImagen(proxima);
  }, [proxima]);

  // Al elegir otro tema en Perfil, la pantalla de antes queda como una foto encima y se desvanece sobre la nueva.
  // (Antes se tapaba todo con un color liso: el contenido desaparecía un instante y parpadeaba.)
  const raiz = useRef<ComponentRef<typeof View>>(null);
  const [foto, setFoto] = useState<string | null>(null);
  const velo = useRef(new Animated.Value(0)).current;
  /** Lo que se acaba de tocar, mientras el tema todavía no cambió: el interruptor lo muestra desde el toque. */
  const [tocado, setTocado] = useState<PreferenciaTema | null>(null);
  const [cambio] = useState(() => crearCambioDeTema<PreferenciaTema>({
    sacar: () => sacarFotoDe(raiz),
    borrar: borrarFoto,
    mostrar: (uri) => {
      if (uri) velo.setValue(1);
      setFoto(uri);
    },
    aplicar: (p) => {
      setTocado(null);
      setPreferencia(p);
      // La vista previa del editor comparte almacenamiento con el editor: su tema no se guarda.
      if (!ES_PREVIA) AsyncStorage.setItem(CLAVE_TEMA, p).catch(() => {});
    },
  }));

  useEffect(() => {
    // Color de la ventana detrás de la app (se ve al rotar o abrir el teclado).
    SystemUI.setBackgroundColorAsync(fondos.fondo).catch(() => {});
    pintarBotonesDelCelular(esquema === 'oscuro');
  }, [esquema]);

  const cambiarPreferencia = useCallback((p: PreferenciaTema) => {
    setTocado(p);
    cambio.pedir(p, p === esquema || movimientoReducido());
  }, [cambio, esquema]);

  /** La foto ya se ve: recién ahí se cambia el tema debajo y se la desvanece. */
  const fotoLista = (uri: string) => {
    if (!cambio.lista(uri)) return;
    requestAnimationFrame(() => {
      Animated.timing(velo, { toValue: 0, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: Platform.OS !== 'web' }).start(() => cambio.quitar(uri));
    });
  };

  const fijarSesion = useCallback((s: { cargando: boolean; haySesion: boolean }) => {
    setCargando(s.cargando);
    setHaySesion(s.haySesion);
  }, []);

  const valor = useMemo(
    () => ({ esquema, oscuro: esquema === 'oscuro', preferencia, cambiarPreferencia, fijarSesion }),
    [esquema, preferencia, cambiarPreferencia, fijarSesion],
  );
  // "El del celular" no se sabe cuál es hasta que se aplica: mientras tanto queda el que estaba.
  const interruptor = tocado === null || tocado === 'sistema' ? valor.oscuro : tocado === 'oscuro';
  return (
    <TemaContexto.Provider value={valor}>
      <InterruptorContexto.Provider value={interruptor}>
        <View ref={raiz} collapsable={false} style={{ flex: 1, backgroundColor: fondos.fondo }}>
          {children}
          {foto ? (
            <Animated.Image
              source={{ uri: foto }}
              fadeDuration={0}
              onLoad={() => fotoLista(foto)}
              onError={() => cambio.fallo(foto)}
              accessible={false}
              style={[StyleSheet.absoluteFill, { opacity: velo }]}
            />
          ) : null}
        </View>
      </InterruptorContexto.Provider>
    </TemaContexto.Provider>
  );
}

/**
 * Tema activo. Cada pantalla lo llama (aunque no use el resultado) para
 * volver a dibujarse cuando cambia el tema.
 */
export function useTema() {
  return useContext(TemaContexto);
}

/** Cómo va el interruptor de Modo oscuro: lo elegido desde el toque, aunque el tema cambie un instante después. */
export const useInterruptorOscuro = () => useContext(InterruptorContexto);
