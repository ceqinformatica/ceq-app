import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SystemUI from 'expo-system-ui';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, Appearance, Easing, Platform, StyleSheet, View, useColorScheme } from 'react-native';
import { movimientoReducido } from '../components/movimiento';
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
  const pendiente = useRef<PreferenciaTema | null>(null);
  const quitarFoto = useCallback((uri: string) => {
    // Si mientras tanto se eligió otro tema, la que está puesta es otra.
    setFoto((f) => (f === uri ? null : f));
    borrarFoto(uri);
  }, []);

  useEffect(() => {
    // Color de la ventana detrás de la app (se ve al rotar o abrir el teclado).
    SystemUI.setBackgroundColorAsync(fondos.fondo).catch(() => {});
  }, [esquema]);

  const aplicar = useCallback((p: PreferenciaTema) => {
    pendiente.current = null;
    setPreferencia(p);
    // La vista previa del editor comparte almacenamiento con el editor: su tema no se guarda.
    if (!ES_PREVIA) AsyncStorage.setItem(CLAVE, p).catch(() => {});
  }, []);

  const cambiarPreferencia = useCallback((p: PreferenciaTema) => {
    const yaHay = pendiente.current !== null;
    pendiente.current = p;
    if (yaHay) return;
    if (p === esquema || movimientoReducido()) { aplicar(p); return; }
    // Si la foto tarda o falla, se cambia igual, de una.
    let resuelto = false;
    const sinFoto = () => { if (!resuelto) { resuelto = true; aplicar(pendiente.current ?? p); } };
    const limite = setTimeout(sinFoto, 400);
    sacarFotoDe(raiz).then(
      (uri) => {
        clearTimeout(limite);
        if (resuelto) { borrarFoto(uri); return; }
        resuelto = true;
        velo.setValue(1);
        setFoto(uri);
      },
      () => { clearTimeout(limite); sinFoto(); },
    );
  }, [aplicar, esquema, velo]);

  /** La foto ya se ve: recién ahí se cambia el tema debajo y se la desvanece. */
  const fotoLista = (uri: string) => {
    if (pendiente.current) aplicar(pendiente.current);
    requestAnimationFrame(() => {
      Animated.timing(velo, { toValue: 0, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: Platform.OS !== 'web' }).start(() => quitarFoto(uri));
    });
  };

  const fijarSoloClaro = useCallback((activo: boolean) => setSoloClaro(activo), []);

  const valor = useMemo(
    () => ({ esquema, oscuro: esquema === 'oscuro', preferencia, cambiarPreferencia, fijarSoloClaro }),
    [esquema, preferencia, cambiarPreferencia, fijarSoloClaro],
  );
  return (
    <TemaContexto.Provider value={valor}>
      <View ref={raiz} collapsable={false} style={{ flex: 1, backgroundColor: fondos.fondo }}>
        {children}
        {foto ? (
          <Animated.Image
            source={{ uri: foto }}
            fadeDuration={0}
            onLoad={() => fotoLista(foto)}
            onError={() => { if (pendiente.current) aplicar(pendiente.current); quitarFoto(foto); }}
            accessible={false}
            style={[StyleSheet.absoluteFill, { opacity: velo }]}
          />
        ) : null}
      </View>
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
