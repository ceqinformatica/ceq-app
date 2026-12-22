import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, useFonts } from '@expo-google-fonts/inter';
import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import { alFallarSalida, recibirEnlacePin } from '../lib/auth';
import { Animated, AppState, Easing, Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Bloqueo } from '../components/Bloqueo';
import { Recorrido } from '../components/Recorrido';
import { Arranque } from '../components/Arranque';
import { movimientoReducido } from '../components/movimiento';
import { COLORES_OLA, OlaTransicion } from '../components/OlaTransicion';
import { Boton, EstadoVacio, Mensaje } from '../components/ui';
import { SesionProvider, useSesion } from '../context/SesionProvider';
import { configurarNotificaciones, registrarEsteCelular, rutaDeNotificacion } from '../lib/notificaciones';
import { esquemaActual, fondos } from '../tema';
import { useAjustesReglamento } from '../datos/reglamento';
import { RecorridoProvider } from '../context/RecorridoProvider';
import { TemaProvider, useCargarPreferenciaTema, useTema } from '../context/TemaProvider';
import { useOrientacionPorDispositivo } from '../components/disposicion';

SplashScreen.preventAutoHideAsync().catch(() => {});

/** Cuánto se ve como mínimo la animación de arranque (ms). */
const DURACION_ARRANQUE = 1400;
configurarNotificaciones();

/**
 * Registra el celular para recibir notificaciones cuando hay sesión y
 * carrera, y abre la pantalla de la notificación que se tocó.
 */
function useNotificaciones(uid: string | null, lista: boolean) {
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
      if (ruta) router.push(ruta as never);
      // Para no volver a abrirla en el próximo arranque.
      if (r) Notifications.clearLastNotificationResponse();
    };
    // La app se abrió tocando una notificación.
    abrir(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(abrir);
    return () => sub.remove();
  }, [lista]);
}

/**
 * Del arranque a la app con el mismo efecto del acceso: cuando la sesión está lista (y la
 * animación de arranque se vio un momento), una cortina de ondas sube y tapa el arranque, se
 * monta la app y las ondas se van. Así las transiciones funcionan desde que la app empieza a cargar.
 */
function Navegacion() {
  const { cargando, sesion } = useSesion();
  // Los ajustes del reglamento se piden ya durante el arranque (antes de que Inicio calcule la firma).
  useAjustesReglamento(sesion?.user.id ?? null);
  const [arranqueVisto, setArranqueVisto] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setArranqueVisto(true), DURACION_ARRANQUE);
    return () => clearTimeout(t);
  }, []);
  const listo = !cargando && arranqueVisto;
  // 'arranque' → 'app' (ya tapado, se monta la app) → 'fin' (la cortina ya se fue).
  const [fase, setFase] = useState<'arranque' | 'app' | 'fin'>('arranque');
  const ola = useRef(new Animated.Value(0)).current;
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
      ola.stopAnimation();
    };
  }, [ola]);
  useEffect(() => {
    if (!listo || fase !== 'arranque') return;
    if (movimientoReducido()) {
      setFase('fin');
      return;
    }
    const nativo = Platform.OS !== 'web';
    const curva = Easing.bezier(0.4, 0, 0.2, 1);
    Animated.timing(ola, { toValue: 0.5, duration: 420, easing: curva, useNativeDriver: nativo }).start(({ finished }) => {
      if (!finished || !vivo.current) return;
      setFase('app');
      // Dos cuadros de espera: que la app ya esté dibujada cuando la cortina empiece a irse.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!vivo.current) return;
        Animated.timing(ola, { toValue: 1, duration: 480, easing: curva, useNativeDriver: nativo }).start(() => {
          if (vivo.current) setFase('fin');
        });
      }));
    });
  }, [listo, fase, ola]);
  const oscuro = esquemaActual() === 'oscuro';
  return (
    <View style={{ flex: 1, overflow: 'hidden' }}>
      {fase === 'arranque' ? <Arranque /> : <NavegacionInterna arranqueVisto recorridoVisible={fase === 'fin'} />}
      {fase !== 'fin' && <OlaTransicion ola={ola} activa colores={oscuro ? COLORES_OLA_OSCURO : COLORES_OLA} />}
    </View>
  );
}

const COLORES_OLA_OSCURO = ['#2878A8', '#163248', '#0A1620'] as const;

function NavegacionInterna({ arranqueVisto, recorridoVisible }: { arranqueVisto: boolean; recorridoVisible: boolean }) {
  const { fijarSoloClaro } = useTema();
  const { cargando, sesion, perfil, errorPerfil, bloqueado, recargarPerfil } = useSesion();
  // Acceso (sin sesión) y bloqueo van siempre en claro, como la maqueta. Antes de dibujar, para que no parpadee.
  const soloClaro = !cargando && (!sesion || bloqueado);
  useLayoutEffect(() => {
    fijarSoloClaro(soloClaro);
  }, [soloClaro, fijarSoloClaro]);
  // Recién con las pantallas montadas (después del arranque) se puede abrir la de una notificación.
  useNotificaciones(sesion?.user.id ?? null, !cargando && arranqueVisto && !bloqueado && Boolean(perfil?.plan_id));

  // La animación de arranque se ve al menos un momento, aunque la sesión cargue al toque.
  if (cargando || !arranqueVisto) return <Arranque />;
  if (sesion && bloqueado) return <Bloqueo />;

  // Sin perfil por un error de red: reintentar en vez de mandar al onboarding.
  if (sesion && !perfil && errorPerfil) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: fondos.fondo }}>
        <EstadoVacio icono="cloud-offline-outline" titulo="Sin conexión" texto="No pudimos cargar tu perfil y este celular no tiene uno guardado de tu cuenta. Volvemos a probar solos cada tanto; también podés tocar Reintentar." />
        <Mensaje texto={errorPerfil} />
        <Boton texto="Reintentar" icono="refresh" onPress={recargarPerfil} />
      </View>
    );
  }

  const conCarrera = Boolean(perfil?.plan_id);
  const esAdmin = conCarrera && perfil?.rol === 'admin';
  // Adónde ir cuando la pantalla abierta queda prohibida (p. ej. al iniciar
  // sesión). Sin esto, expo-router elige la primera pantalla libre, que podía
  // ser auth/pin, y quedaba en blanco.
  const inicio = !sesion ? '/login' : conCarrera ? '/' : '/onboarding';
  return (
    <>
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: fondos.fondo }, animation: 'slide_from_right' }}>
      <Stack.Protected guard={!sesion} redirectTo={inicio}>
        <Stack.Screen name="login" />
      </Stack.Protected>
      <Stack.Protected guard={Boolean(sesion) && !conCarrera} redirectTo={inicio}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={Boolean(sesion) && conCarrera} redirectTo={inicio}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="perfil" />
        <Stack.Screen name="cambiar-plan" />
        <Stack.Screen name="pin" />
        <Stack.Screen name="materia/[id]" />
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
        <Stack.Screen name="calendario" />
        <Stack.Screen name="tramite/[id]" />
        <Stack.Screen name="finales-fechas" />
        <Stack.Screen name="finales-restantes" />
        <Stack.Screen name="invitacion-admin" />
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
    {/* Ventanitas de bienvenida: la primera vez que la cuenta entra (o al pedirlo desde el perfil). */}
    {conCarrera && recorridoVisible && <Recorrido />}
    </>
  );
}

export default function RootLayout() {
  // El enlace del correo para recuperar el PIN se canjea acá, siempre montado:
  // así no se pierde si la app se bloquea o si todavía no hay pantalla esperando.
  useEffect(() => {
    Linking.getInitialURL().then(recibirEnlacePin).catch(() => {});
    const sub = Linking.addEventListener('url', ({ url }) => recibirEnlacePin(url));
    return () => sub.remove();
  }, []);
  useOrientacionPorDispositivo();
  const tema = useCargarPreferenciaTema();
  const [fuentesListas, errorFuentes] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  const listo = (fuentesListas || Boolean(errorFuentes)) && tema.lista;

  useEffect(() => {
    if (listo) SplashScreen.hideAsync().catch(() => {});
  }, [listo]);

  if (!listo) return null;

  return (
    <SafeAreaProvider>
      <TemaProvider inicial={tema.inicial}>
        <SesionProvider>
          <StatusBar style="light" />
          <RecorridoProvider>
            <Navegacion />
          </RecorridoProvider>
        </SesionProvider>
      </TemaProvider>
    </SafeAreaProvider>
  );
}
