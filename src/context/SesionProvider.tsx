import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { vaciarWidget } from '../datos/widget';
import { borrarTodosLosHistorialesCurie } from '../datos/historial-curie';
import { borrarCache, fijarUsuarioCache, guardarCache, leerCache } from '../datos/cache';
import { olvidarCopiasEnMemoria } from '../datos/deshacer-firma';
import { db as demo, MODO_DEMO, UID_DEMO } from '../datos/demo';
import { esErrorDeRed, textoError } from '../lib/errores';
import { esperaReintento, TOPE_REINTENTO_MS } from '../lib/reintento';
import { biometriaActiva, verificarIdentidad } from '../lib/biometria';
import { almacenSeguro } from '../lib/almacenSeguro';
import { borrarPin, comprobarPin, fijarCuentaPin, guardarPin, pinActivo, reiniciarIntentosPin, type ResultadoPin } from '../lib/pinGuardado';
import { reiniciarTutorial } from '../lib/tutorial-diagrama';
import { haySelectorAbierto } from '../lib/selector-propio';
import { supabase } from '../lib/supabase';
import type { Perfil } from '../lib/tipos-db';

/** Cuánto se espera la lectura del perfil antes de usar el guardado en el celular. */
const LIMITE_PERFIL_MS = 15000;
/** Una lectura del perfil que lleva más que esto se da por vencida para los reintentos. */
const LECTURA_VENCIDA_MS = 30000;
/** Al volver a la app sin perfil al día, se vuelve a leer después de esta espera. */
const VOLVER_A_LA_APP_MS = 1500;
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
  const [cuentaPendiente, setCuentaPendiente] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [sesion, setSesion] = useState<Session | null>(null);
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [errorPerfil, setErrorPerfil] = useState<string | null>(null);
  /** El perfil que se ve es el guardado en el celular: se vuelve a leer solo cada tanto. */
  const [perfilSinActualizar, setPerfilSinActualizar] = useState(false);
  const [bloqueado, setBloqueado] = useState(false);
  const enFondoDesde = useRef<number | null>(null);
  const fondoPorSelector = useRef(false);
  const sinConexionAlEmpezar = useRef(false);
  const usuarioActual = useRef<string | null>(null);
  /** Sube con cada cambio guardado del perfil: una lectura anterior no lo pisa. */
  const generacionPerfil = useRef(0);
  // La cuenta con sesión, para saber cuándo alguien recién entra.
  const uidSesion = useRef<string | null>(null);
  const comprobandoEntrada = useRef<Promise<void> | null>(null);

  const cargarPerfil = useCallback(async (uid: string | undefined) => {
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
    setErrorPerfil(null);
    setPerfilSinActualizar(false);
    setPerfil(data ?? null);
    if (data) guardarCache('perfil', data);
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
    (async () => {
      const r = await supabase.auth.getSession().catch((error: unknown) => ({ data: { session: null }, error }));
      let inicial = r.data.session;
      // Sin internet y con el token vencido, Supabase no puede renovarlo y
      // devuelve "sin sesión", pero la sesión sigue guardada: se usa esa para
      // poder ver lo guardado. Al volver la conexión se renueva sola.
      if (!inicial && 'error' in r && r.error && esErrorDeRed(r.error)) inicial = await sesionGuardada();
      sinConexionAlEmpezar.current = Boolean(inicial && !r.data.session);
      if (!activo) return;
      uidSesion.current = inicial?.user.id ?? null;
      fijarCuentaPin(uidSesion.current);
      setSesion(inicial);
      const data = { session: inicial };
      if (data.session && (await hayBloqueo())) setBloqueado(true);
      await cargarPerfil(data.session?.user.id);
      setCargando(false);
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((evento, nueva) => {
      // El primer aviso llega sin sesión cuando no hay internet: no es un cierre de sesión.
      if (evento === 'INITIAL_SESSION' && !nueva && sinConexionAlEmpezar.current) return;
      if (evento === 'SIGNED_OUT') {
        sinConexionAlEmpezar.current = false;
        reiniciarTutorial();
        borrarCache();
        void borrarTodosLosHistorialesCurie(); // la conversación con Curie no queda en el celular si la sesión se cierra
        olvidarCopiasEnMemoria();
        void vaciarWidget();
        // El PIN NO se borra: es de esa cuenta en este celular y se vuelve a
        // pedir cuando entre de nuevo (ver pinGuardado).
      }
      const uid = nueva?.user.id ?? null;
      // Alguien recién entra (o cambió de cuenta): si esa cuenta tiene PIN o
      // huella en este celular, se bloquea ANTES de mostrar nada. Así cerrar
      // sesión y volver a entrar con Google no saltea el PIN.
      const entro = uid != null && uid !== uidSesion.current;
      if (entro) reiniciarTutorial();
      uidSesion.current = uid;
      fijarCuentaPin(uid);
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
    });
    return () => {
      activo = false;
      sub.subscription.unsubscribe();
    };
  }, [cargarPerfil]);

  // Vuelve a bloquear si la app estuvo en segundo plano un rato.
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (estado) => {
      if (estado === 'background') {
        enFondoDesde.current = Date.now();
        // Salió a un selector de la app (un PDF, una foto): no se bloquea al volver.
        fondoPorSelector.current = haySelectorAbierto();
      }
      if (estado === 'active' && enFondoDesde.current) {
        const segundos = (Date.now() - enFondoDesde.current) / 1000;
        enFondoDesde.current = null;
        // Hasta 3 minutos en el selector: más que eso, se pide el PIN igual.
        if (fondoPorSelector.current && segundos < 180) return;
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

  const actualizarPerfil = useCallback<SesionCtx['actualizarPerfil']>(
    async (cambios) => {
      if (!sesion) return 'No hay sesión.';
      if (MODO_DEMO) {
        demo.perfil = { ...demo.perfil, ...cambios };
        setPerfil(demo.perfil);
        return null;
      }
      const { data, error } = await supabase.from('perfiles').update(cambios).eq('id', sesion.user.id).select('*').single();
      if (error) return textoError(error, 'No se pudo guardar.');
      // Si mientras tanto se cambió de cuenta, esto ya no es de la cuenta abierta.
      if (usuarioActual.current !== sesion.user.id) return null;
      // Una lectura del perfil que empezó antes de este cambio ya no lo pisa.
      generacionPerfil.current++;
      setPerfil(data);
      setPerfilSinActualizar(false);
      guardarCache('perfil', data);
      return null;
    },
    [sesion],
  );

  return (
    <Ctx.Provider value={{ cargando, perfilPendiente: !!cuentaPendiente && cuentaPendiente === sesion?.user.id, sesion, perfil, errorPerfil, bloqueado, desbloquear, desbloquearConPin, abrirConPinNuevo, recargarPerfil, actualizarPerfil }}>
      {children}
    </Ctx.Provider>
  );
}

/** Si este dispositivo tiene huella/rostro o PIN activado para abrir la app. */
async function hayBloqueo(): Promise<boolean> {
  const [bio, pin] = await Promise.all([biometriaActiva().catch(() => false), pinActivo().catch(() => false)]);
  return bio || pin;
}

/** La sesión tal como quedó guardada en el celular (para usar la app sin internet). */
async function sesionGuardada(): Promise<Session | null> {
  try {
    const clave = (supabase.auth as unknown as { storageKey?: string }).storageKey;
    if (!clave) return null;
    const texto = await almacenSeguro.getItem(clave);
    const s = texto ? (JSON.parse(texto) as Session) : null;
    return s?.user?.id && s.refresh_token ? s : null;
  } catch {
    return null;
  }
}

export function useSesion() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useSesion debe usarse dentro de SesionProvider');
  return c;
}
