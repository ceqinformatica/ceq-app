import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { nombreArchivoPdf } from './abrir-pdf-nombre';

export { nombreArchivoPdf };

/**
 * Baja el PDF a la memoria temporal del teléfono y lo abre en el visor del
 * celular (Android: app de PDF; iPhone: vista rápida). Así nunca se ve la
 * dirección del servidor (supabase.co) y el archivo se llama como el horario,
 * no como un número. Si el teléfono no tiene visor, ofrece compartirlo.
 */
export async function abrirArchivoPdf(url: string, titulo: string): Promise<void> {
  const destino = new File(Paths.cache, nombreArchivoPdf(titulo));
  const archivo = await File.downloadFileAsync(url, destino, { idempotent: true }).catch(() => {
    throw new Error('No se pudo bajar el PDF. Probá de nuevo con internet.');
  });
  const opciones = { mimeType: 'application/pdf' };
  if (await archivo.canPreview(opciones)) {
    await archivo.preview({ ...opciones, title: titulo });
  } else if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(archivo.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: titulo });
  } else {
    throw new Error('Tu teléfono no tiene una app para abrir PDF.');
  }
}
