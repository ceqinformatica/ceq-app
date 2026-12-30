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
import { clasificarPermiso, debePedirAlAbrirAvisos, type EstadoPermiso } from './permiso-notificaciones';
import { rutaSegura } from './programacion';
import { conCuenta, supabase } from './supabase';
import type { Cuenta } from './cuenta-abierta';
import { WEB_ESTUDIANTES } from './version-web';

const CLAVE_TOKEN = 'ceq.push.token';
const CLAVE_PERMISO_AVISOS = 'ceq.permiso.avisos.v1';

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
 * Cómo está el permiso en este celular. En el editor web, el modo demo o sin un celular real, 'concedido' (no hay nada
 * que pedir). En la versión web para estudiantes, 'bloqueado': no llega ninguna, y las pantallas no la prometen.
 */
export async function estadoPermiso(): Promise<EstadoPermiso> {
  if (WEB_ESTUDIANTES) return 'bloqueado';
  if (MODO_DEMO || Platform.OS === 'web' || !Device.isDevice) return 'concedido';
  return clasificarPermiso(await Notifications.getPermissionsAsync());
}

/**
 * true si el celular ya no deja mostrar las notificaciones de la app y solo
 * se activan desde los ajustes del teléfono. Si todavía no se pidió el
 * permiso, false: se pide al activar un recordatorio (B5).
 */
export async function notificacionesBloqueadas(): Promise<boolean> {
  return (await estadoPermiso()) === 'bloqueado';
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
 * Al activar un recordatorio (o las notificaciones en Perfil): si el permiso
 * todavía no se pidió, ahora sale el cartel del sistema y se registra el
 * celular. Antes se pedía apenas se entraba a la app (auditoría externa, B5).
 * Devuelve cómo quedó: 'activo' si va a llegar el aviso.
 */
export async function pedirPermisoAlActivar(): Promise<EstadoRegistro> {
  if (MODO_DEMO || Platform.OS === 'web' || !Device.isDevice) return 'no_disponible';
  // Ya se le preguntó: al abrir Avisos no se repite el cartel (en Android, tras un "no" se podría volver a pedir).
  await AsyncStorage.setItem(CLAVE_PERMISO_AVISOS, '1').catch(() => {});
  // También con el permiso ya dado se registra: si el registro al abrir falló, recién así llega el aviso.
  return registrarEsteCelular({ pedirPermiso: true });
}

/**
 * La primera vez que alguien con sesión abre Avisos: si el permiso todavía no
 * se pidió, sale el cartel del sistema y se registra el celular. Se anota en
 * el celular para no volver a preguntar al entrar. Devuelve null si no hizo nada.
 */
export async function pedirPermisoAlAbrirAvisos(conSesion: boolean): Promise<EstadoRegistro | null> {
  if (MODO_DEMO || Platform.OS === 'web' || !Device.isDevice) return null;
  try {
    const yaSePidio = (await AsyncStorage.getItem(CLAVE_PERMISO_AVISOS).catch(() => null)) != null;
    if (!debePedirAlAbrirAvisos(await estadoPermiso(), yaSePidio, conSesion)) return null;
    await AsyncStorage.setItem(CLAVE_PERMISO_AVISOS, '1').catch(() => {});
    return await registrarEsteCelular({ pedirPermiso: true });
  } catch {
    return null;
  }
}

/**
 * Al cerrar sesión: este celular deja de recibir lo de esta cuenta. Si el
 * servidor no confirma la baja, lanza el error y conserva el token guardado
 * para poder reintentar (el cierre de sesión no sigue adelante).
 */
export async function olvidarEsteCelular(miCuenta: Cuenta) {
  if (MODO_DEMO) return;
  const token = await AsyncStorage.getItem(CLAVE_TOKEN).catch(() => null);
  if (!token) return;
  const { error } = await conCuenta(miCuenta).from('dispositivos').delete().eq('token', token);
  if (error) throw error;
  await AsyncStorage.removeItem(CLAVE_TOKEN).catch(() => {});
}

/** Pantalla que hay que abrir al tocar una notificación (o null). */
export function rutaDeNotificacion(r: Notifications.NotificationResponse | null): string | null {
  return rutaSegura(r?.notification.request.content.data?.ruta);
}

/** Carrera a la que iba dirigida la notificación, si iba a una sola (o null). */
export function carreraDeNotificacion(r: Notifications.NotificationResponse | null): string | null {
  const carrera = r?.notification.request.content.data?.carrera;
  return typeof carrera === 'string' && carrera ? carrera : null;
}
