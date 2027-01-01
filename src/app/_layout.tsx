import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, useFonts } from '@expo-google-fonts/inter';
import * as Notifications from 'expo-notifications';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as Linking from 'expo-linking';
import { alFallarSalida, recibirEnlacePin } from '../lib/auth';
import { ActivityIndicator, AppState, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { EntradaPortal, InicioVisible } from '../components/EntradaPortal';
import { Bloqueo } from '../components/Bloqueo';
import { SalidaBloqueo } from '../components/SalidaBloqueo';
import { Recorrido } from '../components/Recorrido';
import { movimientoReducido } from '../components/movimiento';
import { FrenaToques } from '../components/Transformacion';
import { animacionDePantalla, apareceEntera } from '../lib/transformacion';
import { ApareceEntera } from '../components/ApareceEntera';
import { BotonCurie } from '../components/BotonCurie';
import { Arranque, ArranqueActivo, colorCarga } from '../components/Arranque';
import { Boton, EstadoVacio, Mensaje } from '../components/ui';
import { SesionProvider, useSesion } from '../context/SesionProvider';
import { configurarNotificaciones, registrarEsteCelular, carreraDeNotificacion, rutaDeNotificacion } from '../lib/notificaciones';
import { useAbrirNotificacion } from '../components/abrir-notificacion';
import { fondos } from '../tema';
import { useAjustesReglamento } from '../datos/reglamento';
import { RecorridoProvider } from '../context/RecorridoProvider';
import { PreviaEditor, useVersionPrevia } from '../context/PreviaEditor';
import { MODO_DEMO } from '../datos/demo';
import { supabase } from '../lib/supabase';
import { TemaProvider, useCargarPreferenciaTema, useTema } from '../context/TemaProvider';
import { useOrientacionPorDispositivo } from '../components/disposicion';
import { barraEstado } from '../components/barra-estado';
import { UltimoToque } from '../components/UltimoToque';
import { pintarBordes, prepararAppWeb } from '../lib/app-web';
import { sacarPrimeraImagen } from '../lib/primera-imagen';
import { WEB_ESTUDIANTES } from '../lib/version-web';

SplashScreen.preventAutoHideAsync().catch(() => {});

/** Cuánto se ve como mínimo la animación de arranque (ms). */
const DURACION_ARRANQUE = 1400;
configurarNotificaciones();

/**
 * Registra el celular para recibir notificaciones cuando hay sesión y
 * carrera, y abre la pantalla de la notificación que se tocó.
 */
function useNotificaciones(uid: string | null, lista: boolean, abrirRuta: (ruta: string, carreraId: string | null) => unknown) {
  const abrirRutaRef = useRef(abrirRuta);
  useEffect(() => {
    abrirRutaRef.current = abrirRuta;
  }, [abrirRuta]);
  const registrado = useRef<string | null>(null);
  const [reintento, setReintento] = useState(0);
  useEffect(() => {
    // Al cerrar sesión se borra el celular: al volver a entrar hay que registrarlo de nuevo.
    if (!uid) registrado.current = null;
    if (!uid || !lista || registrado.current === uid) return;
    let activo = true;
    const intentar = () =>
      // Sin cartel de permiso al entrar: se pide al activar un recordatorio o las notificaciones en Perfil (B5).
      registrarEsteCelular({ pedirPermiso: false })
        .catch(() => 'error' as const)
        .then((r) => {
          // Solo se da por registrado si el servidor lo confirmó (o si no hay
          // nada que registrar). Si falló, se reintenta al volver a la app.
          if (activo && r !== 'error') registrado.current = uid;
          return r;
        });
    intentar();
    const sub = AppState.addEventListener('change', (estado) => {
      if (estado === 'active' && registrado.current !== uid) intentar();
    });
    return () => {
      activo = false;
      sub.remove();
    };
  }, [uid, lista, reintento]);

  // Un cierre de sesión que falló a medias (incluso desde el bloqueo) pudo borrar
  // el registro: se olvida y el efecto de arriba vuelve a registrar el celular
  // en cuanto haya sesión lista. Se escucha siempre, sin depender del registro.
  useEffect(
    () =>
      alFallarSalida(() => {
        registrado.current = null;
        setReintento((n) => n + 1);
      }),
    [],
  );

  useEffect(() => {
    if (!lista || Platform.OS === 'web') return;
    const abrir = (r: Notifications.NotificationResponse | null) => {
      const ruta = rutaDeNotificacion(r);
      if (ruta) void abrirRutaRef.current(ruta, carreraDeNotificacion(r));
      // Para no volver a abrirla en el próximo arranque.
      if (r) Notifications.clearLastNotificationResponse();
    };
    // La app se abrió tocando una notificación.
    abrir(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(abrir);
    return () => sub.remove();
  }, [lista]);
}

function Navegacion({ recursosListos }: { recursosListos: boolean }) {
  const { fijarSesion, esquema } = useTema();
  const versionPrevia = useVersionPrevia();
  const { cargando, sesion, perfil, perfilPendiente, errorPerfil, bloqueado, recargarPerfil } = useSesion();
  // Sin sesión se ve el acceso, que va siempre en claro. Antes de dibujar, para que no parpadee.
  const haySesion = Boolean(sesion);
  useLayoutEffect(() => {
    fijarSesion({ cargando, haySesion });
  }, [cargando, haySesion, fijarSesion]);
  // En la web: el color de la barra de estado del iPhone acompaña lo que se ve arriba de todo.
  useEffect(() => {
    pintarBordes(sesion && !cargando ? fondos.franja : colorCarga('fondo'));
  }, [sesion, cargando, esquema]);
  const [arranqueVisto, setArranqueVisto] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setArranqueVisto(true), DURACION_ARRANQUE);
    return () => clearTimeout(t);
  }, []);
  // El CEQ vetó la cuenta: solo ve el motivo y la apelación (la base le corta todo lo demás). Un admin nunca está vetado.
  const vetada = perfil?.vetado === true && perfil.rol !== 'admin';
  // Recién con las pantallas montadas (después del arranque) se puede abrir la de una notificación.
  useAjustesReglamento(vetada ? null : (sesion?.user.id ?? null));
  const { abrir: abrirRuta, dialogo: dialogoNotificacion } = useAbrirNotificacion();
  useNotificaciones(sesion?.user.id ?? null, recursosListos && !cargando && arranqueVisto && !bloqueado && Boolean(perfil?.plan_id) && !vetada, abrirRuta);

  // Sin sesión el Stack se monta debajo del arranque: si después aparece una sesión mientras el arranque sigue
  // (por ejemplo al canjear el enlace de restablecer contraseña), no se desmonta, para no perder la ruta.
  const [navMontada, setNavMontada] = useState(false);
  useLayoutEffect(() => {
    if (!cargando && recursosListos && !sesion) setNavMontada(true);
  }, [cargando, recursosListos, sesion]);
  const [inicioVisible, setInicioVisible] = useState(false);
  const mostrarInicio = useCallback(() => setInicioVisible(true), []);
  const desdeAcceso = useRef(false);
  const [revelando, setRevelando] = useState(false);
  /** Lo último que se vio antes de la entrada fue el acceso, que es claro. Si fue el bloqueo o la elección de carrera, la entrada va como la app. */
  const [trasElAcceso, setTrasElAcceso] = useState(false);
  const terminar = useCallback(() => {
    setRevelando(false);
    setTrasElAcceso(false);
  }, []);
  // Al desbloquear, la pantalla de bloqueo se transforma en la app (ver SalidaBloqueo).
  const estabaBloqueado = useRef(false);
  const [desbloqueando, setDesbloqueando] = useState(false);
  const terminarDesbloqueo = useCallback(() => setDesbloqueando(false), []);
  // Si por algún motivo la transición no llega a montarse (por ejemplo, pantalla de error), no queda pendiente para después.
  useEffect(() => {
    if (!desbloqueando) return;
    const t = setTimeout(terminarDesbloqueo, 1500);
    return () => clearTimeout(t);
  }, [desbloqueando, terminarDesbloqueo]);
  useLayoutEffect(() => {
    if (cargando) return;
    const habia = estabaBloqueado.current;
    estabaBloqueado.current = Boolean(sesion) && bloqueado;
    if (habia && sesion && !bloqueado) setDesbloqueando(true);
    else if (!sesion || bloqueado) setDesbloqueando(false);
  }, [cargando, sesion, bloqueado]);
  useLayoutEffect(() => {
    if (cargando || !recursosListos) return;
    if (!sesion || bloqueado || (errorPerfil && !perfilPendiente)) {
      setInicioVisible(false);
      desdeAcceso.current = !sesion;
      setTrasElAcceso(!sesion);
      setRevelando(false);
    } else if (desdeAcceso.current) {
      desdeAcceso.current = false;
      setRevelando(true);
    }
  }, [cargando, recursosListos, sesion, bloqueado, errorPerfil, perfilPendiente]);

  // Al terminar de elegir la carrera por primera vez, a Inicio se entra igual que desde el acceso.
  const eligiendo = Boolean(sesion && !bloqueado && perfil && !perfilPendiente && !perfil.plan_id);
  const eligio = useRef(false);
  useLayoutEffect(() => {
    if (eligio.current && !eligiendo && sesion && !bloqueado && perfil?.plan_id) {
      setInicioVisible(false);
      setTrasElAcceso(false);
      setRevelando(true);
    }
    eligio.current = eligiendo;
  }, [eligiendo, sesion, bloqueado, perfil?.plan_id]);

  // Una notificación o enlace puede abrir otra ruta sin montar Inicio.
  useEffect(() => {
    if (!revelando || perfilPendiente || inicioVisible || !perfil?.plan_id) return;
    const limite = setTimeout(mostrarInicio, 1100);
    return () => clearTimeout(limite);
  }, [revelando, perfilPendiente, inicioVisible, perfil?.plan_id, mostrarInicio]);

  // La animación de arranque se ve al menos un momento, aunque la sesión cargue al toque.
  const carga = (
    <View key="carga" style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Arranque />
    </View>
  );
  if (!recursosListos || cargando || (!arranqueVisto && sesion && !navMontada)) {
    return <ArranqueActivo.Provider value={true}>{carga}</ArranqueActivo.Provider>;
  }
  if (sesion && bloqueado) return <Bloqueo />;

  // Sin perfil por un error de red: reintentar en vez de mandar al onboarding.
  if (sesion && !perfil && errorPerfil && !perfilPendiente) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: fondos.fondo }}>
        <EstadoVacio icono="cloud-offline-outline" titulo="Sin conexión" texto="No pudimos cargar tu perfil y este celular no tiene uno guardado de tu cuenta. Volvemos a probar solos cada tanto; también podés tocar Reintentar." />
        <Mensaje texto={errorPerfil} />
        <Boton texto="Reintentar" icono="refresh" onPress={recargarPerfil} />
      </View>
    );
  }

  // En la web, salvo en la versión para estudiantes, esto es solo el editor del administrador: nada de la app de los estudiantes.
  const soloEditorWeb = Platform.OS === 'web' && !MODO_DEMO && !WEB_ESTUDIANTES;
  if (soloEditorWeb && sesion && perfil && perfil.rol !== 'admin') {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: fondos.fondo }}>
        <EstadoVacio icono="lock-closed-outline" titulo="Esta web es para el equipo del CEQ" texto="La app para estudiantes está en el celular (Portal FCQ). Entrá con una cuenta de administración para usar el editor." />
        <Boton texto="Cerrar sesión" icono="log-out-outline" variante="secundario" onPress={() => { supabase.auth.signOut({ scope: 'local' }).catch(() => {}); }} />
      </View>
    );
  }
  // Sin perfil todavía (o sin fila de perfil) las rutas protegidas se redirigen entre sí: mejor esperar acá.
  if (soloEditorWeb && sesion && !perfil) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: 16, padding: 24, backgroundColor: fondos.fondo }}>
        {perfilPendiente ? <ActivityIndicator /> : <Mensaje texto="No encontramos el perfil de esta cuenta." />}
        <Boton texto="Cerrar sesión" icono="log-out-outline" variante="secundario" onPress={() => { supabase.auth.signOut({ scope: 'local' }).catch(() => {}); }} />
      </View>
    );
  }
  const conCarrera = Boolean(perfil?.plan_id) && !soloEditorWeb && !vetada;
  // La versión web para estudiantes no trae el panel, tampoco para quien administra.
  const esAdmin = perfil?.rol === 'admin' && !WEB_ESTUDIANTES && (conCarrera || soloEditorWeb);
  // Adónde ir cuando la pantalla abierta queda prohibida (p. ej. al iniciar
  // sesión). Sin esto, expo-router elige la primera pantalla libre, que podía
  // ser auth/pin, y quedaba en blanco.
  const inicio = !sesion ? '/login' : vetada && !soloEditorWeb ? '/vetada' : soloEditorWeb ? '/admin/editor' : conCarrera ? '/' : '/onboarding';
  return (
    <ArranqueActivo.Provider value={!arranqueVisto}>
    <InicioVisible.Provider value={revelando ? mostrarInicio : undefined}>
    {dialogoNotificacion}
    {WEB_ESTUDIANTES && <UltimoToque />}
    <Stack key={versionPrevia} screenOptions={({ route }) => ({ headerShown: false, contentStyle: { backgroundColor: fondos.fondo }, animation: animacionDePantalla(route.name, movimientoReducido()) })} screenLayout={WEB_ESTUDIANTES ? ({ route, children }) => (apareceEntera(route.name) ? <ApareceEntera>{children}</ApareceEntera> : <>{children}</>) : undefined}>
      <Stack.Protected guard={!sesion} redirectTo={inicio}>
        <Stack.Screen name="login" />
      </Stack.Protected>
      <Stack.Protected guard={Boolean(sesion) && vetada && !soloEditorWeb} redirectTo={inicio}>
        <Stack.Screen name="vetada" options={{ animation: 'none' }} />
      </Stack.Protected>
      <Stack.Protected guard={Boolean(sesion) && !conCarrera && !soloEditorWeb && !vetada} redirectTo={inicio}>
        <Stack.Screen name="onboarding" options={{ animation: 'none' }} />
      </Stack.Protected>
      <Stack.Protected guard={Boolean(sesion) && conCarrera} redirectTo={inicio}>
        {/* Las primeras aparecen de una; si se llega a las pestañas desde otra pantalla (irA), como cualquier otra. */}
        <Stack.Screen name="(tabs)" options={({ route, navigation }) => ({ animation: navigation.getState().routes[0]?.key === route.key ? 'none' : animacionDePantalla('pestanas', movimientoReducido()) })} />
        <Stack.Screen name="perfil" />
        <Stack.Screen name="cambiar-plan" />
        <Stack.Screen name="agregar-carrera" />
        <Stack.Screen name="pin" />
        <Stack.Screen name="materia/[id]" />
        <Stack.Screen name="apuntes/[id]" />
        <Stack.Screen name="firma/[id]" />
        <Stack.Screen name="extracto" />
        <Stack.Screen name="estadisticas" />
        <Stack.Screen name="calculadora-firma" />
        <Stack.Screen name="carnet" />
        <Stack.Screen name="carnet-validar" />
        <Stack.Screen name="verificar" />
        <Stack.Screen name="avisos" />
        <Stack.Screen name="aviso/[id]" />
        <Stack.Screen name="tramites" />
        <Stack.Screen name="contactos" />
        <Stack.Screen name="tutorias" />
        <Stack.Screen name="asistente" />
        <Stack.Screen name="calendario" />
        <Stack.Screen name="tramite/[id]" />
        <Stack.Screen name="finales-fechas" />
        <Stack.Screen name="finales-restantes" />
        <Stack.Screen name="invitacion-admin" />
        <Stack.Screen name="homologaciones" />
        <Stack.Screen name="cambio-plan" />
      </Stack.Protected>
      <Stack.Protected guard={Boolean(sesion) && esAdmin} redirectTo={inicio}>
        <Stack.Screen name="admin" />
      </Stack.Protected>
      {/* Política y términos: se leen con o sin sesión (desde el acceso y desde Perfil). */}
      <Stack.Screen name="privacidad" />
      <Stack.Screen name="terminos" />
      <Stack.Screen name="auth/callback" />
      {/* Enlace del correo "¿Olvidaste tu contraseña?" (con o sin sesión) y Cambiar contraseña. */}
      <Stack.Screen name="auth/restablecer" />
    </Stack>
    <FrenaToques />
    </InicioVisible.Provider>
    {/* Ventanitas de bienvenida: la primera vez que la cuenta entra (o al pedirlo desde el perfil). */}
    {conCarrera && <Recorrido />}
    {sesion && conCarrera && arranqueVisto && !revelando && !perfilPendiente && <BotonCurie />}
    {!arranqueVisto && carga}
    {desbloqueando && !revelando && <SalidaBloqueo terminar={terminarDesbloqueo} />}
    {sesion && arranqueVisto && (revelando || perfilPendiente) && (
      <EntradaPortal siempreClara={trasElAcceso} esperando={perfilPendiente || (conCarrera && !inicioVisible)} terminar={terminar} />
    )}
    </ArranqueActivo.Provider>
  );
}

/** La hora y la batería, claras sobre lo oscuro y al revés, desde la pantalla de carga. */
function BarraDeEstado() {
  const { oscuro } = useTema();
  useLayoutEffect(() => barraEstado.pedir(oscuro ? 'light' : 'dark'), [oscuro]);
  return null;
}

export default function RootLayout() {
  // El enlace del correo para recuperar el PIN se canjea acá, siempre montado:
  // así no se pierde si la app se bloquea o si todavía no hay pantalla esperando.
  useEffect(() => {
    Linking.getInitialURL().then(recibirEnlacePin).catch(() => {});
    const sub = Linking.addEventListener('url', ({ url }) => recibirEnlacePin(url));
    return () => sub.remove();
  }, []);
  useEffect(() => prepararAppWeb(), []);
  useOrientacionPorDispositivo();
  const tema = useCargarPreferenciaTema();
  const [fuentesListas, errorFuentes] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  const listo = (fuentesListas || Boolean(errorFuentes)) && tema.lista;
  // En el celular no se dibuja nada hasta tener la letra: Android mide con otra lo que se escribe antes, guarda esa
  // medida y "Portal FCQ" quedaba más angosto y con la Q cortada, en la carga y también en el acceso. Mientras tanto
  // se sigue viendo la primera imagen. Un navegador vuelve a medir solo, así que en la web no se espera.
  const seDibuja = Platform.OS === 'web' ? tema.lista : listo;

  useEffect(() => {
    if (!seDibuja) return;
    const cuadro = requestAnimationFrame(() => {
      SplashScreen.hideAsync().catch(() => {});
      sacarPrimeraImagen();
    });
    return () => cancelAnimationFrame(cuadro);
  }, [seDibuja]);

  if (!seDibuja) return null;

  return (
    <SafeAreaProvider>
      <TemaProvider inicial={tema.inicial}>
        <SesionProvider>
          <BarraDeEstado />
          <RecorridoProvider>
            <PreviaEditor>
              <Navegacion recursosListos={listo} />
            </PreviaEditor>
          </RecorridoProvider>
        </SesionProvider>
      </TemaProvider>
    </SafeAreaProvider>
  );
}
