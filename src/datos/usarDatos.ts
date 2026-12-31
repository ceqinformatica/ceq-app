import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { avisoSinConexion } from '../lib/cache';
import { conLimite, esperaReintento, TOPE_REINTENTO_MS } from '../lib/reintento';
import { esErrorDeRed, textoError } from '../lib/errores';
import { ultimaEscritura } from '../lib/escrituras';
import { alRenovarSesion } from './al-renovar';
import { esDeEstaCuenta, guardarCache, leerCache, leerCacheYa, sellar, selloDeAhora, type Sello } from './cache';

/**
 * Carga datos al enfocar la pantalla (y al volver a ella), con estado de
 * carga, error y recarga manual (tirar para actualizar).
 *
 * Con `cache` (una clave), lo último que se cargó queda guardado en el
 * celular: al abrir la pantalla se muestra enseguida y, si no hay internet,
 * se sigue mostrando con un aviso de cuándo se guardó.
 */
/** Una carga que lleva más que esto se da por vencida para los reintentos automáticos. */
const CARGA_VENCIDA_MS = 30000;
/** Al volver a la app sin conexión, se vuelve a probar después de esta espera. */
const VOLVER_A_LA_APP_MS = 1500;
/** Primera espera antes de volver a probar sin conexión (después crece hasta 5 min). */
const REINTENTO_SIN_CONEXION_MS = 15000;

export function usarDatos<T>(cargar: () => Promise<T>, deps: unknown[], opciones?: {
  cache?: string | null;
  /** Si no hay nada guardado con esa clave: armar la pantalla con lo que guardaron otras, y de cuándo es. */
  respaldo?: () => Promise<{ valor: T; guardado: number } | null>;
  /** Si con esa clave no hay nada en memoria: lo mismo, tomado de otra pantalla que ya lo tiene (la lista de donde se abrió). */
  yaLeido?: () => { valor: T; guardado: number } | null;
}) {
  // Si otra pantalla ya lo cargó (o lo leyó), se arranca con eso: la pantalla entra con su contenido puesto.
  const [inicial] = useState(() => (opciones?.cache ? leerCacheYa<T>(opciones.cache) ?? opciones.yaLeido?.() ?? null : null));
  const [datos, setDatos] = useState<T | null>(inicial?.valor ?? null);
  const [cargando, setCargando] = useState(!inicial);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** true mientras lo que se ve viene de lo guardado y no se pudo actualizar. */
  const [sinConexion, setSinConexion] = useState(false);
  /** true mientras lo que se ve es de antes de algo que guardaste y llega lo nuevo: las pantallas no dejan registrar encima (auditoría externa). */
  const [desactualizado, setDesactualizado] = useState(() => inicial != null && inicial.guardado < ultimaEscritura());
  const ultimo = useRef(0);
  /** Desde cuándo hay una carga sin terminar (la última pedida), o null. */
  const enCursoDesde = useRef<number | null>(null);
  const clave = opciones?.cache ?? null;
  const claveRef = useRef(clave);
  claveRef.current = clave;
  /** Cuándo se cargó o guardó lo que se está mostrando. */
  const guardadoEl = useRef<number | null>(inicial?.guardado ?? null);
  /** Para no volver a guardar lo que se acaba de leer de lo guardado. */
  const desdeCache = useRef(inicial != null);
  /** De qué cuenta y de cuándo son los datos en pantalla: con eso se guardan. */
  const sello = useRef<Sello | null>(null);
  /** De qué clave son los datos en pantalla: nunca se guardan bajo otra. */
  const claveDeDatos = useRef<string | null>(inicial ? clave : null);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ejecutar = useCallback(async (manual = false) => {
    const id = ++ultimo.current;
    const pedido = sellar();
    // Llegó tarde: se pidió otra cosa después, o la cuenta que lo pidió ya no es la abierta.
    const tarde = () => id !== ultimo.current || !esDeEstaCuenta(pedido);
    enCursoDesde.current = Date.now();
    const k = claveRef.current;
    if (manual) setRefrescando(true);
    // Cambió la clave (por ejemplo, otro plan): lo de antes no sirve.
    if (k && claveDeDatos.current && claveDeDatos.current !== k) {
      claveDeDatos.current = null;
      guardadoEl.current = null;
      desdeCache.current = false;
      setDatos(null);
      setError(null);
      setSinConexion(false);
      setCargando(true);
    }
    // Primero lo guardado, para no esperar a la red. Se vuelve a leer mientras la pantalla no
    // tenga datos: si dos cargas empiezan juntas, la segunda no se queda sin lo guardado (B-15).
    if (k && claveDeDatos.current !== k) {
      const g = leerCacheYa<T>(k) ?? (await leerCache<T>(k)) ?? (await opciones?.respaldo?.().catch(() => null));
      if (tarde()) return;
      if (g) {
        desdeCache.current = true;
        claveDeDatos.current = k;
        guardadoEl.current = g.guardado;
        setDatos(g.valor);
        setCargando(false);
      }
    }
    // Lo que está en pantalla es de antes de un cambio que guardaste (por
    // ejemplo, un final desde otra pantalla): se muestra que se está
    // actualizando, para que no parezcan los números de ahora.
    if (guardadoEl.current != null && guardadoEl.current < ultimaEscritura()) {
      if (!manual) setRefrescando(true);
      setDesactualizado(true);
    }
    // Se toma el momento en que empieza la carga: si algo se guarda mientras
    // tanto, lo cargado queda como anterior a ese cambio y la próxima vuelta avisa.
    const inicio = Date.now();
    try {
      // Una carga colgada (red que no responde) se corta a los 30 s y cuenta como sin conexión.
      const d = await conLimite(cargar(), CARGA_VENCIDA_MS);
      if (tarde()) return;
      desdeCache.current = false;
      sello.current = { ...pedido, t: inicio };
      claveDeDatos.current = k;
      guardadoEl.current = inicio;
      setDatos(d);
      setError(null);
      setSinConexion(false);
      setDesactualizado(false);
    } catch (e) {
      if (tarde()) return;
      // Sin red sigue siendo lo de antes del cambio: queda bloqueado hasta que llegue algo nuevo.
      setDesactualizado(guardadoEl.current != null && guardadoEl.current < ultimaEscritura());
      const red = esErrorDeRed(e);
      if (red && guardadoEl.current != null) {
        setSinConexion(true);
        setError(avisoSinConexion(guardadoEl.current));
      } else {
        setSinConexion(red);
        setError(textoError(e, 'No se pudieron cargar los datos.'));
      }
    } finally {
      if (id === ultimo.current) {
        enCursoDesde.current = null;
        setCargando(false);
        setRefrescando(false);
      }
    }
  }, deps);

  // Lo cargado (y lo que la pantalla cambia con setDatos) se guarda.
  useEffect(() => {
    if (desdeCache.current) {
      desdeCache.current = false;
      return;
    }
    if (clave && datos != null && claveDeDatos.current === clave) guardarCache(clave, datos, sello.current ?? sellar());
  }, [datos, clave]);

  /** Para que la pantalla cambie lo que muestra (y quede guardado). */
  const cambiarDatos = useCallback((v: T | null | ((actual: T | null) => T | null)) => {
    claveDeDatos.current = claveRef.current;
    sello.current = selloDeAhora(sello.current ?? sellar());
    setDatos(v);
  }, []);

  // Las pestañas se arman antes de abrirlas: mientras esperan, toman lo guardado para no llegar vacías.
  // Solo lee del celular (lo nuevo se pide al enfocar, como siempre) y no pisa una carga que ya empezó.
  useEffect(() => {
    if (!clave) return;
    let vivo = true;
    const libre = () => vivo && ultimo.current === 0 && claveDeDatos.current === null;
    const t = setTimeout(() => {
      if (!libre()) return;
      leerCache<T>(clave).then((g) => {
        if (!g || !libre()) return;
        desdeCache.current = true;
        claveDeDatos.current = clave;
        guardadoEl.current = g.guardado;
        setDatos(g.valor);
        setCargando(false);
      }, () => undefined);
    }, 0);
    return () => { vivo = false; clearTimeout(t); };
  }, [clave]);

  // Mientras se muestra lo guardado por falta de red, se vuelve a probar solo cada tanto
  // (con la pantalla enfocada y la app abierta): al volver la conexión se actualiza sin tocar nada.
  const enfocada = useRef(false);
  useFocusEffect(
    useCallback(() => {
      enfocada.current = true;
      ejecutar();
      return () => {
        enfocada.current = false;
      };
    }, [ejecutar]),
  );
  useEffect(() => {
    if (!sinConexion) return;
    let vivo = true;
    let intento = 0;
    let t: ReturnType<typeof setTimeout> | undefined;
    const programar = () => {
      t = setTimeout(tic, esperaReintento(intento++, REINTENTO_SIN_CONEXION_MS, TOPE_REINTENTO_MS));
    };
    const tic = () => {
      if (!vivo) return;
      // No se pide de nuevo mientras sigue una carga (la del foco o una anterior), salvo que
      // esa lleve más de 30 s: una que nunca termina no traba los reintentos.
      const desde = enCursoDesde.current;
      const libre = desde == null || Date.now() - desde > CARGA_VENCIDA_MS;
      if (enfocada.current && AppState.currentState === 'active' && libre) void ejecutar();
      programar();
    };
    programar();
    // Al volver a la app se prueba enseguida y la espera vuelve a empezar.
    const sub = AppState.addEventListener('change', (estado) => {
      if (estado !== 'active' || !vivo) return;
      if (t) clearTimeout(t);
      intento = 0;
      t = setTimeout(tic, VOLVER_A_LA_APP_MS);
    });
    // Se renovó la sesión: hay conexión de nuevo. Se actualiza ahora, sin esperar el próximo turno.
    const dejarDeEscuchar = alRenovarSesion(() => {
      if (!vivo) return;
      if (t) clearTimeout(t);
      intento = 0;
      t = setTimeout(tic, 0);
    });
    return () => {
      vivo = false;
      if (t) clearTimeout(t);
      sub.remove();
      dejarDeEscuchar();
    };
  }, [sinConexion, ejecutar]);

  return { datos, setDatos: cambiarDatos, cargando, refrescando, desactualizado, error, sinConexion, recargar: () => ejecutar(true) };
}
