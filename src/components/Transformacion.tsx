import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Animated, BackHandler, Easing, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DURACION_CRECER, DURACION_ENCOGER, DURACION_LLEGAR, DURACION_RECOGER, enLaCaja, ESPERA_ABRIR, sirveDeOrigen, type Caja } from '../lib/transformacion';
import { colores, espacio, fondos, texto as letra } from '../tema';
import { useDisposicion } from './disposicion';
import { CURVA_CRECER, Fuera, movimientoReducido } from './movimiento';

/**
 * Lo que se toca se transforma en su pantalla, como el botón del acceso: la fila se pinta, se estira
 * a lo ancho y crece hasta ser la franja de la pantalla nueva, mientras su nombre sube y se agranda
 * hasta ser el título. Después el resto llega por partes. Al volver, todo se deshace hacia la fila.
 *
 * La capa va por encima de las pantallas y las dos quedan quietas debajo: se cambia de una a otra
 * cuando la capa las tapa. Por eso el movimiento arranca con el toque aunque la pantalla nueva
 * tarde en armarse.
 */

const nativo = Platform.OS !== 'web';
/** Alto de la barra de una pantalla interna (BarraSuperior): el título de la materia va justo debajo. */
const ALTO_BARRA = 44 + espacio.l * 2;
/** Si la pantalla nueva no avisa que está lista, la capa se va igual (ms después de abrirla). */
const TOPE_ESPERA = 1500;

/** Una vista o un texto ya dibujados: se les puede preguntar dónde están. */
export type Medible = ComponentRef<typeof View>;
type Origen = { clave: string; texto: string; fila: RefObject<Medible | null>; nombre: RefObject<Medible | null> };
type Vuelo = { modo: 'abrir' | 'volver'; texto: string; fila: Caja | null; nombre: Caja | null; tapada?: boolean; cambiar: () => void };
type Capa = { volar: (v: Vuelo) => void; llego: () => void; volando: () => boolean; yTitulo: number };

let capa: Capa | null = null;
let origen: Origen | null = null;
/** Lo que hay que hacer en la pantalla nueva cuando la capa se va. */
let alDescubrir: (() => void) | null = null;

const medir = (v: Medible | null) => new Promise<Caja | null>((listo) => {
  if (!v) { listo(null); return; }
  // Si el sistema no contesta, se sigue sin la medida: tocar algo siempre tiene que abrirlo.
  const t = setTimeout(() => listo(null), 120);
  v.measureInWindow((x, y, ancho, alto) => { clearTimeout(t); listo({ x, y, ancho, alto }); });
});

/**
 * Abre una pantalla transformando lo tocado. `abrir` recibe true si hay transformación (la pantalla
 * no lleva entonces su propia animación); con "Reducir movimiento" o sin medidas, false.
 */
export async function abrirTransformando(de: Origen, abrir: (transforma: boolean) => void) {
  if (capa?.volando()) return;
  if (!capa || movimientoReducido()) { abrir(false); return; }
  const [fila, nombre] = await Promise.all([medir(de.fila.current), medir(de.nombre.current)]);
  if (!capa || !fila || !nombre || !fila.alto || !nombre.alto) { abrir(false); return; }
  if (capa.volando()) return;
  origen = de;
  capa.volar({ modo: 'abrir', texto: de.texto, fila, nombre, cambiar: () => abrir(true) });
}

const pantallaAtras = () => (router.canGoBack() ? router.back() : router.replace('/carrera'));

/**
 * Para la pantalla que se abrió así. `lista` pasa a true cuando ya se dibujó lo que va debajo de la
 * capa. Devuelve el valor que recoge sus partes (null si se abrió de otra manera) y cómo volver.
 */
export function useTransformada(clave: string | null, lista: boolean) {
  const [conCapa] = useState(() => clave != null && origen?.clave === clave && !!capa && !movimientoReducido());
  const fuera = useRef(new Animated.Value(1)).current;
  const titulo = useRef<Medible>(null);
  const yendose = useRef(false);

  useLayoutEffect(() => {
    if (!conCapa || !lista) return;
    const llegar = () => Animated.timing(fuera, { toValue: 0, duration: DURACION_LLEGAR, easing: Easing.out(Easing.cubic), useNativeDriver: nativo }).start();
    if (!capa?.volando()) { llegar(); return; }
    alDescubrir = llegar;
    capa.llego();
    return () => { if (alDescubrir === llegar) alDescubrir = null; };
  }, [conCapa, lista, fuera]);

  const volver = useCallback(async () => {
    const de = origen;
    if (yendose.current || capa?.volando()) return;
    if (!conCapa || !capa || !de || de.clave !== clave || movimientoReducido()) { pantallaAtras(); return; }
    yendose.current = true;
    const [real, fila, nombre] = await Promise.all([medir(titulo.current), medir(de.fila.current), medir(de.nombre.current)]);
    const seguir = (tapada: boolean) => {
      if (!capa) { pantallaAtras(); return; }
      origen = null;
      capa.volar({ modo: 'volver', texto: de.texto, fila, nombre, tapada, cambiar: pantallaAtras });
    };
    // Con la pantalla arriba de todo, sus partes se recogen y el título queda solo: ahí la capa la reemplaza sin que se note.
    if (real && Math.abs(real.y - capa.yTitulo) < 3) Animated.timing(fuera, { toValue: 1, duration: DURACION_RECOGER, easing: Easing.in(Easing.quad), useNativeDriver: nativo }).start(() => seguir(true));
    else seguir(false);
  }, [clave, conCapa, fuera]);

  // El botón o el gesto Atrás del teléfono hacen el mismo camino.
  useFocusEffect(useCallback(() => {
    if (!conCapa) return;
    const s = BackHandler.addEventListener('hardwareBackPress', () => { void volver(); return true; });
    return () => s.remove();
  }, [conCapa, volver]));

  return { fuera: conCapa ? fuera : null, titulo, volver };
}

/** Envuelve la pantalla transformada: sus partes se recogen y llegan con este valor. */
export function PartesDe({ fuera, children }: { fuera: Animated.Value | null; children: ReactNode }) {
  return <Fuera.Provider value={fuera}>{children}</Fuera.Provider>;
}

/** Lo que va debajo de la franja: sube desde abajo con las esquinas redondeadas, como el panel al entrar a la app. */
export function CuerpoQueSube({ fuera, children }: { fuera: Animated.Value | null; children: ReactNode }) {
  const { width, height } = useWindowDimensions();
  const { anchoMaximo } = useDisposicion();
  const [moviendo, setMoviendo] = useState(fuera != null);
  useEffect(() => {
    if (!fuera) return;
    // Solo mientras se mueve hacen falta los fondos de atrás: quietos, la pantalla es la de siempre.
    const id = fuera.addListener(({ value }) => setMoviendo(value > 0.001));
    return () => fuera.removeListener(id);
  }, [fuera]);
  if (!fuera) return <>{children}</>;
  const lateral = -(espacio.l + (anchoMaximo ? Math.max(0, (width - anchoMaximo) / 2) : 0));
  return (
    <View>
      <View pointerEvents="none" style={{ position: 'absolute', top: -20, left: lateral, right: lateral, height: height * 1.5, backgroundColor: fondos.franja, opacity: moviendo ? 1 : 0 }} />
      <Animated.View style={{ transform: [{ translateY: fuera.interpolate({ inputRange: [0, 1], outputRange: [0, height * 0.8] }) }] }}>
        <View pointerEvents="none" style={{ position: 'absolute', top: -20, left: lateral, right: lateral, bottom: -height, backgroundColor: fondos.fondo, borderTopLeftRadius: 34, borderTopRightRadius: 34, opacity: moviendo ? 1 : 0 }} />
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
  const crecido = useRef(new Animated.Value(0)).current;
  const subido = useRef(new Animated.Value(0)).current;
  const visto = useRef(new Animated.Value(1)).current;
  const e = useRef({ volando: false, crecio: false, llego: false, relojes: [] as ReturnType<typeof setTimeout>[] }).current;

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
  /** La pantalla ya está dibujada debajo: dos cuadros para que el sistema la muestre, y la capa se va. */
  const descubrir = useCallback(() => {
    if (e.volando && e.crecio && e.llego) requestAnimationFrame(() => requestAnimationFrame(soltar));
  }, [e, soltar]);

  useEffect(() => {
    const mia: Capa = {
      volar: (v) => { e.volando = true; e.crecio = false; e.llego = false; setVuelo(v); },
      llego: () => { e.llego = true; descubrir(); },
      volando: () => e.volando,
      yTitulo: top + ALTO_BARRA,
    };
    capa = mia;
    return () => {
      if (capa === mia) capa = null;
      e.relojes.forEach(clearTimeout);
      e.volando = false;
    };
  }, [e, descubrir, top]);

  useLayoutEffect(() => {
    if (!vuelo) return;
    const mover = (v: Animated.Value, toValue: number, duration: number, easing = CURVA_CRECER) => Animated.timing(v, { toValue, duration, easing, useNativeDriver: nativo });
    if (vuelo.modo === 'abrir') {
      visto.setValue(1); crecido.setValue(0); subido.setValue(0);
      Animated.parallel([mover(crecido, 1, DURACION_CRECER), mover(subido, 1, DURACION_CRECER)]).start(() => { e.crecio = true; descubrir(); });
      despues(vuelo.cambiar, ESPERA_ABRIR);
      despues(soltar, ESPERA_ABRIR + TOPE_ESPERA);
      return;
    }
    crecido.setValue(1); subido.setValue(1);
    const irse = () => {
      vuelo.cambiar();
      const encoger = () => (vuelo.fila && vuelo.nombre && sirveDeOrigen(vuelo.fila, height)
        ? Animated.parallel([mover(crecido, 0, DURACION_ENCOGER), mover(subido, 0, DURACION_ENCOGER)])
        : mover(visto, 0, DURACION_RECOGER)).start(soltar);
      requestAnimationFrame(() => requestAnimationFrame(encoger));
    };
    if (vuelo.tapada) { visto.setValue(1); irse(); } else { visto.setValue(0); mover(visto, 1, 140, Easing.linear).start(irse); }
    // Cada vuelo corre una sola vez, con las medidas del momento en que empezó.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vuelo]);

  const formas = useMemo(() => {
    const lateral = anchoMaximo ? Math.max(0, (width - anchoMaximo) / 2) : 0;
    const x = espacio.l + lateral + 4;
    const y = top + ALTO_BARRA;
    const c = enLaCaja(vuelo?.fila ?? { x: 0, y: 0, ancho: width, alto: height }, width, height);
    const n = vuelo?.nombre ?? { x, y, ancho: 0, alto: 0 };
    const chico = 16 / letra.titulo.fontSize;
    // Primero se estira a lo ancho (y se pasa un poco), recién después crece a lo alto.
    const estirada = [0, 0.26, 1];
    return {
      panel: [
        { translateX: crecido.interpolate({ inputRange: estirada, outputRange: [c.x, 0, 0] }) },
        { translateY: crecido.interpolate({ inputRange: estirada, outputRange: [c.y, c.y, 0] }) },
        { scaleX: crecido.interpolate({ inputRange: estirada, outputRange: [c.escalaX, 1.035, 1.035] }) },
        { scaleY: crecido.interpolate({ inputRange: estirada, outputRange: [c.escalaY, c.escalaY * 1.15, 1.02] }) },
      ],
      titulo: { left: x, top: y, width: width - 2 * x },
      viaje: [
        { translateX: subido.interpolate({ inputRange: [0, 1], outputRange: [n.x - x, 0] }) },
        { translateY: subido.interpolate({ inputRange: [0, 0.86, 1], outputRange: [n.y - y, -4, 0] }) },
        { scale: subido.interpolate({ inputRange: [0, 0.86, 1], outputRange: [chico, 1.05, 1] }) },
      ],
    };
  }, [vuelo, width, height, top, anchoMaximo, crecido, subido]);

  if (!vuelo) return null;
  // El botón del acceso arranca pintado y con la letra blanca; al volver, la fila ya no se pinta.
  const pintado = vuelo.modo === 'abrir' ? crecido.interpolate({ inputRange: [0, 0.3, 0.8], outputRange: [1, 1, 0], extrapolate: 'clamp' }) : 0;
  const aparece = crecido.interpolate({ inputRange: [0, 0.05], outputRange: [0, 1], extrapolate: 'clamp' });
  const estiloTitulo = [letra.titulo, { position: 'absolute' as const, transformOrigin: 'top left', ...formas.titulo, transform: formas.viaje }];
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
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: fondos.marino, opacity: pintado }]} />
      </Animated.View>
      <Animated.Text style={[estiloTitulo, { color: colores.texto, opacity: aparece }]}>{vuelo.texto}</Animated.Text>
      {vuelo.modo === 'abrir' ? <Animated.Text style={[estiloTitulo, { color: colores.blanco, opacity: Animated.multiply(aparece, pintado as Animated.AnimatedInterpolation<number>) }]}>{vuelo.texto}</Animated.Text> : null}
    </Animated.View>
  );
}
