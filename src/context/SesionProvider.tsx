import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { vaciarWidget } from '../datos/widget';
import { borrarTodosLosHistorialesCurie, charlaCurie, guardarCharlaYa } from '../datos/historial-curie';
import { borrarCache, fijarUsuarioCache, guardarCache, leerCache, sellar, selloDeAhora } from '../datos/cache';
import { olvidarCopiasEnMemoria } from '../datos/deshacer-firma';
import { db as demo, MODO_DEMO, UID_DEMO } from '../datos/demo';
import { useCuenta } from '../components/useCuenta';
import { fijarCuentaAbierta } from '../lib/cuenta-abierta';
import { esErrorDeRed, textoError } from '../lib/errores';
import { esperaReintento, TOPE_REINTENTO_MS } from '../lib/reintento';
import { biometriaActiva, verificarIdentidad } from '../lib/biometria';
import { almacenSeguro } from '../lib/almacenSeguro';
import { almacenWeb, limpiarNavegador } from '../lib/almacen-web';
import { soltarNavegador } from '../lib/avisos-web';
import { avisoDeOtraPestana } from '../lib/navegador';
import { WEB_ESTUDIANTES } from '../lib/version-web';
import { borrarPin, comprobarPin, fijarCuentaPin, guardarPin, pinActivo, reiniciarIntentosPin, type ResultadoPin } from '../lib/pinGuardado';
import { reiniciarTutorial } from '../lib/tutorial-diagrama';
import { haySelectorAbierto } from '../lib/selector-propio';
import { conCuenta, fijarSesionAbierta, supabase } from '../lib/supabase';
import type { Perfil } from '../lib/tipos-db';

/**
 * Al abrir con una cuenta guardada, cuánto se le da al servidor para contestar antes de
 * entrar con lo guardado en el celular. Pasa mientras se ve la animación de arranque
 * (1,4 s), así que con buena conexión se entra ya con lo del servidor y nada parpadea.
 */
const ESPERA_AL_ABRIR_MS = 1200;
/** Sin perfil guardado no hay con qué entrar: después de esto se muestra "Sin conexión". */
const ESPERA_SIN_PERFIL_MS = 10000;
/** Cuánto se espera la lectura del perfil antes de usar el guardado en el celular. */
const LIMITE_PERFIL_MS = 15000;
/** Una lectura del perfil que lleva más que esto se da por vencida para los reintentos. */
const LECTURA_VENCIDA_MS = 30000;
/** Al volver a la app sin perfil al día, se vuelve a leer después de esta espera. */
const VOLVER_A_LA_APP_MS = 1500;
/** Al volver a la app, el perfil se vuelve a leer si pasó más que esto: así un veto (o un cambio de rol) se ve sin cerrarla. */
const PERFIL_VIEJO_MS = 5 * 60000;
/** Primera espera antes de volver a leer el perfil mientras no se pudo (después crece). */
const REINTENTO_PERFIL_MS = 10000;

/** Segundos en segundo plano antes de volver a pedir la huella o el PIN. */
const BLOQUEO_TRAS_SEGUNDOS = 60;

interface SesionCtx {
  cargando: boolean;
  perfilPendiente: boolean;
  sesion: Session | null;
  perfil: Perfil | null;
  /** Error al leer el perfil (por ejemplo sin internet). Mientras haya error no se manda al onboarding. */
  errorPerfil: string | null;
  /** true cuando hay que pasar la huella, el rostro o el PIN antes de ver la app. */
  bloqueado: boolean;
  desbloquear: () => Promise<boolean>;
  desbloquearConPin: (pin: string) => Promise<ResultadoPin>;
  /**
   * "Olvidé mi PIN": después de confirmar la cuenta (huella, Google o
   * contraseña) guarda el PIN nuevo, o lo quita si no se eligió uno, y abre la app.
   */
  abrirConPinNuevo: (pinNuevo: string | null) => Promise<string | null>;
  recargarPerfil: () => Promise<void>;
  actualizarPerfil: (cambios: Partial<Pick<Perfil, 'nombre' | 'ci' | 'carrera_id' | 'plan_id' | 'anio_ingreso' | 'notif_avisos' | 'notif_recordatorios' | 'fin_clases'>>) => Promise<string | null>;
}

const Ctx = createContext<SesionCtx | null>(null);

export function SesionProvider({ children }: { children: ReactNode }) {
  const miCuenta = useCuenta();
  const [cuentaPendiente, setCuentaPendiente] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [sesion, setSesion] = useState<Session | null>(null);
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const perfilActual = useRef<Perfil | null>(null);
  perfilActual.current = perfil;
  const [errorPerfil, setErrorPerfil] = useState<string | null>(null);
  /** El perfil que se ve es el guardado en el celular: se vuelve a leer solo cada tanto. */
  const [perfilSinActualizar, setPerfilSinActualizar] = useState(false);
  const [bloqueado, setBloqueado] = useState(false);
  const enFondoDesde = useRef<number | null>(null);
  const fondoPorSelector = useRef(false);
  /** Se abrió con la sesión guardada en el celular, sin esperar a que el servidor la confirme. */
  const abiertaConGuardada = useRef(false);
  const usuarioActual = useRef<string | null>(null);
  /** Sube con cada cambio guardado del perfil: una lectura anterior no lo pisa. */
  const generacionPerfil = useRef(0);
  /** Cuándo llegó el último perfil del servidor. */
  const perfilLeidoEl = useRef(0);
  // La cuenta con sesión, para saber cuándo alguien recién entra.
  const uidSesion = useRef<string | null>(null);
  const comprobandoEntrada = useRef<Promise<void> | null>(null);

  /** La cuenta con sesión cambió: de quién son el PIN, la huella y los pedidos de datos. */
  const fijarCuenta = useCallback((uid: string | null) => {
    // Desde acá, lo que llegue tarde de la cuenta anterior se descarta. Si había otra abierta, el caché queda
    // sin dueño hasta que se lea el perfil de la nueva: sus pantallas todavía pueden estar a la vista.
    fijarUsuarioCache(uidSesion.current === null || uidSesion.current === uid ? uid : null);
    fijarCuentaAbierta(uid);
    uidSesion.current = uid;
    fijarCuentaPin(uid);
    fijarSesionAbierta(uid != null);
  }, []);

  const cargarPerfil = useCallback(async (uid: string | undefined) => {
    // Pedido por una pantalla de la cuenta anterior: no puede volver a ponerla como la abierta.
    if ((uid ?? null) !== uidSesion.current) return;
    fijarUsuarioCache(uid ?? null);
    usuarioActual.current = uid ?? null;
    if (!uid) {
      setPerfil(null);
      setErrorPerfil(null);
      setPerfilSinActualizar(false);
      return;
    }
    // Si mientras se lee se guarda un cambio (por ejemplo otro plan), esta lectura ya es vieja.
    const generacion = generacionPerfil.current;
    const sello = sellar();
    // Cambió la cuenta: el perfil de la anterior no se muestra mientras llega el nuevo.
    setPerfil((p) => (p && p.id === uid ? p : null));
    // Con una red que no responde (Android cree que hay red pero no llega nada) no se espera para siempre.
    const { data, error } = await Promise.race([
      Promise.resolve(supabase.from('perfiles').select('*').eq('id', uid).maybeSingle()),
      new Promise<{ data: null; error: { message: string } }>((r) => setTimeout(() => r({ data: null, error: { message: 'timeout' } }), LIMITE_PERFIL_MS)),
    ]);
    // Si mientras tanto cambió la cuenta o se guardó un cambio, esta respuesta ya no corresponde.
    if (usuarioActual.current !== uid || generacionPerfil.current !== generacion) return;
    if (error) {
      // Sin conexión (o con cualquier otro error al leerlo) no hay que confundir "no se pudo
      // leer" con "no tiene carrera": se usa el perfil guardado en el celular de esta cuenta
      // (o el que ya estaba) para poder ver lo guardado, y se vuelve a probar solo.
      const guardado = await leerCache<Perfil>('perfil');
      if (usuarioActual.current !== uid || generacionPerfil.current !== generacion) return;
      if (guardado && guardado.valor.id === uid) {
        setPerfil((p) => (p && p.id === uid ? p : guardado.valor));
        setErrorPerfil(null);
        setPerfilSinActualizar(true);
        return;
      }
      setErrorPerfil(esErrorDeRed(error) ? 'No pudimos cargar tu perfil. Revisá tu conexión.' : textoError(error, 'No pudimos cargar tu perfil.'));
      return;
    }
    perfilLeidoEl.current = Date.now();
    setErrorPerfil(null);
    setPerfilSinActualizar(false);
    setPerfil(data ?? null);
    if (data) guardarCache('perfil', data, sello);
    // El servidor ya no tiene esta cuenta: lo guardado de ella tampoco sirve para abrir la app.
    else void borrarCache();
  }, []);

  /** Entra con el perfil guardado de esta cuenta mientras el servidor no contesta. false si no hay. */
  const abrirConGuardado = useCallback(async (uid: string): Promise<boolean> => {
    // Se salió durante la espera al abrir: el caché no vuelve a quedar a nombre de esa cuenta.
    if (uidSesion.current !== uid) return false;
    if (perfilActual.current?.id === uid) return true;
    fijarUsuarioCache(uid);
    usuarioActual.current = uid;
    const guardado = await leerCache<Perfil>('perfil');
    if (uidSesion.current !== uid || guardado?.valor?.id !== uid) return false;
    setPerfil((p) => (p && p.id === uid ? p : guardado.valor));
    // Se vuelve a leer solo hasta que llegue el del servidor.
    setPerfilSinActualizar(true);
    return true;
  }, []);

  useEffect(() => {
    // Modo demostración: sesión falsa con datos de ejemplo, sin Supabase.
    if (MODO_DEMO) {
      fijarCuentaPin(UID_DEMO);
      uidSesion.current = UID_DEMO;
      setSesion({ user: { id: UID_DEMO, email: demo.correo } } as Session);
      setPerfil(demo.perfil);
      hayBloqueo().then((b) => {
        setBloqueado(b);
        setCargando(false);
      });
      return;
    }
    let activo = true;
    // Los avisos que llegan antes de saber de quién es la sesión guardada esperan, en orden:
    // si no, parecería que alguien recién entra.
    let enEspera: [AuthChangeEvent, Session | null][] | null = [];
    const soltarAvisos = () => {
      const lista = enEspera ?? [];
      enEspera = null;
      for (const [evento, nueva] of lista) alCambiar(evento, nueva);
    };
    /** Lee la sesión y el perfil del servidor. Si la sesión guardada ya no vale, la cierra. */
    const confirmar = async (uid: string) => {
      const r = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
      if (!activo || uidSesion.current !== uid) return;
      if (r.data.session?.user.id === uid) setSesion(r.data.session);
      else {
        // undefined: no se pudo leer el almacenamiento, y eso no es un cierre de sesión.
        // Sin sesión puede ser que no haya internet (sigue guardada) o que el servidor la haya
        // rechazado: en ese caso Supabase la borra del celular. Lo guardado es lo que decide.
        const sigue = await sesionGuardada();
        if (!activo || uidSesion.current !== uid) return;
        if (sigue !== undefined && sigue?.user.id !== uid) {
          alCambiar('SIGNED_OUT', null);
          return;
        }
      }
      await cargarPerfil(uid);
    };
    (async () => {
      const guardada = await sesionGuardada();
      // Sin una sesión guardada legible decide Supabase, que en ese caso no usa la red.
      const inicial = guardada ?? (await supabase.auth.getSession().catch(() => ({ data: { session: null } }))).data.session;
      if (!activo) return;
      const uid = inicial?.user.id ?? null;
      abiertaConGuardada.current = Boolean(guardada);
      fijarCuenta(uid);
      soltarAvisos();
      if (uid && uidSesion.current === uid) {
        // El PIN o la huella van antes que cualquier dato.
        if (await hayBloqueo()) setBloqueado(true);
        if (uidSesion.current === uid) setSesion((s) => (s?.user.id === uid ? s : inicial));
        const confirmada = confirmar(uid).catch(() => {});
        const aTiempo = await Promise.race([confirmada.then(() => true), esperar(ESPERA_AL_ABRIR_MS)]);
        if (!aTiempo && !(await abrirConGuardado(uid)) && uidSesion.current === uid) {
          const llego = await Promise.race([confirmada.then(() => true), esperar(ESPERA_SIN_PERFIL_MS - ESPERA_AL_ABRIR_MS)]);
          if (!llego && uidSesion.current === uid && !perfilActual.current) setErrorPerfil('No pudimos cargar tu perfil. Revisá tu conexión.');
        }
      }
      if (activo) setCargando(false);
    })();
    const alCambiar = (evento: AuthChangeEvent, nueva: Session | null) => {
      // El primer aviso llega sin sesión cuando no hay internet: no es un cierre de sesión.
      // Si el servidor la rechazó, llega aparte un SIGNED_OUT.
      if (evento === 'INITIAL_SESSION' && !nueva && abiertaConGuardada.current) return;
      if (evento === 'SIGNED_OUT') {
        abiertaConGuardada.current = false;
        reiniciarTutorial();
        borrarCache();
        void borrarTodosLosHistorialesCurie(); // la conversación con Curie no queda en el celular si la sesión se cierra
        olvidarCopiasEnMemoria();
        void vaciarWidget();
        soltarNavegador();
        limpiarNavegador({ pinDe: null, conservarPin: true });
        // El PIN NO se borra: es de esa cuenta en este celular y se vuelve a
        // pedir cuando entre de nuevo (ver pinGuardado).
      }
      const uid = nueva?.user.id ?? null;
      // Alguien recién entra (o cambió de cuenta): si esa cuenta tiene PIN o
      // huella en este celular, se bloquea ANTES de mostrar nada. Así cerrar
      // sesión y volver a entrar con Google no saltea el PIN.
      const entro = uid != null && uid !== uidSesion.current;
      if (entro) reiniciarTutorial();
      fijarCuenta(uid);
      const aplicar = (bloquear: boolean) => {
        if (uidSesion.current !== uid) return; // mientras tanto cambió otra vez
        if (bloquear) setBloqueado(true);
        if (entro || !uid) setCuentaPendiente(uid);
        setSesion(nueva);
        if (!nueva) setBloqueado(false);
        const lectura = cargarPerfil(uid ?? undefined);
        if (entro) void lectura.finally(() => {
          if (uidSesion.current === uid) setCuentaPendiente(null);
        });
      };
      if (entro) {
        // Otros avisos de la misma cuenta (p. ej. TOKEN_REFRESHED) esperan esta comprobación.
        comprobandoEntrada.current = hayBloqueo().then(aplicar, () => aplicar(false));
      } else if (comprobandoEntrada.current && uid) comprobandoEntrada.current.then(() => aplicar(false));
      else aplicar(false);
    };
    const { data: sub } = supabase.auth.onAuthStateChange((evento, nueva) => {
      if (WEB_ESTUDIANTES && avisoDeOtraPestana(evento, nueva?.user.id ?? null, uidGuardado())) return;
      if (enEspera) enEspera.push([evento, nueva]);
      else alCambiar(evento, nueva);
    });
    return () => {
      activo = false;
      sub.subscription.unsubscribe();
    };
  }, [abrirConGuardado, cargarPerfil, fijarCuenta]);

  // Versión web: una pestaña dormida puede perderse el aviso de que en otra se cerró la sesión o entró otra cuenta. Al
  // volver, si lo guardado ya no es de la cuenta que se ve, se carga de nuevo con lo que haya.
  useEffect(() => {
    if (!WEB_ESTUDIANTES || MODO_DEMO) return;
    const mirar = () => {
      if (document.visibilityState === 'visible' && uidSesion.current && uidGuardado() !== uidSesion.current) window.location.reload();
    };
    document.addEventListener('visibilitychange', mirar);
    window.addEventListener('focus', mirar);
    return () => {
      document.removeEventListener('visibilitychange', mirar);
      window.removeEventListener('focus', mirar);
    };
  }, []);

  // Vuelve a bloquear si la app estuvo en segundo plano un rato.
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (estado) => {
      if (estado === 'background') {
        enFondoDesde.current = Date.now();
        // Salió a un selector de la app (un PDF, una foto): no se bloquea al volver.
        fondoPorSelector.current = haySelectorAbierto();
        charlaCurie.salir();
        void guardarCharlaYa();
      }
      if (estado === 'active' && enFondoDesde.current) {
        const segundos = (Date.now() - enFondoDesde.current) / 1000;
        enFondoDesde.current = null;
        // Hasta 3 minutos en el selector: más que eso, se pide el PIN igual.
        if (fondoPorSelector.current && segundos < 180) return;
        charlaCurie.volver(); // después de un rato afuera, Curie empieza con un chat vacío
        if (sesion && segundos > BLOQUEO_TRAS_SEGUNDOS && (await hayBloqueo())) setBloqueado(true);
      }
    });
    return () => sub.remove();
  }, [sesion]);

  const desbloquear = useCallback(async () => {
    const ok = await verificarIdentidad();
    if (ok) {
      await reiniciarIntentosPin().catch(() => {});
      setBloqueado(false);
    }
    return ok;
  }, []);

  const desbloquearConPin = useCallback(async (pin: string) => {
    const r = await comprobarPin(pin);
    if (r.ok) setBloqueado(false);
    return r;
  }, []);

  const abrirConPinNuevo = useCallback(async (pinNuevo: string | null) => {
    if (pinNuevo) {
      const err = await guardarPin(pinNuevo).catch(() => 'No se pudo guardar el PIN en este dispositivo.');
      if (err) return err;
    } else {
      await borrarPin().catch(() => {});
    }
    setBloqueado(false);
    return null;
  }, []);

  const recargarPerfil = useCallback(() => cargarPerfil(sesion?.user.id), [cargarPerfil, sesion]);

  // Sin perfil (o con el guardado) por falta de red: se vuelve a probar solo, con la app
  // abierta, así al volver la conexión no hace falta tocar Reintentar. La espera crece
  // (10, 20, 40 s… hasta 5 min, con algo de azar) y no se pide otra vez mientras una sigue.
  const uidConSesion = sesion?.user.id;
  const reintentoDesde = useRef<number | null>(null);
  useEffect(() => {
    if (!uidConSesion || MODO_DEMO || !(errorPerfil || perfilSinActualizar)) return;
    let vivo = true;
    let intento = 0;
    let t: ReturnType<typeof setTimeout> | undefined;
    const programar = () => {
      t = setTimeout(tic, esperaReintento(intento++, REINTENTO_PERFIL_MS, TOPE_REINTENTO_MS));
    };
    const tic = () => {
      // Cambió la cuenta mientras tanto: este reintento ya no corresponde.
      if (!vivo || usuarioActual.current !== uidConSesion) return;
      // Una lectura anterior que no termina (más de 30 s) no traba los reintentos.
      const desde = reintentoDesde.current;
      if (AppState.currentState === 'active' && (desde == null || Date.now() - desde > LECTURA_VENCIDA_MS)) {
        const propio = Date.now();
        reintentoDesde.current = propio;
        void cargarPerfil(uidConSesion)
          .catch(() => {})
          .finally(() => {
            if (reintentoDesde.current === propio) reintentoDesde.current = null;
          });
      }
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
    return () => {
      vivo = false;
      if (t) clearTimeout(t);
      sub.remove();
    };
  }, [uidConSesion, errorPerfil, perfilSinActualizar, cargarPerfil]);

  // Con el perfil al día, al volver a la app se relee cada tanto (si está sin actualizar, de eso se ocupa el reintento de arriba).
  useEffect(() => {
    if (!uidConSesion || MODO_DEMO) return;
    const sub = AppState.addEventListener('change', (estado) => {
      if (estado !== 'active' || usuarioActual.current !== uidConSesion || !perfilActual.current) return;
      if (perfilLeidoEl.current && Date.now() - perfilLeidoEl.current > PERFIL_VIEJO_MS) void cargarPerfil(uidConSesion).catch(() => {});
    });
    return () => sub.remove();
  }, [uidConSesion, cargarPerfil]);

  const actualizarPerfil = useCallback<SesionCtx['actualizarPerfil']>(
    async (cambios) => {
      if (!sesion) return 'No hay sesión.';
      if (MODO_DEMO) {
        demo.perfil = { ...demo.perfil, ...cambios };
        setPerfil(demo.perfil);
        return null;
      }
      const sello = sellar();
      const { data, error } = await conCuenta(miCuenta).from('perfiles').update(cambios).eq('id', sesion.user.id).select('*').single();
      if (error) return textoError(error, 'No se pudo guardar.');
      // Si mientras tanto se cambió de cuenta, esto ya no es de la cuenta abierta.
      if (usuarioActual.current !== sesion.user.id) return null;
      // Una lectura del perfil que empezó antes de este cambio ya no lo pisa.
      generacionPerfil.current++;
      setPerfil(data);
      setPerfilSinActualizar(false);
      guardarCache('perfil', data, selloDeAhora(sello));
      return null;
    },
    [sesion, miCuenta],
  );

  return (
    <Ctx.Provider value={{ cargando, perfilPendiente: !!cuentaPendiente && cuentaPendiente === sesion?.user.id, sesion, perfil, errorPerfil, bloqueado, desbloquear, desbloquearConPin, abrirConPinNuevo, recargarPerfil, actualizarPerfil }}>
      {children}
    </Ctx.Provider>
  );
}

/** Devuelve false después de `ms`: para no esperar al servidor más que eso. */
const esperar = (ms: number) => new Promise<false>((r) => setTimeout(() => r(false), ms));

/**
 * Si este dispositivo tiene huella/rostro o PIN activado para abrir la app.
 * Lo que está guardado y no se puede leer cuenta como activado: ante la duda se
 * bloquea, y desde el bloqueo se puede confirmar la cuenta.
 */
async function hayBloqueo(): Promise<boolean> {
  const [bio, pin] = await Promise.all([biometriaActiva().catch(() => true), pinActivo().catch(() => true)]);
  return bio || pin;
}

const claveDeSesion = () => (supabase.auth as unknown as { storageKey?: string }).storageKey;

/** En la web: la cuenta que tiene guardada esta pestaña, o null. */
function uidGuardado(): string | null {
  try {
    return (JSON.parse(almacenWeb.getItem(claveDeSesion() ?? '') ?? 'null') as Session | null)?.user?.id ?? null;
  } catch {
    return null;
  }
}

/**
 * La sesión tal como quedó guardada en el celular (para abrir sin esperar a la red).
 * null si no hay; undefined si no se pudo leer.
 */
async function sesionGuardada(): Promise<Session | null | undefined> {
  try {
    const clave = claveDeSesion();
    if (!clave) return undefined;
    const texto = await almacenSeguro.getItem(clave);
    const s = texto ? (JSON.parse(texto) as Session) : null;
    return s?.user?.id && s.refresh_token ? s : null;
  } catch {
    return undefined;
  }
}

export function useSesion() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useSesion debe usarse dentro de SesionProvider');
  return c;
}
