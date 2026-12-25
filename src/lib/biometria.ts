import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { modoGuardado, valorModo, type ModoDesbloqueo, type OpcionesDispositivo } from './desbloqueo';
import { clavesPin } from './pin';
import { cuentaActual } from './pinGuardado';

/**
 * Desbloqueo con huella o rostro o, si el dispositivo no se los presta a las
 * apps, con su bloqueo de pantalla (PIN, patrón o contraseña).
 *
 * Los datos biométricos nunca salen del celular: el sistema operativo solo
 * responde "sí, es el dueño". La preferencia se guarda cifrada en el celular,
 * por cuenta (como el PIN): si en el mismo celular se entra con otra cuenta,
 * esa no pide la huella de la primera.
 */
/** Antes la huella era una sola para todo el celular. */
const LEGADO = 'ceq_biometria_activa';

const clave = () => clavesPin(cuentaActual())?.biometria ?? null;

/**
 * La huella guardada a la vieja (una para todo el celular) pasa a la primera
 * cuenta que entra, como el PIN viejo: casi siempre es la del dueño que la
 * activó. Así ninguna cuenta que se bloqueaba deja de bloquearse.
 */
async function migrarLegado(c: string) {
  if ((await SecureStore.getItemAsync(LEGADO)) !== '1') return;
  await SecureStore.setItemAsync(c, '1');
  await SecureStore.deleteItemAsync(LEGADO);
}

export async function biometriaDisponible(): Promise<OpcionesDispositivo & { nombre: string }> {
  if (Platform.OS === 'web') return { disponible: false, nombre: 'Biometría', bloqueoPantalla: false };
  const [hardware, registrada, tipos, nivel] = await Promise.all([
    LocalAuthentication.hasHardwareAsync(),
    LocalAuthentication.isEnrolledAsync(),
    LocalAuthentication.supportedAuthenticationTypesAsync(),
    // Si esto falla, la huella y el rostro siguen andando igual.
    LocalAuthentication.getEnrolledLevelAsync().catch(() => LocalAuthentication.SecurityLevel.NONE),
  ]);
  const rostro = tipos.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
  return { disponible: hardware && registrada, nombre: rostro ? 'reconocimiento facial' : 'huella', bloqueoPantalla: nivel >= LocalAuthentication.SecurityLevel.SECRET };
}

/** Con qué se abre la app en este dispositivo, además del PIN. null si no se activó nada. */
export async function modoActivo(): Promise<ModoDesbloqueo | null> {
  if (Platform.OS === 'web') return null;
  const c = clave();
  if (!c) return null;
  await migrarLegado(c).catch(() => {});
  return modoGuardado(await SecureStore.getItemAsync(c));
}

/**
 * Solo la huella o el rostro. El bloqueo de pantalla no cuenta: abre la app,
 * pero no alcanza para crear un PIN nuevo (ver ConfirmarCuenta).
 */
export async function biometriaActiva(): Promise<boolean> {
  return (await modoActivo()) === 'biometria';
}

export async function verificarIdentidad(motivo = 'Desbloqueá Portal FCQ'): Promise<boolean> {
  const r = await LocalAuthentication.authenticateAsync({
    promptMessage: motivo,
    cancelLabel: 'Cancelar',
    disableDeviceFallback: false,
  });
  return r.success;
}

/** Activa la huella, el rostro o el bloqueo de pantalla solo si el dueño lo confirma en ese momento. */
export async function activarBiometria(modo: ModoDesbloqueo = 'biometria'): Promise<boolean> {
  const ok = await verificarIdentidad('Confirmá para activar el desbloqueo');
  const c = clave();
  if (!c) return false;
  if (ok) await SecureStore.setItemAsync(c, valorModo(modo));
  return ok;
}

export async function desactivarBiometria() {
  const c = clave();
  if (c) await SecureStore.deleteItemAsync(c);
}
