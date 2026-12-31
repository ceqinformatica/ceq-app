import { abrirEnlace, compartirEnElNavegador } from './abrir-enlace.web';
import { nombreArchivoPdf } from './abrir-pdf-nombre';
import { ES_COMPUTADORA } from './almacen-web';
import { WEB_ESTUDIANTES } from './version-web';

export { nombreArchivoPdf };

/** En la web el navegador abre el PDF en una pestaña nueva. */
export async function abrirArchivoPdf(url: string, _titulo: string): Promise<void> {
  if (WEB_ESTUDIANTES) await abrirEnlace(url);
  else window.open(url, '_blank', 'noopener');
}

/** Se descarga con el nombre del horario. En el iPhone, con el menú de compartir, que tiene "Guardar en Archivos". */
export async function guardarArchivoPdf(url: string, titulo: string): Promise<boolean> {
  const r = await fetch(url).catch(() => null);
  if (!r?.ok) throw new Error('No se pudo bajar el PDF. Probá de nuevo con internet.');
  const datos = await r.blob();
  if (WEB_ESTUDIANTES && !ES_COMPUTADORA) {
    const archivo = new File([datos], nombreArchivoPdf(titulo), { type: 'application/pdf' });
    if (navigator.canShare?.({ files: [archivo] })) return compartirEnElNavegador({ files: [archivo] }, 'El PDF está listo', 'Guardar o compartir');
  }
  const local = URL.createObjectURL(datos);
  const a = document.createElement('a');
  a.href = local;
  a.download = nombreArchivoPdf(titulo);
  a.click();
  setTimeout(() => URL.revokeObjectURL(local), 60_000);
  return true;
}
