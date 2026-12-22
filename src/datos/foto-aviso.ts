/**
 * Achica una foto elegida del teléfono antes de subirla: una foto de cámara pesa varios MB y
 * el plan gratis de Supabase tiene poco lugar. Sale de hasta 1600 px; si la foto tiene
 * transparencia (PNG o WebP) se conserva, y solo pasa a JPG si no entra en el peso máximo.
 */
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Image, Platform } from 'react-native';
import { LADO_MAX_FOTO, tamanoAchicado } from '../lib/aviso-formato';

/** Un JPG que ya es liviano se sube tal cual; los más pesados se vuelven a guardar con menos calidad. */
const JPG_LIVIANO = 800 * 1024;

async function pesoDe(uri: string): Promise<number | null> {
  if (Platform.OS === 'web') return (await (await fetch(uri)).blob()).size;
  const { File } = await import('expo-file-system');
  return new File(uri).size ?? null;
}

const medir = (uri: string) => new Promise<{ w: number; h: number } | null>((ok) => Image.getSize(uri, (w, h) => ok({ w, h }), () => ok(null)));

type Tipo = 'image/jpeg' | 'image/png' | 'image/webp';

/** Devuelve la foto lista para subir (uri + tipo) o lanza un Error con un texto para la persona. */
export async function prepararFotoAviso(uri: string, mime: string | undefined, maxBytes: number): Promise<{ uri: string; tipo: Tipo }> {
  const conTransparencia = /png|webp/i.test(mime ?? '');
  const tipoOriginal: Tipo = /png/i.test(mime ?? '') ? 'image/png' : /webp/i.test(mime ?? '') ? 'image/webp' : 'image/jpeg';
  const dim = await medir(uri);
  const peso = await pesoDe(uri);
  const entra = !!dim && !tamanoAchicado(dim.w, dim.h) && peso !== null;
  // Ya está del tamaño justo: se sube sin tocarla (así no se pierde calidad ni transparencia).
  if (entra && peso <= (conTransparencia ? maxBytes : Math.min(maxBytes, JPG_LIVIANO))) return { uri, tipo: tipoOriginal };

  // Con transparencia se prueba primero PNG; después, y siempre en las fotos comunes, JPG con calidad decreciente.
  const intentos: [number, SaveFormat, number][] = [
    ...(conTransparencia ? ([[LADO_MAX_FOTO, SaveFormat.PNG, 1], [1280, SaveFormat.PNG, 1]] as [number, SaveFormat, number][]) : []),
    [LADO_MAX_FOTO, SaveFormat.JPEG, 0.8],
    [1280, SaveFormat.JPEG, 0.7],
    [960, SaveFormat.JPEG, 0.6],
  ];
  for (const [lado, formato, calidad] of intentos) {
    // maxWidth/maxHeight achican al abrir la foto (sin cargar el original entero en memoria).
    const ref = await ImageManipulator.manipulate(uri, { maxWidth: lado, maxHeight: lado }).renderAsync();
    const hecho = await ref.saveAsync({ compress: calidad, format: formato });
    const p = await pesoDe(hecho.uri);
    if (p === null || p <= maxBytes) return { uri: hecho.uri, tipo: formato === SaveFormat.PNG ? 'image/png' : 'image/jpeg' };
  }
  throw new Error('No se pudo achicar la foto lo suficiente. Probá con otra.');
}
