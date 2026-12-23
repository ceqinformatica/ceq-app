import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { nombreArchivoPdf } from './abrir-pdf-nombre';

export { nombreArchivoPdf };


/**
 * Baja el PDF a la memoria temporal del teléfono y lo abre con el visor del
 * celular (menú "Abrir con"). Así nunca se ve la dirección del servidor
 * (supabase.co) y el archivo se llama como el horario, no como un número.
 */
export async function abrirArchivoPdf(url: string, titulo: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Tu teléfono no permite abrir archivos desde la app.');
  const destino = new File(Paths.cache, nombreArchivoPdf(titulo));
  if (destino.exists) destino.delete();
  const archivo = await File.downloadFileAsync(url, destino);
  await Sharing.shareAsync(archivo.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: titulo });
}
