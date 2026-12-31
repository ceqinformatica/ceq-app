import { File, Paths } from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { nombreArchivoPdf } from './abrir-pdf-nombre';
import { conSelectorPropio } from './selector-propio';

export { nombreArchivoPdf };

/** Baja el PDF a la memoria temporal del teléfono, con el nombre del horario. */
const bajar = (url: string, titulo: string) =>
  File.downloadFileAsync(url, new File(Paths.cache, nombreArchivoPdf(titulo)), { idempotent: true }).catch(() => {
    throw new Error('No se pudo bajar el PDF. Probá de nuevo con internet.');
  });

const compartir = (archivo: File, titulo: string) => Sharing.shareAsync(archivo.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: titulo });

/**
 * Baja el PDF a la memoria temporal del teléfono y lo abre en el visor del
 * celular (Android: app de PDF; iPhone: vista rápida). Así nunca se ve la
 * dirección del servidor (supabase.co) y el archivo se llama como el horario,
 * no como un número. Si el teléfono no tiene visor, ofrece compartirlo.
 */
export async function abrirArchivoPdf(url: string, titulo: string): Promise<void> {
  const archivo = await bajar(url, titulo);
  const opciones = { mimeType: 'application/pdf' };
  if (await archivo.canPreview(opciones)) {
    await archivo.preview({ ...opciones, title: titulo });
  } else if (await Sharing.isAvailableAsync()) {
    await compartir(archivo, titulo);
  } else {
    throw new Error('Tu teléfono no tiene una app para abrir PDF.');
  }
}

/**
 * Guarda el PDF en el celular, donde la persona elija: abre el "Guardar" de
 * Android (que arranca en Descargas) con el nombre ya puesto. El visor solo
 * muestra una copia temporal y no todos los visores dejan guardarla. Devuelve
 * false si se arrepintió.
 */
export async function guardarArchivoPdf(url: string, titulo: string): Promise<boolean> {
  const archivo = await bajar(url, titulo);
  if (Platform.OS !== 'android') {
    await compartir(archivo, titulo);
    return true;
  }
  let elegido: IntentLauncher.IntentLauncherResult;
  try {
    // Como selector propio: al volver no pide el PIN.
    elegido = await conSelectorPropio(() =>
      IntentLauncher.startActivityAsync('android.intent.action.CREATE_DOCUMENT', {
        category: 'android.intent.category.OPENABLE',
        type: 'application/pdf',
        extra: { 'android.intent.extra.TITLE': nombreArchivoPdf(titulo) },
      }),
    );
  } catch {
    // Celular sin la pantalla de guardar: se ofrece compartirlo (a Drive, a Archivos).
    await compartir(archivo, titulo);
    return true;
  }
  if (elegido.resultCode !== IntentLauncher.ResultCode.Success || !elegido.data) return false;
  try {
    await new File(elegido.data).write(await archivo.bytes());
  } catch {
    throw new Error('No se pudo guardar el PDF. Probá en otra carpeta.');
  }
  return true;
}
