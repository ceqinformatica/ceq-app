import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SystemUI from 'expo-system-ui';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, Appearance, Easing, Platform, StyleSheet, View, useColorScheme } from 'react-native';
import { movimientoReducido } from '../components/movimiento';
import { crearCambioDeTema } from '../lib/cambio-tema';
import { ES_PREVIA } from '../lib/es-previa';
import { borrarFoto, sacarFotoDe } from '../components/foto-pantalla';
import { fijarEsquema, fondos, type Esquema } from '../tema';

/** Lo que elige la persona en Perfil: seguir al celular o forzar un tema. */
export type PreferenciaTema = 'sistema' | 'claro' | 'oscuro';

const CLAVE = 'ceq.tema';

type ValorTema = {
  esquema: Esquema;
  oscuro: boolean;
  preferencia: PreferenciaTema;
  cambiarPreferencia: (p: PreferenciaTema) => void;
  /** Las pantallas de acceso y bloqueo van siempre en claro (como la maqueta aprobada). */
  fijarSoloClaro: (activo: boolean) => void;
};

const TemaContexto = createContext<ValorTema>({
  esquema: 'claro',
  oscuro: false,
  preferencia: 'sistema',
  cambiarPreferencia: () => {},
  fijarSoloClaro: () => {},
});

/** Aparte del tema: al tocar el interruptor se vuelve a dibujar solo él, no todas las pantallas. */
const InterruptorContexto = createContext(false);

function esPreferencia(v: unknown): v is PreferenciaTema {
  return v === 'sistema' || v === 'claro' || v === 'oscuro';
}

/** Lee la preferencia guardada; mientras tanto no dibuja nada (es instantáneo). */
export function useCargarPreferenciaTema() {
  const [lista, setLista] = useState(false);
  const [inicial, setInicial] = useState<PreferenciaTema>('sistema');
  useEffect(() => {
    AsyncStorage.getItem(CLAVE)
      .then((v) => { if (esPreferencia(v)) setInicial(v); })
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
export function TemaProvider({ inicial = 'sistema', children }: { inicial?: PreferenciaTema; children: ReactNode }) {
  const [preferencia, setPreferencia] = useState<PreferenciaTema>(inicial);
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

  const [soloClaro, setSoloClaro] = useState(false);
  const elegido: Esquema = preferencia === 'sistema' ? (sistema === 'dark' ? 'oscuro' : 'claro') : preferencia;
  const esquema: Esquema = soloClaro ? 'claro' : elegido;
  // Se fija durante el render para que los hijos ya se dibujen con el tema nuevo.
  fijarEsquema(esquema);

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
      if (!ES_PREVIA) AsyncStorage.setItem(CLAVE, p).catch(() => {});
    },
  }));

  useEffect(() => {
    // Color de la ventana detrás de la app (se ve al rotar o abrir el teclado).
    SystemUI.setBackgroundColorAsync(fondos.fondo).catch(() => {});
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

  const fijarSoloClaro = useCallback((activo: boolean) => setSoloClaro(activo), []);

  const valor = useMemo(
    () => ({ esquema, oscuro: esquema === 'oscuro', preferencia, cambiarPreferencia, fijarSoloClaro }),
    [esquema, preferencia, cambiarPreferencia, fijarSoloClaro],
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
