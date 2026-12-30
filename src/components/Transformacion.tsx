import { router, useFocusEffect, useNavigation, type Href } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Animated, BackHandler, Easing, Keyboard, Platform, StyleSheet, Text, useWindowDimensions, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  abreDosVeces, apareceEntera, conMarca, DESDE_TOQUE, DURACION_CRECER, DURACION_ENCOGER, DURACION_ENTERA, DURACION_LLEGAR, DURACION_RECOGER, enLaCaja, ESPERA_ABRIR, lugarDelTitulo, sirveDeOrigen,
  type Apertura, type Caja, type LugarDelTitulo,
} from '../lib/transformacion';
import { DURACION_PANTALLA } from '../lib/transiciones';
import { colores, espacio, fondos, fuentes, texto as letra } from '../tema';
import { useDisposicion } from './disposicion';
import { CURVA_CRECER, Fuera, movimientoReducido, Parte } from './movimiento';
import { toqueActual, type Medible, type Toque } from './toque';

/**
 * Lo que se toca se transforma en su pantalla, como el botón del acceso: se pinta, se estira a lo
 * ancho y crece hasta ser la franja de la pantalla nueva, mientras su nombre sube y pasa a ser el
 * título. Después el resto llega por partes. Al volver, todo se deshace hacia lo que se tocó.
 *
 * La capa va por encima de las pantallas y las dos quedan quietas debajo: se cambia de una a otra
 * cuando la capa las tapa. Por eso el movimiento arranca con el toque aunque la pantalla nueva
 * tarde en armarse.
 *
 * - `abrirPantalla(ruta)` reemplaza a `router.push`, y `volverA(ruta)` a "atrás, o a esa ruta si no hay atrás".
 * - `irA(ruta)` va a una pestaña desde otra pantalla: lo tocado crece, y al irse ya está la pestaña.
 * - `CapaTransformacion` y `PantallaQueLlega` van en src/app/_layout.tsx, una para toda la app y la
 *   otra alrededor de cada pantalla.
 * - `Pantalla`, `BarraSuperior` y `CabeceraMarca` (ui.tsx) ya saben llegar así: una pantalla nueva
 *   no tiene que hacer nada.
 */

const nativo = Platform.OS !== 'web';
/** Alto de la barra de una pantalla interna (BarraSuperior). */
const ALTO_BARRA = 44 + espacio.l * 2;
/** Dónde empieza el título grande de CabeceraMarca, debajo de la barra "Portal FCQ". */
const ALTO_MARCA = 44 + espacio.s * 3;
/** Si la pantalla nueva no avisa que está lista, la capa se va igual (ms después de abrirla). */
const TOPE_ESPERA = 500;

/** El título de cada lugar, con la misma letra que en su pantalla (ui.tsx y la ficha de la materia). */
const letraTitulo = (lugar: LugarDelTitulo) => (lugar === 'grande'
  ? { ...letra.titulo, color: colores.texto }
  : lugar === 'marca'
    ? { ...letra.display, color: colores.texto }
    : { fontFamily: fuentes.bold, fontSize: 18, letterSpacing: -0.45, color: colores.marinoOscuro });

/** Lo que se tocó para abrir una pantalla, y cómo quedó escrito su nombre al llegar. */
type Origen = Toque & { lugar: LugarDelTitulo; anchoNombre: number };
const anotarAncho = (de: Origen, ancho: number) => { de.anchoNombre = ancho; };
type Vuelo = { modo: 'abrir' | 'volver' | 'ir'; de: Origen; fila: Caja | null; nombre: Caja | null; tapada?: boolean; cambiar: () => void };
type Capa = { volar: (v: Vuelo) => void; llego: () => void; mostrada: () => void; volando: () => boolean; alturaTitulo: (l: LugarDelTitulo) => number; abajo: () => Caja; frenarToques: () => void };

let capa: Capa | null = null;
/** La última pantalla que se abrió entera (la materia), y cuándo, con un reloj que no cambia aunque cambie la hora del celular. */
let ultimaEntera: Apertura | null = null;
/** De qué salió la pantalla que se está por montar. */
let pendiente: Origen | null = null;
/** Lo que hay que hacer en la pantalla nueva cuando la capa se va. */
let alDescubrir: (() => void) | null = null;
let midiendo = false;

const medir = (v: Medible | null) => new Promise<Caja | null>((listo) => {
  if (!v) { listo(null); return; }
  // Si el sistema no contesta, se sigue sin la medida: tocar algo siempre tiene que abrirlo.
  const t = setTimeout(() => listo(null), 120);
  v.measureInWindow((x, y, ancho, alto) => { clearTimeout(t); listo(alto > 0 ? { x, y, ancho, alto } : null); });
});

/** El camino de una ruta, para saber dónde tiene el título. */
const camino = (ruta: Href) => (typeof ruta === 'string' ? ruta : ruta.pathname);
const marcada = (ruta: Href) => (typeof ruta === 'string' ? conMarca(ruta) : { ...ruta, params: { ...ruta.params, desde: DESDE_TOQUE } }) as Href;

/**
 * Abre una pantalla transformando lo que se está tocando. Si no salió de un toque (una notificación,
 * el botón de una ventana), crece desde el borde de abajo. Con "Reducir movimiento", solo se funde.
 */
export function abrirPantalla(ruta: Href, enLugarDeEsta = false) {
  const toque = toqueActual();
  const ir = enLugarDeEsta ? router.replace : router.push;
  if (apareceEntera(camino(ruta))) {
    // Un segundo toque mientras se está abriendo no la abre dos veces.
    const esta = { ruta: JSON.stringify(ruta), cuando: performance.now() };
    if (abreDosVeces(ultimaEntera, esta)) return;
    // Mientras otra se abre, los toques no cuentan; lo que se abre solo (un aviso, Curie), sí.
    if (toque && (capa?.volando() || midiendo)) return;
    ultimaEntera = esta;
    Keyboard.dismiss();
    capa?.frenarToques();
    ir(ruta);
    return;
  }
  if (!capa || movimientoReducido()) { ir(ruta); return; }
  // Un segundo toque mientras algo ya se está abriendo no abre dos veces.
  if (capa.volando() || midiendo) { if (!toque) ir(ruta); return; }
  void despegar(toque, ruta, ir);
}

/** Cambia de lugar sin abrir una pantalla encima (a Inicio después de cambiar de carrera, a Sugerencias): lo tocado crece igual. */
export function irA(ruta: Href, como: 'replace' | 'navigate' = 'replace') {
  const ir = () => router[como](ruta);
  if (!capa || movimientoReducido() || capa.volando() || midiendo) { ir(); return; }
  void despegar(toqueActual(), ruta, ir, true);
}

async function despegar(toque: Toque | null, ruta: Href, ir: (r: Href) => void, sinTitulo = false) {
  midiendo = true;
  const [fila, nombre] = toque ? await Promise.all([medir(toque.caja.current), medir(toque.nombre.current)]) : [null, null];
  midiendo = false;
  if (!capa || capa.volando()) { ir(ruta); return; }
  Keyboard.dismiss();
  const de: Origen = {
    ...(toque ?? { letra: 16, accion: false, caja: { current: null }, nombre: { current: null } }),
    // Un botón ("Cargar puntaje") no es el nombre de la materia: ahí se llega sin prestarle el título.
    texto: !sinTitulo && fila && nombre && !(toque?.accion && lugarDelTitulo(camino(ruta)) === 'grande') ? toque?.texto ?? '' : '',
    lugar: lugarDelTitulo(camino(ruta)),
    anchoNombre: 0,
  };
  if (sinTitulo) { capa.volar({ modo: 'ir', de, fila: fila ?? capa.abajo(), nombre: null, cambiar: () => ir(ruta) }); return; }
  capa.volar({ modo: 'abrir', de, fila: fila ?? capa.abajo(), nombre, cambiar: () => { pendiente = de; ir(marcada(ruta)); } });
}

const pantallaAtras = (ruta: Href) => (router.canGoBack() ? router.back() : router.replace(ruta));

/** Las pantallas que tienen el foco. El panel tiene pantallas adentro de otra: la que vuelve es la de más adentro. */
type Enfocada = { nivel: number; crecio: boolean; activa: () => boolean; volver: (ruta: Href) => void };
const conFoco = new Set<Enfocada>();
const laDeAdentro = () => [...conFoco].filter((p) => p.activa()).sort((a, b) => b.nivel - a.nivel)[0];

/** Vuelve a la pantalla de antes por el mismo camino por el que se abrió; si no hay ninguna, va a `ruta`. */
export function volverA(ruta: Href) {
  const p = laDeAdentro();
  if (p) p.volver(ruta); else pantallaAtras(ruta);
}

/** Lo que necesita saber lo de adentro de una pantalla que se abrió creciendo. */
type Llegada = { de: Origen; titulo: RefObject<Medible | null>; lista: () => void; quieta: { si: boolean } };
export const Llega = createContext<Llegada | null>(null);
const Nivel = createContext<Pick<Enfocada, 'nivel' | 'activa'>>({ nivel: 0, activa: () => true });

type Parametros = { desde?: string; params?: Parametros } | undefined;
/** true si esa pantalla se abrió creciendo: no lleva la animación del sistema. (En el panel, la marca puede venir en la pantalla de adentro.) */
export const llegaCreciendo = (params: object | undefined): boolean => {
  const p = params as Parametros;
  return p?.desde === DESDE_TOQUE || (p?.params != null && llegaCreciendo(p.params));
};

/** Envuelve cada pantalla (screenLayout del Stack), con los parámetros de su dirección. */
export function PantallaQueLlega({ params, children }: { params: object | undefined; children: ReactNode }) {
  const afuera = useContext(Nivel);
  const heredada = useContext(Llega);
  const fueraHeredado = useContext(Fuera);
  const [de] = useState(() => {
    if (!llegaCreciendo(params)) return null;
    const p = pendiente;
    pendiente = null;
    return p;
  });
  const fuera = useRef(new Animated.Value(1)).current;
  const titulo = useRef<Medible>(null);
  const yendose = useRef(false);
  const enfocada = useRef(false);
  const quieta = useRef({ si: false }).current;
  // El foco de una pantalla de adentro no se entera si a la de afuera le abren otra encima.
  const aca = useMemo(() => ({ nivel: afuera.nivel + 1, activa: () => enfocada.current && afuera.activa() }), [afuera]);

  const llegar = useCallback(() => {
    quieta.si = true;
    Animated.timing(fuera, { toValue: 0, duration: DURACION_LLEGAR, easing: Easing.out(Easing.cubic), useNativeDriver: nativo }).start();
  }, [fuera, quieta]);
  const lista = useCallback(() => {
    if (quieta.si) return;
    if (capa?.volando()) { alDescubrir = llegar; capa.llego(); } else llegar();
  }, [llegar, quieta]);
  useLayoutEffect(() => {
    if (!de) return;
    // La ficha de la materia avisa ella misma, cuando ya tiene el nombre (TituloQueLlega).
    if (de.lugar !== 'grande') { lista(); return; }
    alDescubrir = llegar;
    if (!capa?.volando()) llegar();
  }, [de, lista, llegar]);
  useEffect(() => () => { if (alDescubrir === llegar) alDescubrir = null; }, [llegar]);
  const navegacion = useNavigation();
  useEffect(() => {
    if (!de) return;
    // El sistema avisa cuando esta pantalla ya se ve de verdad: recién ahí la capa se puede ir.
    return navegacion.addListener('transitionEnd' as never, ((ev: { data?: { closing?: boolean } }) => { if (!ev.data?.closing) capa?.mostrada(); }) as never);
  }, [de, navegacion]);

  const volver = useCallback(async (ruta: Href) => {
    if (!de || !capa || movimientoReducido() || !router.canGoBack()) { pantallaAtras(ruta); return; }
    if (yendose.current || capa.volando()) return;
    yendose.current = true;
    Keyboard.dismiss();
    const [real, fila, nombre] = await Promise.all([medir(titulo.current), medir(de.caja.current), medir(de.nombre.current)]);
    // Si mientras tanto se fue por otro lado (cambió la cuenta, se abrió otra encima), no se vuelve dos veces.
    const cambiar = () => { if (aca.activa()) pantallaAtras(ruta); };
    const seguir = (tapada: boolean) => {
      if (!capa || !aca.activa()) { cambiar(); yendose.current = false; return; }
      capa.volar({ modo: 'volver', de, fila: de.caja.current ? fila : capa.abajo(), nombre, tapada, cambiar });
      // Si no se llegó a ir (el sistema no la sacó), que se pueda volver a tocar.
      setTimeout(() => { yendose.current = false; if (enfocada.current) fuera.setValue(0); }, 700);
    };
    // Con la pantalla arriba de todo, sus partes se recogen y el nombre queda solo: ahí la capa la reemplaza sin que se note.
    if (real && Math.abs(real.y + (de.lugar === 'barra' ? real.alto / 2 : 0) - capa.alturaTitulo(de.lugar)) < 4) {
      Animated.timing(fuera, { toValue: 1, duration: DURACION_RECOGER, easing: Easing.in(Easing.quad), useNativeDriver: nativo }).start(() => seguir(true));
    } else seguir(false);
  }, [aca, de, fuera]);

  useFocusEffect(useCallback(() => {
    enfocada.current = true;
    const yo: Enfocada = { ...aca, crecio: de != null, volver };
    conFoco.add(yo);
    // El botón o el gesto Atrás del teléfono hacen el mismo camino.
    const s = de ? BackHandler.addEventListener('hardwareBackPress', () => {
      const p = laDeAdentro();
      if (!p?.crecio) return false;
      p.volver('/');
      return true;
    }) : null;
    return () => {
      enfocada.current = false;
      conFoco.delete(yo);
      s?.remove();
    };
  }, [aca, de, volver]));

  const llegada = useMemo(() => (de ? { de, titulo, lista, quieta } : null), [de, lista, quieta]);
  return (
    <Nivel.Provider value={aca}>
      <Llega.Provider value={llegada ?? heredada}>
        <Fuera.Provider value={de ? fuera : fueraHeredado}>{children}</Fuera.Provider>
      </Llega.Provider>
    </Nivel.Provider>
  );
}

/**
 * El título de una pantalla que se abrió creciendo. Arranca siendo el nombre de lo tocado, que la
 * capa dejó en ese lugar; si no dicen lo mismo ("Trámites" y "Trámites de la FCQ"), uno se funde en el otro.
 */
export function TituloQueLlega({ lugar, estilo, caja, renglones, children }: { lugar: LugarDelTitulo; estilo?: StyleProp<TextStyle>; caja?: StyleProp<ViewStyle>; renglones?: number; children: string }) {
  const llegada = useContext(Llega);
  const fuera = useContext(Fuera);
  const mio = llegada?.de.lugar === lugar;
  useLayoutEffect(() => { if (mio && lugar === 'grande') llegada.lista(); }, [mio, lugar, llegada]);
  const texto = <Text style={estilo} numberOfLines={renglones} accessibilityRole="header">{children}</Text>;
  if (!llegada || !fuera) return caja ? <View style={caja}>{texto}</View> : texto;
  if (!mio) return <Parte baja={-12} estilo={caja}>{texto}</Parte>;
  const { texto: nombre } = llegada.de;
  const igual = nombre === children;
  return (
    <View ref={llegada.titulo} style={caja}>
      <Animated.View style={{ opacity: igual ? 1 : fuera.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 0, 0] }) }}>{texto}</Animated.View>
      {nombre && !igual ? (
        <Animated.View aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden pointerEvents="none" style={[StyleSheet.absoluteFill, { justifyContent: lugar === 'barra' ? 'center' : 'flex-start', opacity: fuera.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 0, 1] }) }]}>
          <Text style={estilo} numberOfLines={renglones}>{nombre}</Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

/** El nombre de lo tocado mientras la pantalla todavía carga lo suyo: así llega enseguida y no espera a los datos. */
export function NombreQueLlega({ estilo }: { estilo?: StyleProp<TextStyle> }) {
  const llegada = useContext(Llega);
  const nombre = llegada?.de.texto;
  // Sin nombre que mostrar no hay nada que esperar: se llega igual, con la carga a la vista.
  useLayoutEffect(() => { if (llegada && !nombre) llegada.lista(); }, [llegada, nombre]);
  return llegada && nombre ? <TituloQueLlega lugar={llegada.de.lugar} estilo={estilo}>{nombre}</TituloQueLlega> : null;
}

/** Lo que va debajo de la franja: sube desde abajo con las esquinas redondeadas, como el panel al entrar a la app. */
export function CuerpoQueSube({ solape = 20, llena, children }: {
  /** Cuánto se mete en la franja el borde redondeado de esa pantalla. */
  solape?: number;
  /** En las pantallas que no se desplazan enteras: ocupa todo el alto que queda. */
  llena?: boolean; children: ReactNode;
}) {
  const fuera = useContext(Fuera);
  const llegada = useContext(Llega);
  const { width, height } = useWindowDimensions();
  const { anchoMaximo } = useDisposicion();
  const [moviendo, setMoviendo] = useState(() => fuera != null && !llegada?.quieta.si);
  useEffect(() => {
    if (!(fuera instanceof Animated.Value)) return;
    // Solo mientras se mueve hacen falta los fondos de atrás: quietos, la pantalla es la de siempre.
    const id = fuera.addListener(({ value }) => setMoviendo(value > 0.001));
    return () => fuera.removeListener(id);
  }, [fuera]);
  if (!fuera) return <>{children}</>;
  const lateral = -(espacio.l + (anchoMaximo ? Math.max(0, (width - anchoMaximo) / 2) : 0));
  const alto = llena ? { flex: 1 } : null;
  return (
    <View style={alto}>
      <View pointerEvents="none" style={{ position: 'absolute', top: -solape, left: lateral, right: lateral, height: height * 1.5, backgroundColor: fondos.franja, opacity: moviendo ? 1 : 0 }} />
      <Animated.View style={[alto, { transform: [{ translateY: fuera.interpolate({ inputRange: [0, 1], outputRange: [0, height * 0.8] }) }] }]}>
        <View pointerEvents="none" style={{ position: 'absolute', top: -solape, left: lateral, right: lateral, bottom: -height, backgroundColor: fondos.fondo, borderTopLeftRadius: 34, borderTopRightRadius: 34, opacity: moviendo ? 1 : 0 }} />
        {children}
      </Animated.View>
    </View>
  );
}

/** La capa. Va una sola vez, encima de las pantallas (src/app/_layout.tsx). */
export function CapaTransformacion() {
  const { width, height } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const { anchoMaximo } = useDisposicion();
  const [vuelo, setVuelo] = useState<Vuelo | null>(null);
  /** Mientras la materia aparece: el segundo toque de un doble toque no cae sobre algo de ella. */
  const [frenados, setFrenados] = useState(0);
  useEffect(() => {
    if (!frenados) return;
    const t = setTimeout(() => setFrenados(0), DURACION_ENTERA);
    return () => clearTimeout(t);
  }, [frenados]);
  const crecido = useRef(new Animated.Value(0)).current;
  const visto = useRef(new Animated.Value(1)).current;
  /** Lo que mide el nombre con la letra del título: hace falta para dejarlo en el medio de la barra. */
  const anchoNombre = useRef(new Animated.Value(0)).current;
  const e = useRef({ volando: false, crecio: false, llego: false, mostrada: false, relojes: [] as ReturnType<typeof setTimeout>[] }).current;

  const despues = useCallback((f: () => void, ms: number) => { e.relojes.push(setTimeout(f, ms)); }, [e]);
  const soltar = useCallback(() => {
    e.relojes.forEach(clearTimeout);
    e.relojes = [];
    e.volando = false;
    setVuelo(null);
    const f = alDescubrir;
    alDescubrir = null;
    f?.();
  }, [e]);
  /**
   * La capa se va recién cuando creció, la pantalla nueva tiene lo suyo dibujado y el sistema ya la
   * puso a la vista. Sin esto último, por un instante se veía otra vez la pantalla de antes.
   */
  const descubrir = useCallback(() => {
    if (e.volando && e.crecio && e.llego && e.mostrada) requestAnimationFrame(soltar);
  }, [e, soltar]);

  useEffect(() => {
    const mia: Capa = {
      volar: (v) => { e.volando = true; e.crecio = false; e.llego = false; e.mostrada = !nativo; setVuelo(v); },
      llego: () => { e.llego = true; descubrir(); },
      mostrada: () => { e.mostrada = true; descubrir(); },
      volando: () => e.volando,
      alturaTitulo: (l) => top + (l === 'grande' ? ALTO_BARRA : l === 'marca' ? ALTO_MARCA : ALTO_BARRA / 2),
      abajo: () => ({ x: width * 0.1, y: height - 10, ancho: width * 0.8, alto: 10 }),
      frenarToques: () => setFrenados((n) => n + 1),
    };
    capa = mia;
    return () => { if (capa === mia) capa = null; };
  }, [e, descubrir, top, width, height]);
  useEffect(() => () => { e.relojes.forEach(clearTimeout); e.volando = false; }, [e]);

  useLayoutEffect(() => {
    if (!vuelo) return;
    const mover = (v: Animated.Value, toValue: number, duration: number, easing = CURVA_CRECER) => Animated.timing(v, { toValue, duration, easing, useNativeDriver: nativo });
    anchoNombre.setValue(vuelo.de.anchoNombre);
    if (vuelo.modo === 'abrir') {
      visto.setValue(1); crecido.setValue(0);
      mover(crecido, 1, DURACION_CRECER).start();
      // Lo último de la curva casi no se ve: lo de abajo empieza a subir antes de que termine.
      despues(() => { e.crecio = true; descubrir(); }, DURACION_CRECER * 0.75);
      despues(vuelo.cambiar, ESPERA_ABRIR);
      despues(soltar, ESPERA_ABRIR + TOPE_ESPERA);
      return;
    }
    if (vuelo.modo === 'ir') {
      visto.setValue(1); crecido.setValue(0);
      mover(crecido, 1, DURACION_CRECER).start();
      despues(vuelo.cambiar, ESPERA_ABRIR);
      // La pantalla de la que se sale puede llevar la animación del sistema: se espera a que termine, tapada.
      despues(() => mover(visto, 0, DURACION_RECOGER * 1.4).start(soltar), ESPERA_ABRIR + DURACION_PANTALLA + 40);
      return;
    }
    crecido.setValue(1);
    const irse = () => {
      vuelo.cambiar();
      const encoger = () => (vuelo.fila && sirveDeOrigen(vuelo.fila, height)
        ? mover(crecido, 0, DURACION_ENCOGER)
        : mover(visto, 0, DURACION_RECOGER)).start(soltar);
      requestAnimationFrame(() => requestAnimationFrame(encoger));
    };
    if (vuelo.tapada) { visto.setValue(1); irse(); } else { visto.setValue(0); mover(visto, 1, 80, Easing.linear).start(irse); }
    // Cada vuelo corre una sola vez, con las medidas del momento en que empezó.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vuelo]);

  const formas = useMemo(() => {
    const lateral = anchoMaximo ? Math.max(0, (width - anchoMaximo) / 2) : 0;
    const c = enLaCaja(vuelo?.fila ?? { x: 0, y: 0, ancho: width, alto: height }, width, height);
    // Primero se estira a lo ancho (y se pasa un poco), recién después crece a lo alto.
    const estirada = [0, 0.26, 1];
    const panel = [
      { translateX: crecido.interpolate({ inputRange: estirada, outputRange: [c.x, 0, 0] }) },
      { translateY: crecido.interpolate({ inputRange: estirada, outputRange: [c.y, c.y, 0] }) },
      { scaleX: crecido.interpolate({ inputRange: estirada, outputRange: [c.escalaX, 1.035, 1.035] }) },
      { scaleY: crecido.interpolate({ inputRange: estirada, outputRange: [c.escalaY, c.escalaY * 1.15, 1.02] }) },
    ];
    const lugar = vuelo?.de.lugar ?? 'barra';
    const estilo = letraTitulo(lugar);
    const chico = (vuelo?.de.letra ?? 16) / estilo.fontSize;
    const n = vuelo?.nombre ?? { x: 0, y: 0, ancho: 0, alto: 0 };
    // Sube al mismo tiempo que el borde de lo que crece: el nombre nunca se sale de ahí.
    const escala = { scale: crecido.interpolate({ inputRange: [0, 0.26, 0.86, 1], outputRange: [chico, chico * 1.03, lugar === 'barra' ? 1.04 : 1.06, 1] }) };
    if (lugar === 'barra') {
      // En el medio de la barra: se lo ubica por su centro, que a lo ancho depende de cuánto mide.
      return {
        panel,
        caja: { left: 0, top: top + espacio.l, height: 44, justifyContent: 'center' as const, maxWidth: width - 2 * (espacio.l + lateral) - 88 - espacio.s * 2, transformOrigin: 'left center' },
        texto: estilo,
        renglones: 1,
        viaje: [
          { translateX: Animated.add(crecido.interpolate({ inputRange: estirada, outputRange: [n.x, n.x, width / 2] }), Animated.multiply(anchoNombre, crecido.interpolate({ inputRange: estirada, outputRange: [0, 0, -0.5] }))) },
          { translateY: crecido.interpolate({ inputRange: estirada, outputRange: [n.y + n.alto / 2 - top - ALTO_BARRA / 2, n.y + n.alto / 2 - top - ALTO_BARRA / 2, 0] }) },
          escala,
        ],
      };
    }
    const x = lugar === 'grande' ? espacio.l + lateral + 4 : Math.max(21, lateral);
    const y = top + (lugar === 'grande' ? ALTO_BARRA : ALTO_MARCA);
    return {
      panel,
      caja: { left: x, top: y, width: width - 2 * x, transformOrigin: 'top left' },
      texto: estilo,
      renglones: undefined,
      viaje: [
        { translateX: crecido.interpolate({ inputRange: estirada, outputRange: [n.x - x, n.x - x, 0] }) },
        { translateY: crecido.interpolate({ inputRange: estirada, outputRange: [n.y - y, n.y - y, 0] }) },
        escala,
      ],
    };
  }, [vuelo, width, height, top, anchoMaximo, crecido, anchoNombre]);

  // Sin `collapsable`, Android descarta una vista vacía y los toques pasan de largo.
  if (!vuelo) return frenados ? <View collapsable={false} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill} /> : null;
  // El botón del acceso arranca pintado y con la letra blanca; al volver, lo tocado ya no se pinta.
  const pintado = vuelo.modo !== 'volver' ? crecido.interpolate({ inputRange: [0, 0.2, 0.6], outputRange: [1, 1, 0], extrapolate: 'clamp' }) : null;
  const aparece = crecido.interpolate({ inputRange: [0, 0.05], outputRange: [0, 1], extrapolate: 'clamp' });
  const nombre = vuelo.de.texto && (vuelo.modo === 'volver' || vuelo.nombre) ? vuelo.de.texto : '';
  return (
    // Mientras vuela no se toca nada más, y para el lector de pantalla no existe.
    <Animated.View
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { overflow: 'hidden', opacity: visto }]}
    >
      {/* Lo que no se tocó se va borrando. */}
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: fondos.fondo, opacity: crecido.interpolate({ inputRange: [0, 0.4], outputRange: [0, 0.9], extrapolate: 'clamp' }) }]} />
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: fondos.franja, opacity: aparece, transform: formas.panel }]}>
        {pintado ? <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: fondos.marino, opacity: pintado }]} /> : null}
      </Animated.View>
      {nombre ? (
        <Animated.View
          onLayout={(ev) => { anotarAncho(vuelo.de, ev.nativeEvent.layout.width); anchoNombre.setValue(ev.nativeEvent.layout.width); }}
          // Si ya no está de dónde salió, el nombre se borra en vez de viajar a cualquier lado.
          style={[{ position: 'absolute' }, formas.caja, { transform: formas.viaje, opacity: vuelo.nombre ? aparece : crecido }]}
        >
          <Text style={formas.texto} numberOfLines={formas.renglones}>{nombre}</Text>
          {pintado ? (
            <Animated.View style={[StyleSheet.absoluteFill, { justifyContent: vuelo.de.lugar === 'barra' ? 'center' : 'flex-start', opacity: pintado }]}>
              <Text style={[formas.texto, { color: colores.blanco }]} numberOfLines={formas.renglones}>{nombre}</Text>
            </Animated.View>
          ) : null}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}
