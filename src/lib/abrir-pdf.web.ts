export { nombreArchivoPdf } from './abrir-pdf-nombre';

/** En la web el navegador abre el PDF en una pestaña nueva. */
export async function abrirArchivoPdf(url: string, _titulo: string): Promise<void> {
  window.open(url, '_blank', 'noopener');
}
