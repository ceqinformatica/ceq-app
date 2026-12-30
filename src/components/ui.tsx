import { ZONA_HORIZONTAL } from '../lib/deslizar-pestanas';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { Children, isValidElement, useCallback, useContext, useEffect, useRef, useState, type ComponentProps, type ComponentRef, type ReactNode, type Ref } from 'react';
import {
  ActivityIndicator, Animated, Image, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text,
  TextInput, useWindowDimensions, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTema } from '../context/TemaProvider';
import { useDisposicion } from './disposicion';
import { EnPestanas, useHuecoBarraPestanas } from './BarraPestanas';
import { usePathname } from 'expo-router';
import { funcionActiva } from '../lib/ajustes-app';
import { useHuecoTeclado } from '../lib/app-web';
import { IconoCurie } from './IconoCurie';
import { ObjetivoRecorrido } from './ObjetivoRecorrido';
import { ALTO_BOTON_CURIE, mostrarBotonCurie } from '../lib/curie';
import { DURACION_FUNDIDO, ESPERA_CARGANDO } from '../lib/transiciones';
import { Aparecer, Cascada, Entrando, Fuera, NumeroAnimado, Parte, PressableAnimado, Suelo, TituloParte, useAparecer, useParte, useReducido, usePresion, vibrar } from './movimiento';
import { ConNombre, EnVentana, useToque } from './toque';
import { abrirPantalla, CuerpoQueSube, Llega, TituloQueLlega } from './Transformacion';
import { useHoja } from './uso-hoja';
import { colores, crearEstilos, espacio, fondos, fuentes, radio, sombras, texto } from '../tema';
import { Cambia, Despliega } from './cambio';

/**
 * Deja lugar al teclado para que no tape lo que se escribe.
 *
 * - iOS: KeyboardAvoidingView con padding (la ventana nunca se achica sola).
 * - Android: la app va de borde a borde y, según la versión y si es un Modal,
 *   la ventana puede achicarse sola o no. En vez de adivinar, se mide cuánto
 *   del contenedor queda realmente debajo del teclado y solo eso se rellena:
 *   si la ventana ya se achicó, el hueco da 0 y no se evita dos veces.
 * - Web para estudiantes: la app sigue a lo que se ve (ver prepararAppWeb); en una hoja se rellena lo que tapa.
 * - Editor web: nada.
 */
export function EvitaTeclado({ children, estilo }: { children: ReactNode; estilo?: ViewStyle }) {
  if (Platform.OS === 'ios') return <KeyboardAvoidingView behavior="padding" style={[{ flex: 1 }, estilo]}>{children}</KeyboardAvoidingView>;
  if (Platform.OS === 'android') return <HuecoTecladoAndroid estilo={estilo}>{children}</HuecoTecladoAndroid>;
  return <HuecoTecladoWeb estilo={estilo}>{children}</HuecoTecladoWeb>;
}

function HuecoTecladoWeb({ children, estilo }: { children: ReactNode; estilo?: ViewStyle }) {
  const hueco = useHuecoTeclado();
  const caja = useRef<ComponentRef<typeof View>>(null);
  // Adentro de la app no hace falta: toda ella se achica con el teclado.
  const aparte = hueco > 0 && !(caja.current as unknown as HTMLElement | null)?.closest('#root');
  return <View ref={caja} style={[{ flex: 1 }, estilo, aparte && { paddingBottom: hueco }]}>{children}</View>;
}

function HuecoTecladoAndroid({ children, estilo }: { children: ReactNode; estilo?: ViewStyle }) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const arribaTeclado = useRef<number | null>(null);
  const [hueco, setHueco] = useState(0);
  const medir = useCallback(() => {
    const tope = arribaTeclado.current;
    if (tope == null) {
      setHueco(0);
      return;
    }
    ref.current?.measureInWindow((_x: number, y: number, _w: number, alto: number) => {
      if (alto > 0) setHueco(Math.max(0, Math.round(y + alto - tope)));
    });
  }, []);
  useEffect(() => {
    const mostrar = Keyboard.addListener('keyboardDidShow', (e) => {
      arribaTeclado.current = e.endCoordinates.screenY;
      medir();
      setTimeout(medir, 120); // por si la ventana se achica un instante después
    });
    const ocultar = Keyboard.addListener('keyboardDidHide', () => {
      arribaTeclado.current = null;
      setHueco(0);
    });
    return () => {
      mostrar.remove();
      ocultar.remove();
    };
  }, [medir]);
  return (
    <View ref={ref} onLayout={medir} style={[{ flex: 1 }, estilo, { paddingBottom: hueco }]}>
      {children}
    </View>
  );
}

export const logoCeq = require('../../assets/logo-ceq.png');
export type NombreIcono = ComponentProps<typeof Ionicons>['name'];

/* ------------------------------------------------------------------ */
/* Estructura de pantalla                                              */
/* ------------------------------------------------------------------ */

/**
 * Contenedor de cada pantalla. Con una `CabeceraMarca`, la barra "Portal FCQ"
 * queda fija arriba y el título se desplaza con el contenido.
 */
export function Pantalla({ children, scroll = true, estilo, cabecera, refrescando, onRefrescar, refScroll, onDesplazar, superpuesto, sinFranja, primeroFijo }: {
  children: ReactNode; scroll?: boolean; estilo?: ViewStyle; cabecera?: ReactNode;
  /** Pantallas que no llevan BarraSuperior: el borde de arriba queda del color del fondo. */
  sinFranja?: boolean;
  /** El primer hijo hace de BarraSuperior aunque venga envuelto en otra vista (Curie). */
  primeroFijo?: boolean;
  /** Se llama mientras se desplaza la pantalla (cada ~50 ms). */
  onDesplazar?: () => void;
  /** Algo que queda fijo arriba del contenido que se desplaza (por ejemplo, los días de la semana). */
  superpuesto?: ReactNode;
  refrescando?: boolean; onRefrescar?: () => void;
  /** Para desplazar la pantalla por código (por ejemplo, ir directo a un apartado). */
  refScroll?: Ref<ComponentRef<typeof ScrollView>>;
}) {
  const { anchoMaximo } = useDisposicion();
  // El alto de la barra de estado sale del proveedor raíz (ya conocido al montar), no de la propia pantalla:
  // así no hay un salto hacia arriba mientras la pantalla entra.
  const { top: altoEstado } = useSafeAreaInsets();
  // En las pestañas, la cápsula flotante va encima del contenido: se deja su hueco al final.
  const huecoBarra = useHuecoBarraPestanas();
  const ancho = anchoMaximo ? { width: '100%' as const, maxWidth: anchoMaximo, alignSelf: 'center' as const } : null;
  // El acceso flotante a Curie queda encima del final de la pantalla: se deja su alto para poder llevar lo último por encima.
  // Cuenta la ruta con la que se abrió: si no, al abrir otra encima cambiaba el alto de esta, todavía a la vista.
  const [ruta] = useState(usePathname());
  const enPestanas = useContext(EnPestanas);
  const conBoton = scroll && !enPestanas && mostrarBotonCurie(ruta) && funcionActiva('asistente');
  const extraBoton = conBoton ? ALTO_BOTON_CURIE : 0;
  const finalLibre = huecoBarra > 0 ? { paddingBottom: huecoBarra + (scroll ? espacio.xl : espacio.s) + extraBoton } : conBoton ? { paddingBottom: espacio.xxxl + espacio.xl + extraBoton } : null;
  // Al cambiar de pestaña, el contenido se recoge hacia abajo y el de la otra sube a su lugar.
  const recogido = useContext(Fuera);
  const seRecoge = enPestanas && recogido ? {
    opacity: recogido.interpolate({ inputRange: [0, 0.85, 1], outputRange: [1, 0, 0] }),
    transform: [{ translateY: recogido.interpolate({ inputRange: [0, 1], outputRange: [0, 72] }) }],
  } : null;
  const suelo = useRef<ComponentRef<typeof View>>(null);
  // Una pantalla que se abrió creciendo: la franja ya está puesta y lo de abajo sube. Los hijos de Children.toArray
  // guardan su lugar, así que nada se vuelve a montar entre "Cargando" y el contenido.
  let hijos = children;
  if (!enPestanas && recogido) {
    const lista = Children.toArray(children);
    const barraArriba = !cabecera && (primeroFijo || (isValidElement(lista[0]) && lista[0].type === BarraSuperior));
    const solape = isValidElement<{ compacta?: boolean }>(cabecera) && cabecera.type === CabeceraMarca ? (cabecera.props.compacta ? 24 : 48) : barraArriba ? 20 : 0;
    hijos = (
      <>
        {barraArriba ? lista[0] : null}
        <CuerpoQueSube solape={solape} llena={!scroll}>{barraArriba ? lista.slice(1) : lista}</CuerpoQueSube>
      </>
    );
  }
  // Se funde como una sola imagen: si no, a través de cada tarjeta semitransparente se le ve la sombra.
  const contenido = (
    <Animated.View
      ref={suelo}
      needsOffscreenAlphaCompositing={!!seRecoge}
      // Esa imagen se corta en el borde: el de arriba se estira sobre la cabecera, donde empiezan las primeras tarjetas, sin taparle los toques.
      pointerEvents={seRecoge && cabecera ? 'box-none' : 'auto'}
      style={[s.contenido, ancho, cabecera ? seRecoge ? { paddingTop: 48, marginTop: -48 } : { paddingTop: 0 } : null, estilo, finalLibre, seRecoge]}
    >
      <Suelo.Provider value={suelo}>{hijos}</Suelo.Provider>
    </Animated.View>
  );
  // Con CabeceraMarca, la barra "Portal FCQ" queda fija arriba y el resto se desplaza.
  const marca = isValidElement<ComponentProps<typeof CabeceraMarca>>(cabecera) && cabecera.type === CabeceraMarca ? cabecera.props : null;
  const barra = marca ? <BarraPortal derecha={marca.derecha} sinPerfil={marca.sinPerfil} /> : null;
  const refresh = onRefrescar ? (
    <RefreshControl refreshing={Boolean(refrescando)} onRefresh={onRefrescar} tintColor={colores.marino} colors={[colores.marino]} />
  ) : undefined;
  const cuerpo = scroll ? (
    <ScrollView
      ref={refScroll}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      refreshControl={refresh}
      showsVerticalScrollIndicator={false}
      onScroll={onDesplazar}
      // Al soltar o al frenar se mira una vez más: con el límite de eventos, el último puede no llegar.
      onScrollEndDrag={onDesplazar}
      onMomentumScrollEnd={onDesplazar}
      scrollEventThrottle={onDesplazar ? 48 : undefined}
    >
      {cabecera}
      {contenido}
    </ScrollView>
  ) : (
    <>
      {cabecera}
      {contenido}
    </>
  );
  return (
    <Entrando>
    <EvitaTeclado estilo={s.pantalla}>
    <SafeAreaView style={s.pantalla} edges={marca || !sinFranja ? ['left', 'right'] : ['top', 'left', 'right']}>
      {barra}
      {/* Sin BarraPortal, la barra de estado toma el color de la franja de BarraSuperior, de borde a borde. */}
      {!marca && !sinFranja ? <View style={{ height: altoEstado, backgroundColor: fondos.franja }} /> : null}

      {/* Sin fundido de la pantalla entera: mientras entra, una pantalla semitransparente dejaba ver la anterior detrás. */}
      <View style={{ flex: 1, backgroundColor: fondos.fondo }}>
        {cuerpo}
        {superpuesto ? (
          <View pointerEvents="box-none" style={{ position: 'absolute', top: 0, left: 0, right: 0 }}>
            {/* El relleno va adentro del ancho máximo, igual que el contenido: en tablet queda alineado. */}
            <Parte estilo={[{ paddingHorizontal: espacio.l }, ancho]}>{superpuesto}</Parte>
          </View>
        ) : null}
      </View>
    </SafeAreaView>
    </EvitaTeclado>
    </Entrando>
  );
}

const Fija = ({ children, estilo }: { children: ReactNode; estilo?: StyleProp<ViewStyle> }) => <View style={estilo}>{children}</View>;

/**
 * Barra superior "Portal FCQ": logo, nombre y botones (perfil y los de cada pantalla).
 * Pantalla la deja fija arriba cuando la pantalla usa CabeceraMarca.
 */
export function BarraPortal({ derecha, sinPerfil }: { derecha?: ReactNode; sinPerfil?: boolean }) {
  // Por dónde está la barra y no por la ruta abierta: si no, el ícono de Curie desaparecía de la pestaña al empezar a salir.
  const asistente = useContext(EnPestanas) && funcionActiva('asistente');
  // En las pestañas la barra queda quieta; en una pantalla que se abrió creciendo llega con lo demás.
  const CajaBarra = useContext(Llega) ? Parte : Fija;
  const curie = useToque();
  const insets = useSafeAreaInsets();
  const { anchoMaximo } = useDisposicion();
  const { oscuro } = useTema();
  useBarraEstado('dark');
  const ancho = anchoMaximo ? { width: '100%' as const, maxWidth: anchoMaximo, alignSelf: 'center' as const } : null;
  return (
    <View style={s.cabecera}>
      <CajaBarra estilo={[s.cabeceraBarra, { paddingTop: insets.top + espacio.s }, ancho]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.s, flexShrink: 1 }}>
          <View style={s.cabeceraLogo}>
            <Image source={logoCeq} style={{ width: 34, height: 34, tintColor: oscuro ? colores.marinoOscuro : undefined }} accessibilityLabel="Logo del CEQ" />
          </View>
          <Text style={s.cabeceraMarca} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>Portal FCQ</Text>
          {!derecha && <Text style={s.cabeceraMarcaSub} numberOfLines={1}>- UNA</Text>}
        </View>
        {derecha || !sinPerfil ? (
          <View style={s.cabeceraAcciones}>
            {asistente && <ObjetivoRecorrido id="curie"><Pressable ref={curie.toque.caja} accessibilityLabel="Preguntale a Curie" accessibilityRole="button" onPress={() => curie.tocar(() => abrirPantalla('/asistente'))} style={({ pressed }) => ({ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
              <IconoCurie tamano={30} />
            </Pressable></ObjetivoRecorrido>}
            {derecha}
            {derecha && !sinPerfil ? <View style={s.cabeceraSeparador} /> : null}
            {!sinPerfil ? <ObjetivoRecorrido id="perfil"><BotonIcono icono="person-circle" etiqueta="Abrir mi perfil" plano tamano={30} onPress={() => abrirPantalla('/perfil')} /></ObjetivoRecorrido> : null}
          </View>
        ) : null}
      </CajaBarra>
    </View>
  );
}

/**
 * Título grande de cada pantalla, sobre el fondo claro con la burbuja.
 * `derecha` y `sinPerfil` van a la barra "Portal FCQ" (que Pantalla deja fija arriba).
 */
export function CabeceraMarca({ titulo, sub, children, compacta, sinConexion }: {
  titulo?: string; sub?: string; derecha?: ReactNode; children?: ReactNode; compacta?: boolean;
  /** Texto del aviso "Sin conexión" (se muestra lo guardado). */
  sinConexion?: string | null;
  /** Oculta el botón de perfil (pantallas sin sesión, como el alta, o el propio perfil). */
  sinPerfil?: boolean;
}) {
  const llega = useContext(Llega);
  const { anchoMaximo } = useDisposicion();
  const ancho = anchoMaximo ? { width: '100%' as const, maxWidth: anchoMaximo, alignSelf: 'center' as const } : null;
  return (
    <View style={{ backgroundColor: fondos.franja }}>
      <View style={[s.cabeceraCuerpo, { paddingBottom: compacta ? 16 : 20 }]}>
        <View style={ancho}>
          {titulo ? llega ? <TituloQueLlega lugar="marca" estilo={s.cabeceraTitulo}>{titulo}</TituloQueLlega> : <TituloParte estilo={s.cabeceraTitulo}>{titulo}</TituloParte> : null}
          <Parte>
          <Aparecer distancia={10}>
            <Cambia clave={sub} justo>{sub ? <Text style={s.cabeceraSub}>{sub}</Text> : null}</Cambia>
            {children}
          </Aparecer>
          </Parte>
          {sinConexion ? (
            <View style={s.pildoraSinConexion} accessibilityRole="alert" accessibilityLiveRegion="polite">
              <Ionicons name="cloud-offline-outline" size={15} color={colores.marino} />
              <Text style={s.pildoraSinConexionTexto}>{sinConexion}</Text>
            </View>
          ) : null}
        </View>
      </View>
      <View pointerEvents="none" style={[s.inicioHoja, { height: compacta ? 24 : 48 }]} />
    </View>
  );
}

/**
 * Íconos de la barra de estado claros u oscuros según la pantalla enfocada.
 * 'dark' significa "sobre fondo claro": en el modo oscuro el fondo es oscuro
 * y los íconos van claros.
 */
export function useBarraEstado(estilo: 'light' | 'dark') {
  const { oscuro } = useTema();
  const efectivo = oscuro ? 'light' : estilo;
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle(efectivo, true);
    }, [efectivo]),
  );
}

/** Barra superior clara: logo hexagonal + "Portal FCQ" en marino. */
export function Encabezado({ derecha }: { derecha?: ReactNode }) {
  return (
    <View style={s.encabezado}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.s }}>
        <Image source={logoCeq} style={{ width: 36, height: 36 }} accessibilityLabel="Logo del CEQ" />
        <Text style={s.marca}>Portal FCQ</Text>
      </View>
      {derecha}
    </View>
  );
}

/** Barra de pantallas internas: volver + título. */
export function BarraSuperior({ titulo, onVolver, derecha, emblema, children }: { titulo: string; onVolver?: () => void; derecha?: ReactNode; /** Dibujo chico pegado al título (el de Curie). */ emblema?: ReactNode; /** Va debajo de la barra, dentro de la franja (nombre y estado de una materia). */ children?: ReactNode }) {
  useBarraEstado('dark');
  // En tablet el contenido tiene ancho máximo y queda centrado: la franja se estira hasta los bordes de la pantalla.
  const { width } = useWindowDimensions();
  const { anchoMaximo } = useDisposicion();
  const lateral = anchoMaximo ? Math.max(0, (width - anchoMaximo) / 2) : 0;
  return (
    <View style={{ marginHorizontal: -(espacio.l + lateral), marginTop: -espacio.l, backgroundColor: fondos.franja }}>
    <View style={[s.barraSuperior, { paddingHorizontal: espacio.l + lateral }]}>
      <Parte baja={-12}>{onVolver ? <BotonIcono icono="chevron-back" etiqueta="Volver" onPress={onVolver} /> : <View style={{ width: 40 }} />}</Parte>
      {emblema ? (
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espacio.s }}>
          <Parte baja={-12}>{emblema}</Parte>
          <TituloQueLlega lugar="barra" estilo={[s.barraTitulo, { flex: 0 }]} caja={{ flexShrink: 1 }} renglones={1}>{titulo}</TituloQueLlega>
        </View>
      ) : <TituloQueLlega lugar="barra" estilo={[s.barraTitulo, { flex: 0 }]} caja={{ flex: 1 }} renglones={1}>{titulo}</TituloQueLlega>}
      <Parte baja={-12}>{derecha ?? <View style={{ width: onVolver ? 44 : 40 }} />}</Parte>
    </View>
    {children ? <View style={{ paddingHorizontal: espacio.l + lateral + 4, paddingBottom: espacio.l }}>{children}</View> : null}
    <View style={[s.inicioHoja, { height: 20 }]} />
    </View>
  );
}

/** Título en mayúsculas, como los de la web ("CENTRO DE ESTUDIANTES"). */
export function Titulo({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <View style={{ marginBottom: espacio.l }}>
      <Text style={s.titulo} accessibilityRole="header">{children}</Text>
      {sub ? <Text style={s.sub}>{sub}</Text> : null}
    </View>
  );
}

/** Título de bloque, con un ícono opcional y una acción ("Ver todo ›") a la derecha. */
export function Seccion({ children, accion, estilo, icono }: { children: ReactNode; accion?: { texto: string; onPress: () => void }; estilo?: ViewStyle; icono?: NombreIcono }) {
  const { toque, tocar } = useToque(accion?.texto.replace(/^\+\s*/, '') ?? '', s.seccionBotonTexto.fontSize, true);
  return (
    <Cascada>
    <Aparecer estilo={[s.seccionFila, estilo]} distancia={8}>
      {icono ? <Ionicons name={icono} size={18} color={colores.marino} /> : null}
      <Text style={s.seccionTexto} accessibilityRole="header">{children}</Text>
      {accion && (
        <Pressable
          ref={toque.caja}
          onPress={() => tocar(accion.onPress)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={accion.texto.replace(/^\+\s*/, '')}
          style={({ pressed }) => [s.seccionBoton, pressed && { opacity: 0.6 }]}
        >
          {accion.texto.startsWith('+') && <Ionicons name="add" size={15} color={colores.marino} accessible={false} importantForAccessibility="no" />}
          <Text ref={toque.nombre} style={s.seccionBotonTexto}>{accion.texto.replace(/^\+\s*/, '')}</Text>
        </Pressable>
      )}
    </Aparecer>
    </Cascada>
  );
}

/* ------------------------------------------------------------------ */
/* Superficies                                                         */
/* ------------------------------------------------------------------ */

export function Tarjeta({ children, estilo, variante = 'blanca', onPress, etiqueta, retraso = 0 }: {
  children: ReactNode; estilo?: ViewStyle | ViewStyle[]; variante?: 'blanca' | 'celeste' | 'marino' | 'borde';
  onPress?: () => void; etiqueta?: string;
  /** ms antes de aparecer, para escalonar varias tarjetas. */
  retraso?: number;
}) {
  const { opacity, translateY } = useAparecer(retraso);
  const { escala, onPressIn, onPressOut } = usePresion(0.98);
  // Se corre y se angosta, pero no se funde por su cuenta: a una tarjeta semitransparente se le ve su propia sombra, gris.
  const parte = useParte();
  const base = [s.tarjeta, variantesTarjeta()[variante], estilo];
  const { toque, tocar } = useToque();
  // Lo de adentro entra con la tarjeta: si cada fila se fundía por su cuenta, se veía en dos tiempos.
  const contenido = <Entrando durante={retraso + DURACION_FUNDIDO}>{children}</Entrando>;
  if (!onPress) return <Animated.View onLayout={parte.onLayout} style={[...base, { opacity, transform: [{ translateY }, ...parte.transform] }]}>{contenido}</Animated.View>;
  return (
    <PressableAnimado
      ref={toque.caja}
      onPress={() => { vibrar(); tocar(onPress); }}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      onLayout={parte.onLayout}
      style={[...base, { opacity, transform: [{ translateY }, ...parte.transform, { scale: escala }] }]}
    >
      <ConNombre toque={toque}>{contenido}</ConNombre>
    </PressableAnimado>
  );
}

const variantesTarjeta = (): Record<string, ViewStyle> => ({
  blanca: { backgroundColor: fondos.superficieBlanca },
  celeste: { backgroundColor: fondos.tarjeta },
  marino: { backgroundColor: fondos.marino },
  borde: { backgroundColor: fondos.superficieBlanca },
});

/** El ícono de las filas: de contorno, en un cuadradito celeste claro. También para las tarjetas sueltas que van entre listas. */
export function IconoFila({ icono, color = colores.marino, fondo = fondos.tarjeta }: { icono: NombreIcono; color?: string; fondo?: string }) {
  return (
    <View style={[s.filaIcono, { backgroundColor: fondo }]}>
      <Ionicons name={icono} size={20} color={color} />
    </View>
  );
}

/**
 * Fila de lista al estilo de Ajustes de iOS: ícono en un cuadradito
 * celeste claro, textos, y la línea separadora empieza después del ícono.
 */
export function Fila({ icono, colorIcono, fondoIcono, titulo, detalle, derecha, onPress, ultima, abierta, etiqueta }: {
  icono?: NombreIcono; colorIcono?: string; fondoIcono?: string; titulo: string; detalle?: string;
  derecha?: ReactNode; onPress?: () => void; ultima?: boolean;
  /** Fila que despliega algo abajo: flecha arriba o abajo, y se anuncia si está abierta. */
  abierta?: boolean;
  /** Lo que lee el lector de pantalla, si el título solo no alcanza (por ejemplo, con la nota a la derecha). */
  etiqueta?: string;
}) {
  const { toque, tocar } = useToque(titulo, s.filaTitulo.fontSize);
  const cuerpo = (
    <>
      {icono && <IconoFila icono={icono} color={colorIcono} fondo={fondoIcono} />}
      <View style={[s.filaCuerpo, !ultima && s.filaLinea]}>
        <View style={{ flex: 1 }}>
          <Text ref={toque.nombre} style={s.filaTitulo} numberOfLines={2}>{titulo}</Text>
          {detalle ? <Text style={s.filaDetalle} numberOfLines={2}>{detalle}</Text> : null}
        </View>
        {derecha ?? (onPress ? <Ionicons name={abierta == null ? 'chevron-forward' : abierta ? 'chevron-up' : 'chevron-down'} size={16} color={colores.textoTenue} /> : null)}
      </View>
    </>
  );
  // Con cuadradito, una fila de un solo renglón necesita un poco más de alto para que no se junte con la de al lado.
  const estilo = icono ? [s.fila, s.filaConIcono] : s.fila;
  // Las filas que aparecen al cambiar algo (un interruptor, un filtro) entran con un fundido corto.
  if (!onPress) return <Aparecer distancia={0}><View style={estilo}>{cuerpo}</View></Aparecer>;
  return (
    <Aparecer distancia={0}>
      <Pressable ref={toque.caja} onPress={() => tocar(onPress)} accessibilityRole="button" accessibilityLabel={etiqueta ?? titulo} accessibilityState={abierta == null ? undefined : { expanded: abierta }} style={({ pressed }) => [estilo, pressed && { opacity: 0.55 }]}>
        {cuerpo}
      </Pressable>
    </Aparecer>
  );
}

/* ------------------------------------------------------------------ */
/* Controles                                                           */
/* ------------------------------------------------------------------ */

export function Boton({
  texto: etiqueta, onPress, variante = 'primario', cargando, deshabilitado, icono, compacto, estilo, expandido, etiquetaLector,
}: {
  texto: string; onPress: () => void; variante?: 'primario' | 'secundario' | 'suave' | 'peligro' | 'fantasma' | 'claro';
  /** Lo que lee el lector de pantalla si el texto cambia seguido (por ejemplo, una cuenta regresiva). */
  etiquetaLector?: string;
  cargando?: boolean; deshabilitado?: boolean; icono?: NombreIcono; compacto?: boolean; estilo?: ViewStyle;
  /** Para botones que pliegan/despliegan algo: lo anuncia el lector de pantalla. */
  expandido?: boolean;
}) {
  const inactivo = deshabilitado || cargando;
  const v = variantesBoton()[variante];
  const { escala, onPressIn, onPressOut } = usePresion(0.97);
  const [presionado, setPresionado] = useState(false);
  const { toque, tocar } = useToque(etiqueta, compacto ? 15 : s.botonTexto.fontSize, true);
  return (
    <PressableAnimado
      ref={toque.caja}
      accessibilityRole="button"
      accessibilityLabel={etiquetaLector ?? etiqueta}
      accessibilityState={{ disabled: inactivo, busy: cargando, expanded: expandido }}
      hitSlop={compacto ? 6 : undefined}
      onPress={() => { vibrar(); tocar(onPress); }}
      onPressIn={() => { setPresionado(true); onPressIn(); }}
      onPressOut={() => { setPresionado(false); onPressOut(); }}
      disabled={inactivo}
      style={[
        s.boton,
        compacto && s.botonCompacto,
        v.caja,
        presionado && v.presionado,
        { opacity: inactivo ? 0.5 : 1, transform: [{ scale: escala }] },
        estilo,
      ]}
    >
      {cargando ? (
        <ActivityIndicator color={v.color} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', maxWidth: '100%', gap: espacio.s }}>
          {icono && <Ionicons name={icono} size={compacto ? 17 : 19} color={v.color} />}
          <Text ref={toque.nombre} style={[s.botonTexto, { flexShrink: 1, textAlign: 'center' }, compacto && { fontSize: 15 }, { color: v.color }]}>{etiqueta}</Text>
        </View>
      )}
    </PressableAnimado>
  );
}

const variantesBoton = (): Record<string, { caja: ViewStyle; presionado: ViewStyle; color: string }> => ({
  primario: { caja: { backgroundColor: fondos.primario }, presionado: { opacity: 0.85 }, color: colores.blanco },
  // Botón "teñido" de iOS: relleno suave del color de marca, sin borde.
  secundario: { caja: { backgroundColor: fondos.tarjeta }, presionado: { opacity: 0.75 }, color: colores.marino },
  // Acción secundaria dentro de una ficha: cápsula celeste suave, visible sobre fondo blanco.
  suave: { caja: { backgroundColor: fondos.cielo }, presionado: { opacity: 0.75 }, color: colores.marino },
  peligro: { caja: { backgroundColor: fondos.rojoFondo }, presionado: { opacity: 0.75 }, color: colores.rojo },
  fantasma: { caja: { backgroundColor: 'transparent' }, presionado: { opacity: 0.5 }, color: colores.marino },
  claro: { caja: { backgroundColor: fondos.blanco }, presionado: { backgroundColor: colores.cielo }, color: colores.marinoFijo },
});

export function BotonIcono({ icono, etiqueta, onPress, claro, plano, tamano = 22, deshabilitado }: {
  icono: NombreIcono; etiqueta: string; onPress: () => void; claro?: boolean; deshabilitado?: boolean;
  /** Sin fondo, ícono marino (para la pastilla de la cabecera). */
  plano?: boolean; tamano?: number;
}) {
  const { toque, tocar } = useToque();
  return (
    <Pressable
      ref={toque.caja}
      onPress={() => tocar(onPress)}
      disabled={deshabilitado}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ disabled: !!deshabilitado }}
      hitSlop={6}
      style={({ pressed }) => [s.botonIcono, deshabilitado && { opacity: 0.3 }, plano ? null : claro ? { backgroundColor: 'rgba(255,255,255,0.18)' } : { backgroundColor: fondos.relleno }, pressed && { opacity: 0.5 }]}
    >
      <Ionicons name={icono} size={plano ? tamano : Math.min(tamano, 19)} color={claro && !plano ? colores.blanco : plano ? colores.marino : colores.textoSuave} />
    </Pressable>
  );
}

/** Botón flotante para agregar. */
export function BotonFlotante({ icono = 'add', etiqueta, onPress }: { icono?: NombreIcono; etiqueta: string; onPress: () => void }) {
  const { toque, tocar } = useToque(etiqueta, s.flotanteTexto.fontSize, true);
  return (
    <LugarFlotante>
      <Pressable ref={toque.caja} onPress={() => tocar(onPress)} accessibilityRole="button" accessibilityLabel={etiqueta} style={({ pressed }) => [s.flotante, pressed && { backgroundColor: fondos.marinoProfundo }]}>
        <Ionicons name={icono} size={22} color={colores.blanco} />
        <Text ref={toque.nombre} style={s.flotanteTexto}>{etiqueta}</Text>
      </Pressable>
    </LugarFlotante>
  );
}

/** Dónde va un botón flotante. Al cambiar de pestaña se achica y vuelve con un rebote chico, como el ícono del acceso. */
export function LugarFlotante({ children }: { children: ReactNode }) {
  const huecoBarra = useHuecoBarraPestanas();
  const fuera = useContext(Fuera);
  return (
    <Animated.View
      needsOffscreenAlphaCompositing={!!fuera}
      style={[s.flotanteLugar, huecoBarra > 0 && { bottom: huecoBarra }, fuera && {
        opacity: fuera.interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 0, 0] }),
        transform: [{ scale: fuera.interpolate({ inputRange: [0, 0.2, 1], outputRange: [1, 1.06, 0.6] }) }],
      }]}
    >
      {children}
    </Animated.View>
  );
}

export function Campo({ etiqueta, ayuda, error, estilo, limpiable, animar = true, ...props }: TextInputProps & {
  /** Para poner el cursor desde afuera (pasa directo al TextInput). */
  ref?: Ref<ComponentRef<typeof TextInput>>;
  etiqueta: string;
  ayuda?: string;
  /** Lo escrito no sirve: se muestra en rojo en lugar de la ayuda y se anuncia. */
  error?: string | null;
  estilo?: ViewStyle;
  /** Buscadores: una X a la derecha borra todo lo escrito de una vez. */
  limpiable?: boolean;
  /** false: aparece de una, sin fundido (campos que se vuelven a montar a propósito). */
  animar?: boolean;
}) {
  const [foco, setFoco] = useState(false);
  const conX = !!limpiable && !!props.value && !props.multiline;
  return (
    <Aparecer distancia={0} animar={animar} estilo={[{ marginBottom: espacio.m }, estilo]}>
      <Text style={s.etiqueta}>{etiqueta}</Text>
      <View>
        <TextInput
          accessibilityLabel={etiqueta}
          accessibilityHint={error ?? ayuda}
          placeholderTextColor={colores.textoTenue}
          style={[s.campo, foco && { borderColor: colores.marino }, !!error && { borderColor: colores.rojo }, props.multiline && { minHeight: 110, paddingTop: espacio.m, textAlignVertical: 'top' }, limpiable && { paddingRight: 44 }]}
          {...props}
          onFocus={(e) => { setFoco(true); props.onFocus?.(e); }}
          onBlur={(e) => { setFoco(false); props.onBlur?.(e); }}
        />
        {conX && (
          <Pressable
            onPress={() => props.onChangeText?.('')}
            accessibilityRole="button"
            accessibilityLabel="Borrar búsqueda"
            hitSlop={8}
            style={({ pressed }) => [s.campoBorrar, pressed && { opacity: 0.6 }]}
          >
            <Ionicons name="close-circle" size={22} color={colores.textoTenue} />
          </Pressable>
        )}
      </View>
      {error ? (
        <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.xs, marginTop: espacio.xs }}>
          <Ionicons name="alert-circle" size={15} color={colores.rojo} />
          <Text style={[s.filaDetalle, { color: colores.rojo, flex: 1 }]}>{error}</Text>
        </View>
      ) : ayuda ? <Text style={[s.filaDetalle, { marginTop: espacio.xs }]}>{ayuda}</Text> : null}
    </Aparecer>
  );
}

export function Opcion({ texto: t, detalle, elegida, onPress, icono }: { texto: string; detalle?: string; elegida: boolean; onPress: () => void; icono?: NombreIcono }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={detalle ? `${t}, ${detalle}` : t}
      accessibilityState={{ selected: elegida, checked: elegida }}
      onPress={onPress}
      style={({ pressed }) => [s.opcion, elegida && s.opcionElegida, pressed && { opacity: 0.85 }]}
    >
      {icono && <Ionicons name={icono} size={22} color={colores.marino} />}
      <View style={{ flex: 1 }}>
        <Text style={s.opcionTexto}>{t}</Text>
        {detalle ? <Text style={s.filaDetalle}>{detalle}</Text> : null}
      </View>
      <View style={[s.radio, elegida && { borderColor: colores.marino, backgroundColor: fondos.marino }]}>{elegida && <Ionicons name="checkmark" size={15} color={colores.blanco} />}</View>
    </Pressable>
  );
}

/** Pastilla seleccionable (filtros, días de la semana). */
export function Chip({ texto: t, elegido, onPress, icono, etiqueta }: {
  texto: string; elegido?: boolean; onPress?: () => void; icono?: NombreIcono;
  /** Lo que lee el lector de pantalla si el texto solo no alcanza (por ejemplo, de qué materia es). */
  etiqueta?: string;
}) {
  const { escala, onPressIn, onPressOut } = usePresion(0.94);
  return (
    <PressableAnimado
      onPress={onPress ? () => { vibrar(); onPress(); } : undefined}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityState={{ selected: elegido }}
      accessibilityLabel={etiqueta}
      style={[s.chip, { maxWidth: '100%' }, elegido && { backgroundColor: fondos.marino }, { transform: [{ scale: escala }] }]}
    >
      {icono && <Ionicons name={icono} size={14} color={elegido ? colores.blanco : colores.marino} />}
      <Text style={[s.chipTexto, { flexShrink: 1 }, elegido && { color: colores.blanco }]}>{t}</Text>
    </PressableAnimado>
  );
}

/** Etiqueta de estado, no interactiva. */
export function Insignia({ texto: t, color = colores.marino, fondo = fondos.tarjeta, icono }: { texto: string; color?: string; fondo?: string; icono?: NombreIcono }) {
  return (
    <View style={[s.insignia, { backgroundColor: fondo }]}>
      {icono && <Ionicons name={icono} size={12} color={color} />}
      <Text style={[s.insigniaTexto, { color }]}>{t}</Text>
    </View>
  );
}

/** Dónde está la lente de un Segmentado. */
export function useLente() {
  const [medidas, setMedidas] = useState<Record<string, { x: number; width: number }>>({});
  const posicion = useRef(new Animated.Value(0)).current;
  const anterior = useRef<number | undefined>(undefined);
  const mover = useCallback((destino: { x: number; width: number }, quieto: boolean) => {
    const salto = quieto || anterior.current !== destino.width;
    anterior.current = destino.width;
    if (salto) { posicion.setValue(destino.x); return; }
    Animated.spring(posicion, { toValue: destino.x, stiffness: 520, damping: 44, mass: 1, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [posicion]);
  return { medidas, setMedidas, posicion, mover };
}

/** Control segmentado (pestañas internas). */
export function Segmentado<T extends string>({ opciones, valor, onCambio, deshabilitadas, estilo, lente }: {
  opciones: { valor: T; texto: string }[]; valor: T; onCambio: (v: T) => void;
  /** Si al elegir se rearma la pantalla con el selector adentro: guarda por dónde iba (useLente). */
  lente?: ReturnType<typeof useLente>;
  /** Opciones que se ven pero no se pueden elegir (por ejemplo, el Recu solo va en el 1.er llamado). */
  deshabilitadas?: T[];
  estilo?: ViewStyle;
}) {
  // Medimos la opción real para respetar ancho, dirección y rotación del dispositivo.
  const propia = useLente();
  const { medidas, setMedidas, posicion, mover } = lente ?? propia;
  const destino = medidas[valor];
  const quieto = useReducido();
  useEffect(() => {
    if (destino) mover(destino, quieto);
  }, [destino, mover, quieto]);
  return (
    <View style={[s.segmentado, estilo]} accessibilityRole="tablist">
      {destino && <Animated.View pointerEvents="none" style={[s.segmentoActivo, {
        position: 'absolute', top: 2, bottom: 2, left: 0, width: destino.width, borderRadius: 22,
        transform: [{ translateX: posicion }],
      }]} />}
      {opciones.map((o) => {
        const activo = o.valor === valor;
        const apagada = !activo && !!deshabilitadas?.includes(o.valor);
        return (
          <Pressable key={o.valor} onLayout={({ nativeEvent: { layout: { x, width } } }) => {
            setMedidas(prev => prev[o.valor]?.x === x && prev[o.valor]?.width === width
              ? prev : { ...prev, [o.valor]: { x, width } });
          }} onPress={apagada ? undefined : () => onCambio(o.valor)} disabled={apagada} accessibilityRole="tab" accessibilityState={{ selected: activo, disabled: apagada }} style={({ pressed }) => [s.segmento, activo && !destino && s.segmentoActivo, apagada && { opacity: 0.45 }, pressed && { opacity: 0.65 }]}>
            <Text style={[s.segmentoTexto, activo && { color: colores.marino, fontFamily: fuentes.bold }]}>{o.texto}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Contador − n + (asistencia, cantidades). */
export function Contador({ valor, onCambio, min = 0, max = 999, etiqueta, deshabilitado }: { valor: number; onCambio: (n: number) => void; min?: number; max?: number; etiqueta: string; deshabilitado?: boolean }) {
  return (
    <View style={s.contador}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Restar ${etiqueta}`} accessibilityState={{ disabled: deshabilitado || valor <= min }} disabled={deshabilitado} onPress={() => onCambio(Math.max(min, valor - 1))} style={s.contadorBoton} hitSlop={6}>
        <Ionicons name="remove" size={18} color={colores.marino} />
      </Pressable>
      {/* El lector de pantalla anuncia el valor nuevo después de cada toque. */}
      <Text style={s.contadorValor} accessibilityLabel={`${etiqueta}: ${valor}`} accessibilityLiveRegion="polite">{valor}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`Sumar ${etiqueta}`} accessibilityState={{ disabled: deshabilitado || valor >= max }} disabled={deshabilitado} onPress={() => onCambio(Math.min(max, valor + 1))} style={s.contadorBoton} hitSlop={6}>
        <Ionicons name="add" size={18} color={colores.marino} />
      </Pressable>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Mensajes y estados                                                  */
/* ------------------------------------------------------------------ */

/**
 * Aviso dentro de una pantalla (error, información o éxito). Una ficha blanca
 * con el ícono en un círculo de color suave y el texto en el color normal:
 * se distingue sin pintar todo de rojo. `forma="linea"` es la versión sin
 * ficha, centrada, para debajo del teclado del PIN.
 */
type PropsMensaje = {
  texto: string | null;
  tipo?: 'error' | 'info' | 'exito';
  titulo?: string;
  forma?: 'tarjeta' | 'linea';
};
/** Si sale con la pantalla ya a la vista, se abre lugar de a poco: lo de abajo no salta. */
export function Mensaje(props: PropsMensaje) {
  return <Despliega abierto={!!props.texto} alMontar><CuerpoMensaje {...props} /></Despliega>;
}

function CuerpoMensaje({ texto: t, tipo = 'error', titulo, forma = 'tarjeta' }: PropsMensaje) {
  if (!t) return null;
  const estilos = {
    error: { color: colores.rojo, fondo: fondos.rojoFondo, icono: 'alert-circle' as NombreIcono },
    info: { color: colores.marino, fondo: fondos.cielo, icono: 'information-circle' as NombreIcono },
    exito: { color: colores.azul, fondo: fondos.verdeFondo, icono: 'checkmark-circle' as NombreIcono },
  }[tipo];
  const rol = tipo === 'error' ? 'alert' : 'text';
  if (forma === 'linea') {
    return (
      <View style={s.mensajeLinea} accessibilityRole={rol} accessibilityLiveRegion="polite">
        <Aparecer key={t} distancia={4}>
          <Text style={s.mensajeLineaTexto}>
            <Ionicons name={estilos.icono} size={15} color={estilos.color} />
            {`  ${titulo ? `${titulo} ` : ''}${t}`}
          </Text>
        </Aparecer>
      </View>
    );
  }
  return (
    <View style={s.mensaje} accessibilityRole={rol} accessibilityLiveRegion="polite">
      <Aparecer key={t} distancia={6} estilo={{ flex: 1, flexDirection: 'row', alignItems: titulo ? 'flex-start' : 'center', gap: espacio.m }}>
        <View style={[s.mensajeIcono, { backgroundColor: estilos.fondo }]}>
          <Ionicons name={estilos.icono} size={18} color={estilos.color} />
        </View>
        <View style={{ flex: 1, justifyContent: 'center' }}>
          {titulo ? <Text style={s.mensajeTitulo}>{titulo}</Text> : null}
          <Text style={[s.mensajeTexto, titulo ? { color: colores.textoSuave, fontFamily: fuentes.regular } : null]}>{t}</Text>
        </View>
      </Aparecer>
    </View>
  );
}

/** Aviso de que no hay internet y se ve lo último guardado. */
export function AvisoSinConexion({ texto: t }: { texto: string | null | undefined }) {
  return (
    <Despliega abierto={!!t} alMontar>
      <View style={[s.mensaje, { backgroundColor: fondos.tarjeta, marginTop: 0, marginBottom: espacio.m }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
        <Ionicons name="cloud-offline-outline" size={18} color={colores.marino} />
        <Text style={[s.mensajeTexto, { flex: 1, color: colores.marino }]}>{t}</Text>
      </View>
    </Despliega>
  );
}

export function EstadoVacio({ icono, titulo, texto: t, accion }: { icono: NombreIcono; titulo: string; texto?: string; accion?: { texto: string; onPress: () => void; cargando?: boolean } }) {
  return (
    <Aparecer estilo={s.vacio} distancia={8}>
      <View style={s.vacioIcono}>
        <Ionicons name={icono} size={40} color={colores.textoTenue} />
      </View>
      <Text style={s.vacioTitulo}>{titulo}</Text>
      {t ? <Text style={s.vacioTexto}>{t}</Text> : null}
      {accion && <Boton texto={accion.texto} onPress={accion.onPress} cargando={accion.cargando} variante="secundario" compacto estilo={{ marginTop: espacio.l, alignSelf: 'center' }} />}
    </Aparecer>
  );
}

/** Ruedita de carga. Espera un momento antes de mostrarse: si los datos llegan enseguida, no parpadea. */
export function Cargando({ texto: t }: { texto?: string }) {
  const [demora, setDemora] = useState(false);
  useEffect(() => {
    const espera = setTimeout(() => setDemora(true), ESPERA_CARGANDO);
    return () => clearTimeout(espera);
  }, []);
  // El lugar se reserva desde el principio: nada salta cuando aparece.
  return (
    <View style={{ paddingVertical: espacio.xxl, minHeight: espacio.xxl * 2 + 36 }}>
      {demora ? (
        <Aparecer estilo={{ alignItems: 'center', gap: espacio.m }} distancia={0}>
          <ActivityIndicator color={colores.textoTenue} size="large" />
          {t ? <Text style={s.filaDetalle}>{t}</Text> : null}
        </Aparecer>
      ) : null}
    </View>
  );
}

/** Bloque gris animable mientras cargan los datos. */
export function Esqueleto({ alto = 16, ancho = '100%', estilo }: { alto?: number; ancho?: number | `${number}%`; estilo?: ViewStyle }) {
  return <View style={[{ height: alto, width: ancho, borderRadius: radio.s, backgroundColor: fondos.lineaSuave }, estilo]} />;
}

export function Proximamente({ titulo, items }: { titulo: string; items: string[] }) {
  return (
    <Pantalla cabecera={<CabeceraMarca titulo={titulo} sub="Llega en la próxima versión" compacta />}>
      <Tarjeta estilo={{ marginTop: -espacio.l }}>
        {items.map((i) => (
          <View key={i} style={{ flexDirection: 'row', gap: espacio.s, marginBottom: espacio.s }}>
            <View style={s.punto} />
            <Text style={s.item}>{i}</Text>
          </View>
        ))}
      </Tarjeta>
    </Pantalla>
  );
}

/** Hoja inferior modal, para formularios cortos. */
export function Hoja({ visible, titulo, onCerrar, children, pie, paso }: { visible: boolean; titulo: string; onCerrar: () => void; children: ReactNode; /** Botón principal fijo abajo: no se corta ni se desplaza con el formulario. */ pie?: ReactNode; /** Si la misma hoja pasa a mostrar otra cosa, un nombre por paso: cada uno empieza desde arriba. */ paso?: string }) {
  const insets = useSafeAreaInsets();
  // En tablet (sobre todo en horizontal) la hoja es una ventana centrada:
  // pegada abajo y de 600 de ancho dejaba los costados sin oscurecer y,
  // con poca altura, el botón de enviar quedaba fuera de la pantalla.
  const { tablet } = useDisposicion();
  const { oscuro } = useTema();
  const { height } = useWindowDimensions();
  const centrada = tablet;
  const estiloHoja: ViewStyle = centrada
    ? { width: '92%', maxWidth: 640, alignSelf: 'center', borderRadius: radio.xl, flexShrink: 1, maxHeight: Math.max(320, height - insets.top - insets.bottom - espacio.xl * 2), paddingBottom: espacio.l }
    : { paddingBottom: insets.bottom + espacio.l };
  // El velo se funde y la hoja sube sola (con animationType="slide" subía también el velo oscuro, como una cortina).
  const { montado, progreso, partes, alto, medir, handlers } = useHoja(visible, centrada, onCerrar);
  // Mientras baja, se sigue viendo lo último que tenía (quien la usa suele vaciar su estado al cerrar).
  const ultimo = useRef({ titulo, children, pie });
  if (visible) ultimo.current = { titulo, children, pie };
  const mostrado = visible ? { titulo, children, pie } : ultimo.current;
  const opacidad = progreso.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  // Al subir se termina de estirar a lo ancho, y lo de adentro llega por partes.
  const movimiento = centrada
    ? { opacity: opacidad, transform: [{ scale: progreso.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }] }
    : { transform: [
        { translateY: progreso.interpolate({ inputRange: [0, 1], outputRange: [alto || height, 0] }) },
        { scaleX: partes.interpolate({ inputRange: [0, 0.35, 1], outputRange: [1, 1.012, 0.88] }) },
      ],
      // Hasta que arranca no se ve: mientras se mide, podía asomar un borde abajo.
      opacity: progreso.interpolate({ inputRange: [0, 0.01], outputRange: [0, 1], extrapolate: 'clamp' }) };
  if (!montado) return null;
  return (
    <EnVentana.Provider value>
    <Llega.Provider value={null}>
    <Fuera.Provider value={partes}>
    <Modal
      visible
      transparent
      animationType="none"
      onRequestClose={onCerrar}
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={['portrait', 'portrait-upside-down', 'landscape', 'landscape-left', 'landscape-right']}
    >
      {/* Los toques de adentro no cuentan para el gesto de pestañas de atrás. */}
      <View style={{ flex: 1 }} {...ZONA_HORIZONTAL}>
      <EvitaTeclado estilo={centrada ? { justifyContent: 'center', paddingTop: insets.top, paddingBottom: insets.bottom } : { justifyContent: 'flex-end' }}>
        {/* El velo cubre toda la pantalla, también los costados de la hoja. */}
        <Animated.View style={[StyleSheet.absoluteFill, s.veloFondo, { opacity: opacidad }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onCerrar} accessibilityLabel="Cerrar" />
        </Animated.View>
        <Animated.View onLayout={e => medir(e.nativeEvent.layout.height)} style={[s.hoja, estiloHoja, movimiento]} pointerEvents={visible ? 'auto' : 'none'}>
          <View {...handlers} style={Platform.OS === 'web' && !centrada ? { touchAction: 'none', userSelect: 'none' } as ViewStyle : undefined}>
          {!centrada && <Animated.View style={[s.hojaAsa, { transform: [{scaleX: progreso.interpolate({inputRange: [0, 1], outputRange: [1.65, 1]})}] }]} />}
          {/* El título sube con la hoja, en una sola pieza: antes llegaba después que lo de abajo. */}
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: espacio.l, paddingTop: centrada ? espacio.m : 0 }}>
            <View style={{ width: 30 }} />
            <Text style={s.barraTitulo} numberOfLines={2} accessibilityRole="header">{mostrado.titulo}</Text>
            <Pressable onPress={onCerrar} accessibilityRole="button" accessibilityLabel="Cerrar" hitSlop={10} style={({ pressed }) => [s.hojaCerrar, pressed && { opacity: 0.5 }]}>
              <Ionicons name="close" size={18} color={colores.textoSuave} />
            </Pressable>
          </View>
          </View>
          <ScrollView key={paso} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" showsVerticalScrollIndicator={centrada} indicatorStyle={oscuro ? 'white' : 'default'} style={{ flexShrink: 1 }}>
            <Parte baja={34}><Entrando>{mostrado.children}</Entrando></Parte>
          </ScrollView>
          {mostrado.pie != null && <Parte baja={22} estilo={{ paddingTop: espacio.m }}>{mostrado.pie}</Parte>}
        </Animated.View>
      </EvitaTeclado>
      </View>
    </Modal>
    </Fuera.Provider>
    </Llega.Provider>
    </EnVentana.Provider>
  );
}

/** Dato grande con su etiqueta (estadísticas). */
export function Dato({ valor, etiqueta, color = colores.marino, estilo }: { valor: string; etiqueta: string; color?: string; estilo?: TextStyle }) {
  return (
    <View style={{ flex: 1 }}>
      {/^(0|[1-9]\d*)$/.test(valor) ? (
        <NumeroAnimado valor={Number(valor)} estilo={[texto.numero, { color, fontSize: 24, lineHeight: 28 }, estilo]} />
      ) : (
        <Text style={[texto.numero, { color, fontSize: 24, lineHeight: 28 }, estilo]}>{valor}</Text>
      )}
      <Text style={[s.filaDetalle, { marginTop: 2 }]}>{etiqueta}</Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Estilos compartidos                                                 */
/* ------------------------------------------------------------------ */

export const s = crearEstilos(() => ({
  pantalla: { flex: 1, backgroundColor: fondos.fondo },
  contenido: { padding: espacio.l, paddingBottom: espacio.xxxl + espacio.xl },

  cabecera: { backgroundColor: fondos.franja },
  inicioHoja: { backgroundColor: fondos.fondo, borderTopLeftRadius: 34, borderTopRightRadius: 34 },
  cabeceraBarra: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espacio.m, paddingHorizontal: espacio.l, paddingBottom: espacio.s },
  cabeceraLogo: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  cabeceraMarca: { fontFamily: fuentes.bold, fontSize: 19, letterSpacing: -0.65, flexShrink: 1, color: colores.marinoOscuro },
  cabeceraMarcaSub: { fontFamily: fuentes.medium, fontSize: 12, color: colores.textoSuave, flexShrink: 1 },
  cabeceraAcciones: { borderRadius: 24, paddingHorizontal: 5, backgroundColor: fondos.superficieBlanca, flexDirection: 'row', alignItems: 'center', gap: 2 },
  cabeceraSeparador: { width: StyleSheet.hairlineWidth, height: 17, backgroundColor: colores.linea },
  cabeceraCuerpo: { paddingHorizontal: 21, paddingTop: espacio.s },
  cabeceraTitulo: { ...texto.display, color: colores.texto },
  cabeceraSub: { fontFamily: fuentes.medium, fontSize: 14, lineHeight: 20, letterSpacing: -0.15, color: colores.textoSuave, marginTop: 2 },

  encabezado: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: espacio.xl },
  marca: { fontFamily: fuentes.bold, fontSize: 22, color: colores.marino, letterSpacing: 1 },
  barraSuperior: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, padding: espacio.l },
  barraTitulo: { flex: 1, textAlign: 'center', fontFamily: fuentes.bold, fontSize: 18, letterSpacing: -0.45, color: colores.marinoOscuro },

  titulo: { ...texto.titulo, fontSize: 28, lineHeight: 34, letterSpacing: -0.7, color: colores.texto },
  sub: { fontFamily: fuentes.regular, fontSize: 15, lineHeight: 20, color: colores.textoSuave, marginTop: 4 },
  cuerpo: { ...texto.cuerpo, color: colores.texto },
  fuerte: { fontFamily: fuentes.bold, fontSize: 17, letterSpacing: -0.3, color: colores.texto },
  seccionBoton: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 32, paddingHorizontal: espacio.m, borderRadius: radio.pill, backgroundColor: fondos.cielo },
  seccionBotonTexto: { fontFamily: fuentes.semibold, fontSize: 14, letterSpacing: -0.15, color: colores.marino },

  tarjeta: { ...sombras.suave, borderRadius: radio.l, padding: espacio.l, marginBottom: espacio.m },

  fila: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, minHeight: 48 },
  filaConIcono: { minHeight: 54 },
  filaCuerpo: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: espacio.s, paddingVertical: espacio.m - 1, alignSelf: 'stretch' },
  filaLinea: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colores.linea },
  filaIcono: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  filaTitulo: { fontFamily: fuentes.semibold, fontSize: 16, lineHeight: 21, letterSpacing: -0.25, color: colores.texto },
  filaDetalle: { fontFamily: fuentes.regular, fontSize: 13, lineHeight: 18, letterSpacing: -0.05, color: colores.textoSuave },

  boton: { minHeight: 50, borderRadius: radio.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: espacio.xl, marginTop: espacio.s },
  botonCompacto: { minHeight: 44, paddingHorizontal: espacio.l, marginTop: 0 },
  botonTexto: { fontFamily: fuentes.semibold, fontSize: 17, letterSpacing: -0.35 },
  botonIcono: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  flotanteLugar: { position: 'absolute', right: espacio.l, bottom: espacio.l },
  flotante: {
    flexDirection: 'row', alignItems: 'center', gap: espacio.s,
    backgroundColor: fondos.marino, paddingHorizontal: espacio.l, height: 52, borderRadius: radio.pill, ...sombras.fuerte,
  },
  pildoraSinConexion: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: espacio.s, paddingHorizontal: espacio.m, paddingVertical: 6, borderRadius: 999, backgroundColor: fondos.relleno },
  pildoraSinConexionTexto: { fontFamily: fuentes.medium, fontSize: 12.5, color: colores.marino, flexShrink: 1 },
  flotanteTexto: { fontFamily: fuentes.semibold, fontSize: 15, color: colores.blanco },

  etiqueta: { fontFamily: fuentes.medium, fontSize: 13, letterSpacing: -0.05, color: colores.textoSuave, marginBottom: espacio.xs + 2 },
  campo: {
    backgroundColor: fondos.superficieBlanca, borderWidth: 1, borderColor: colores.lineaSuave, borderRadius: radio.m,
    paddingHorizontal: espacio.m + 2, minHeight: 48, fontSize: 16, letterSpacing: -0.2, fontFamily: fuentes.regular, color: colores.texto,
  },
  campoBorrar: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 44, alignItems: 'center', justifyContent: 'center' },
  opcion: {
    flexDirection: 'row', alignItems: 'center', gap: espacio.m, borderRadius: radio.m,
    padding: espacio.m + 2, marginBottom: espacio.s, backgroundColor: fondos.superficieBlanca,
  },
  opcionElegida: {},
  opcionTexto: { fontFamily: fuentes.semibold, fontSize: 16, letterSpacing: -0.25, color: colores.texto },
  radio: { width: 22, height: 22, borderRadius: 22, borderWidth: 1.5, borderColor: colores.linea, alignItems: 'center', justifyContent: 'center' },
  radioPunto: { width: 10, height: 10, borderRadius: 5, backgroundColor: colores.marino },

  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: espacio.m + 2, minHeight: 40, paddingVertical: 6, borderRadius: radio.pill,
    backgroundColor: fondos.relleno,
  },
  chipTexto: { fontFamily: fuentes.semibold, fontSize: 14, letterSpacing: -0.15, color: colores.texto },
  insignia: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radio.pill, alignSelf: 'flex-start' },
  insigniaTexto: { fontFamily: fuentes.semibold, fontSize: 12, letterSpacing: 0 },

  segmentado: { flexDirection: 'row', backgroundColor: fondos.relleno, borderRadius: 24, padding: 2, marginBottom: espacio.l },
  segmento: { flex: 1, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  segmentoActivo: { backgroundColor: fondos.seleccion, ...sombras.suave },
  segmentoTexto: { textAlign: 'center', fontFamily: fuentes.semibold, fontSize: 13.5, letterSpacing: -0.1, color: colores.texto },

  contador: { flexDirection: 'row', alignItems: 'center', backgroundColor: fondos.relleno, borderRadius: 9, padding: 2 },
  contadorBoton: { width: 40, height: 32, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  contadorValor: { minWidth: 36, textAlign: 'center', fontFamily: fuentes.semibold, fontSize: 16, color: colores.texto },

  mensaje: {
    flexDirection: 'row', alignItems: 'center', gap: espacio.s, paddingVertical: espacio.m, paddingHorizontal: espacio.m,
    borderRadius: radio.l, marginVertical: espacio.s, backgroundColor: fondos.superficieBlanca,
  },
  mensajeIcono: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  mensajeTitulo: { fontFamily: fuentes.bold, fontSize: 15, letterSpacing: -0.2, color: colores.texto, marginBottom: 2 },
  // Sin flex: 1: en Android estiraba el texto a todo el alto y quedaba arriba, descentrado.
  mensajeTexto: { flexShrink: 1, fontFamily: fuentes.regular, fontSize: 15, lineHeight: 20, letterSpacing: -0.15, color: colores.texto },
  mensajeLinea: { alignSelf: 'center', maxWidth: 340, marginVertical: espacio.s, paddingHorizontal: espacio.s },
  mensajeLineaTexto: { fontFamily: fuentes.medium, fontSize: 14, lineHeight: 20, color: colores.texto, textAlign: 'center' },

  vacio: { alignItems: 'center', paddingVertical: espacio.l, paddingHorizontal: espacio.m },
  vacioIcono: { alignItems: 'center', justifyContent: 'center', marginBottom: espacio.s },
  vacioTitulo: { fontFamily: fuentes.bold, fontSize: 19, letterSpacing: -0.4, color: colores.texto, textAlign: 'center' },
  vacioTexto: { ...texto.chico, color: colores.textoSuave, textAlign: 'center', marginTop: espacio.xs, maxWidth: 300 },

  item: { flex: 1, fontFamily: fuentes.regular, fontSize: 15, lineHeight: 21, color: colores.texto },
  punto: { width: 6, height: 6, borderRadius: 3, backgroundColor: colores.marino, marginTop: 8 },
  seccion: { ...texto.etiqueta, color: colores.textoSuave, marginBottom: espacio.s, marginTop: espacio.m },
  seccionFila: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, marginBottom: espacio.m, marginTop: espacio.m },
  seccionTexto: { flexShrink: 1, fontFamily: fuentes.bold, fontSize: 22, letterSpacing: -0.85, color: colores.texto },

  veloFondo: { backgroundColor: 'rgba(0, 0, 0, 0.32)' },
  hoja: {
    backgroundColor: fondos.fondo, borderTopLeftRadius: radio.xl + 6, borderTopRightRadius: radio.xl + 6, paddingHorizontal: espacio.l,
    paddingTop: espacio.s - 2, maxHeight: '90%',
  },
  hojaAsa: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: fondos.linea, marginBottom: espacio.m },
  hojaCerrar: { width: 30, height: 30, borderRadius: 15, backgroundColor: fondos.relleno, alignItems: 'center', justifyContent: 'center' },
}));

/** Acción secundaria dentro de una ficha o formulario: botón cápsula celeste (nunca texto suelto). "+ Algo" lleva el ícono de más. */
export function Enlace({ texto: t, onPress, icono, ancho }: { texto: string; onPress: () => void; icono?: NombreIcono; /** Botón de ancho completo y tamaño normal, para hojas y pantallas de acciones (Finales). */ ancho?: boolean }) {
  const conMas = t.startsWith('+');
  return (
    <Boton
      texto={conMas ? t.replace(/^\+\s*/, '') : t}
      icono={icono ?? (conMas ? 'add' : undefined)}
      onPress={onPress}
      variante="suave"
      compacto={!ancho}
      estilo={ancho ? { marginTop: espacio.s } : { alignSelf: 'flex-start', marginTop: espacio.xs, marginBottom: espacio.xs }}
    />
  );
}
