import AsyncStorage from '@react-native-async-storage/async-storage';
import { claveHistorial, leerHistorial, PREFIJO_HISTORIAL, textoHistorial, type MensajeGuardado } from '../lib/historial-curie';

/** null = no se pudo leer (distinto de "no hay nada": en ese caso no se pisa lo guardado). */
export async function cargarHistorialCurie(uid: string): Promise<MensajeGuardado[] | null> {
  try {
    return leerHistorial(await AsyncStorage.getItem(claveHistorial(uid)));
  } catch {
    return null;
  }
}

export async function guardarHistorialCurie(uid: string, mensajes: MensajeGuardado[]): Promise<void> {
  if (mensajes.length === 0) return borrarHistorialCurie(uid);
  await AsyncStorage.setItem(claveHistorial(uid), textoHistorial(mensajes)).catch(() => {});
}

export async function borrarHistorialCurie(uid: string): Promise<void> {
  await AsyncStorage.removeItem(claveHistorial(uid));
}

/** Al cerrar sesión o eliminar la cuenta: se borra el de todas las cuentas de este celular. */
export async function borrarTodosLosHistorialesCurie(): Promise<void> {
  try {
    const claves = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIJO_HISTORIAL));
    if (claves.length) await AsyncStorage.multiRemove(claves);
  } catch { /* sin historial que borrar */ }
}
