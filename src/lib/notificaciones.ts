/**
 * Notificaciones push (Expo). El celular pide permiso, obtiene su token y
 * lo guarda en Supabase con registrar_dispositivo(). El envío lo hace la
 * base cada minuto (ver supabase/migrations/*_notificaciones.sql).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { MODO_DEMO } from '../datos/demo';
import { rutaSegura } from './programacion';
import { supabase } from './supabase';

const CLAVE_TOKEN = 'ceq.push.token';
const CLAVE_PERMISO_PEDIDO = 'ceq.push.permiso-pedido';

/** 'sin_servicios': celular sin servicios de Google (p. ej. Huawei nuevos), no puede recibir push. */
export type EstadoRegistro = 'activo' | 'sin_permiso' | 'no_disponible' | 'sin_servicios' | 'error';

/**
 * true/false si se pudo averiguar si el celular tiene los servicios de Google
 * Play (las notificaciones push de Android pasan por ellos); null si no se sabe.
 */
export async function tieneServiciosDeGoogle(): Promise<boolean | null> {
  if (Platform.OS !== 'android') return null;
  try {
    const { GoogleSignin } = require('@react-native-google-signin/google-signin') as typeof import('@react-native-google-signin/google-signin');
    return await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: false });
  } catch (e) {
    // Solo PLAY_SERVICES_NOT_AVAILABLE dice que faltan (o no andan) los
    // servicios de Google; sin el módulo nativo (Expo Go) u otro error, no se sabe.
    return (e as { code?: string })?.code === 'PLAY_SERVICES_NOT_AVAILABLE' ? false : null;
  }
}

/** Con la app abierta también se muestra el aviso arriba. */
export function configurarNotificaciones() {
  if (Platform.OS === 'web') return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
  if (Platform.OS === 'android') {
    Notifications.setNotificationChannelAsync('avisos', {
      name: 'Avisos del CEQ',
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: '#2A8FCC',
    }).catch(() => {});
    Notifications.setNotificationChannelAsync('recordatorios', {
      name: 'Recordatorios de mi agenda',
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: '#2A8FCC',
    }).catch(() => {});
  }
}

/**
 * true si el celular no deja mostrar las notificaciones de la app (sin pedir
 * permiso). Igual que Perfil: en la web, el modo demo o sin un celular real, false.
 */
export async function notificacionesBloqueadas(): Promise<boolean> {
  if (MODO_DEMO || Platform.OS === 'web' || !Device.isDevice) return false;
  const { status } = await Notifications.getPermissionsAsync();
  return status !== 'granted';
}

/**
 * Pide permiso (solo la primera vez muestra el cartel del sistema) y
 * guarda el token del celular a nombre del usuario actual.
 */
export async function registrarEsteCelular({ pedirPermiso = true } = {}): Promise<EstadoRegistro> {
  if (MODO_DEMO || Platform.OS === 'web' || !Device.isDevice) return 'no_disponible';
  try {
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted' && pedirPermiso) ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return 'sin_permiso';
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    const { error } = await supabase.rpc('registrar_dispositivo', { p_token: token, p_plataforma: Platform.OS });
    if (error) return 'error';
    await AsyncStorage.setItem(CLAVE_TOKEN, token).catch(() => {});
    return 'activo';
  } catch {
    // Sin servicios de Google (Huawei) no hay token posible: no es un error
    // pasajero, así que no se reintenta. Si no, por ejemplo: el APK se compiló
    // sin la configuración de Firebase.
    if ((await tieneServiciosDeGoogle()) === false) return 'sin_servicios';
    return 'error';
  }
}

/**
 * Pide el permiso de notificaciones una sola vez por celular (con la app ya explicada).
 * Si falla por red no se da por pedido y se reintenta la próxima vez.
 */
export async function pedirPermisoUnaVez(): Promise<EstadoRegistro | null> {
  if (MODO_DEMO || Platform.OS === 'web') return null;
  const ya = await AsyncStorage.getItem(CLAVE_PERMISO_PEDIDO).catch(() => null);
  if (ya) return null;
  const r = await registrarEsteCelular();
  if (r !== 'error') await AsyncStorage.setItem(CLAVE_PERMISO_PEDIDO, '1').catch(() => {});
  return r;
}

/**
 * Al cerrar sesión: este celular deja de recibir lo de esta cuenta. Si el
 * servidor no confirma la baja, lanza el error y conserva el token guardado
 * para poder reintentar (el cierre de sesión no sigue adelante).
 */
export async function olvidarEsteCelular() {
  if (MODO_DEMO) return;
  const token = await AsyncStorage.getItem(CLAVE_TOKEN).catch(() => null);
  if (!token) return;
  const { error } = await supabase.from('dispositivos').delete().eq('token', token);
  if (error) throw error;
  await AsyncStorage.removeItem(CLAVE_TOKEN).catch(() => {});
}

/** Pantalla que hay que abrir al tocar una notificación (o null). */
export function rutaDeNotificacion(r: Notifications.NotificationResponse | null): string | null {
  return rutaSegura(r?.notification.request.content.data?.ruta);
}
