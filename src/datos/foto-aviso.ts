/**
 * Achica una foto elegida del teléfono antes de subirla: una foto de cámara pesa varios MB y
 * el plan gratis de Supabase tiene poco lugar. Sale siempre como JPG de hasta 1600 px.
 */
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';
import { tamanoAchicado } from '../lib/aviso-formato';

async function pesoDe(uri: string): Promise<number | null> {
  if (Platform.OS === 'web') return (await (await fetch(uri)).blob()).size;
  const { File } = await import('expo-file-system');
  return new File(uri).size ?? null;
}

/** Devuelve la foto achicada (uri + tipo) o lanza un Error con un texto para la persona. */
export async function prepararFotoAviso(uri: string, maxBytes: number): Promise<{ uri: string; tipo: 'image/jpeg' }> {
  // Se prueba con calidad y tamaño decrecientes hasta que entre en el máximo.
  for (const [lado, calidad] of [[1600, 0.8], [1280, 0.7], [960, 0.6]] as const) {
    const base = await ImageManipulator.manipulate(uri).renderAsync();
    const nuevo = tamanoAchicado(base.width, base.height, lado);
    const ctx = ImageManipulator.manipulate(base);
    if (nuevo) ctx.resize(nuevo);
    const hecho = await (await ctx.renderAsync()).saveAsync({ compress: calidad, format: SaveFormat.JPEG });
    const peso = await pesoDe(hecho.uri);
    if (peso === null || peso <= maxBytes) return { uri: hecho.uri, tipo: 'image/jpeg' };
  }
  throw new Error('No se pudo achicar la foto lo suficiente. Probá con otra.');
}
