import { pedirToque } from './pedir-toque';

/**
 * Safari solo deja abrir otra página o el menú de compartir en el momento del toque. Si antes hubo que ir a buscar
 * algo a internet (el número de WhatsApp, el PDF), a veces ya no lo permite: se muestra un botón para tocar otra vez.
 */
export async function abrirEnlace(url: string): Promise<unknown> {
  const abrir = () => {
    // Sin "noopener" en las opciones: con eso el navegador no dice si la abrió. Se corta el vínculo después.
    const otra = window.open(url, '_blank');
    if (otra) otra.opener = null;
    return otra != null;
  };
  return abrir() || pedirToque({ titulo: 'Ya está listo', boton: 'Abrir', accion: async () => { if (!abrir()) window.location.href = url; } });
}

export async function compartirTexto(texto: string): Promise<unknown> {
  if (typeof navigator.share !== 'function') {
    return pedirToque({ titulo: 'Copiá el texto y pegalo donde quieras', boton: 'Copiar', accion: () => navigator.clipboard.writeText(texto) });
  }
  return compartirEnElNavegador({ text: texto }, 'Ya está listo para compartir', 'Compartir');
}

/** Abre el menú de compartir; false si se arrepintió. */
export async function compartirEnElNavegador(datos: ShareData, titulo: string, boton: string): Promise<boolean> {
  const compartir = () => navigator.share(datos).then(() => true, (e: unknown) => {
    if ((e as { name?: string })?.name === 'AbortError') return false; // la cerró sin elegir nada
    throw e;
  });
  try {
    return await compartir();
  } catch (e) {
    if ((e as { name?: string })?.name !== 'NotAllowedError') throw e;
    let listo = false;
    return (await pedirToque({ titulo, boton, accion: async () => { listo = await compartir(); } })) && listo;
  }
}
