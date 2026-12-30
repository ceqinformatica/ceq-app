import { nombreArchivoPdf } from './abrir-pdf-nombre';

export { nombreArchivoPdf };

/** En la web el navegador abre el PDF en una pestaña nueva. */
export async function abrirArchivoPdf(url: string, _titulo: string): Promise<void> {
  window.open(url, '_blank', 'noopener');
}

/** En la web se descarga con el nombre del horario. */
export async function guardarArchivoPdf(url: string, titulo: string): Promise<boolean> {
  const r = await fetch(url).catch(() => null);
  if (!r?.ok) throw new Error('No se pudo bajar el PDF. Probá de nuevo con internet.');
  const local = URL.createObjectURL(await r.blob());
  const a = document.createElement('a');
  a.href = local;
  a.download = nombreArchivoPdf(titulo);
  a.click();
  setTimeout(() => URL.revokeObjectURL(local), 60_000);
  return true;
}
